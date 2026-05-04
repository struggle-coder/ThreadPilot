"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  assessActionLifecycle,
  deriveReminderOutcome,
  statusToEventType,
  type ActionEventType,
  type ActionStatus
} from "@/lib/action-lifecycle";
import { validateBriefEvidence } from "@/lib/brief-schema";
import { extractConversationBrief } from "@/lib/extractor";
import { parseEmailThread } from "@/lib/parser";
import { createThreadWithBrief } from "@/lib/persistence";

export async function analyzeThread(formData: FormData) {
  const rawThread = String(formData.get("thread") ?? "").trim();

  if (!rawThread) {
    redirect("/");
  }

  const messages = parseEmailThread(rawThread);
  const brief = await extractConversationBrief(messages);
  const evidenceErrors = validateBriefEvidence(
    brief,
    messages.map((message) => message.localId)
  );

  if (evidenceErrors.length > 0) {
    throw new Error(`Brief evidence validation failed: ${evidenceErrors.join("; ")}`);
  }

  const thread = await createThreadWithBrief(rawThread, messages, brief);
  redirect(`/thread/${thread.id}`);
}

export async function addEmailToThread(threadId: string, formData: FormData) {
  const rawEmail = String(formData.get("email") ?? "").trim();

  if (!rawEmail) {
    redirect(`/thread/${threadId}`);
  }

  const thread = await prisma.thread.findUnique({
    where: { id: threadId },
    include: {
      messages: { orderBy: { localId: "asc" } },
      actionItems: true
    }
  });

  if (!thread) {
    redirect("/");
  }

  const startingIndex = thread.messages.length;
  const parsed = parseEmailThread(rawEmail).map((message, index) => ({
    ...message,
    localId: `M${startingIndex + index + 1}`
  }));

  await prisma.message.createMany({
    data: parsed.map((message) => ({
      threadId,
      localId: message.localId,
      sender: message.sender,
      sentAt: message.sentAt,
      subject: message.subject,
      body: message.body
    }))
  });

  await prisma.thread.update({
    where: { id: threadId },
    data: {
      rawText: `${thread.rawText}\n\n${rawEmail}`
    }
  });

  const decisions = await assessActionLifecycle({
    actions: thread.actionItems,
    existingMessages: thread.messages,
    newMessages: parsed
  });

  for (const decision of decisions) {
    if (!decision.matched && decision.confidenceScore < 0.5) {
      continue;
    }

    const reminderOutcome = deriveReminderOutcome(decision);
    const nextStatus =
      decision.confidenceScore >= 0.5 && decision.confidenceScore < 0.85 ? "unclear" : decision.status;
    const updated = decision.updatedFields;

    await prisma.actionItem.update({
      where: { id: decision.actionItemId },
      data: {
        owner: updated.owner ?? undefined,
        dueDate: updated.dueDate ?? undefined,
        reminderDate: updated.reminderDate ?? undefined,
        recipients: updated.recipients ? JSON.stringify(updated.recipients) : undefined,
        task: updated.task ?? undefined,
        status: nextStatus,
        statusChangeReason: decision.statusChangeReason,
        unclear: nextStatus === "unclear",
        evidenceMessageIds: JSON.stringify(decision.evidenceMessageIds),
        confidenceScore: decision.confidenceScore,
        lastCheckedAt: new Date(),
        reminderActive: reminderOutcome.reminderActive,
        events: {
          create: [
            {
              eventType: statusToEventType(nextStatus),
              eventSummary: decision.statusChangeReason,
              evidenceMessageIds: JSON.stringify(decision.evidenceMessageIds)
            },
            {
              eventType: reminderOutcome.eventType,
              eventSummary: reminderOutcome.summary,
              evidenceMessageIds: JSON.stringify(decision.evidenceMessageIds)
            }
          ]
        }
      }
    });
  }

  revalidatePath(`/thread/${threadId}`);
  redirect(`/thread/${threadId}`);
}

export async function updateActionStatus(actionItemId: string, intent: string) {
  const action = await prisma.actionItem.findUnique({
    where: { id: actionItemId },
    include: { thread: true }
  });

  if (!action) {
    redirect("/");
  }

  const evidenceIds = parseEvidence(action.evidenceMessageIds);
  const updates = mapManualIntent(intent);

  await prisma.actionItem.update({
    where: { id: actionItemId },
    data: {
      ...updates.data,
      lastCheckedAt: new Date(),
      events: {
        create: {
          eventType: updates.eventType,
          eventSummary: updates.summary,
          evidenceMessageIds: JSON.stringify(evidenceIds)
        }
      }
    }
  });

  revalidatePath(`/thread/${action.threadId}`);
  redirect(`/thread/${action.threadId}`);
}

export async function editAction(actionItemId: string, formData: FormData) {
  const action = await prisma.actionItem.findUnique({ where: { id: actionItemId } });

  if (!action) {
    redirect("/");
  }

  const evidenceIds = parseEvidence(action.evidenceMessageIds);
  await prisma.actionItem.update({
    where: { id: actionItemId },
    data: {
      task: String(formData.get("task") ?? action.task).trim(),
      owner: nullableFormValue(formData.get("owner")),
      dueDate: nullableFormValue(formData.get("dueDate")),
      reminderDate: nullableFormValue(formData.get("reminderDate")),
      recipients: JSON.stringify(
        String(formData.get("recipients") ?? "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      ),
      statusChangeReason: "User edited action fields.",
      lastCheckedAt: new Date(),
      events: {
        create: {
          eventType: "updated",
          eventSummary: "User edited action fields.",
          evidenceMessageIds: JSON.stringify(evidenceIds)
        }
      }
    }
  });

  revalidatePath(`/thread/${action.threadId}`);
  redirect(`/thread/${action.threadId}`);
}

function mapManualIntent(intent: string): {
  data: Record<string, string | boolean | number | Date | null>;
  eventType: ActionEventType;
  summary: string;
} {
  if (intent === "mark_done") {
    return {
      data: {
        status: "done" satisfies ActionStatus,
        unclear: false,
        confidenceScore: 1,
        reminderActive: false,
        statusChangeReason: "User manually marked the action done."
      },
      eventType: "completed",
      summary: "User manually marked the action done and cancelled the reminder."
    };
  }

  if (intent === "cancel_reminder") {
    return {
      data: {
        reminderActive: false,
        statusChangeReason: "User cancelled the reminder."
      },
      eventType: "reminder_cancelled",
      summary: "User cancelled the reminder."
    };
  }

  if (intent === "draft_follow_up") {
    return {
      data: {
        reminderActive: true,
        statusChangeReason: "User requested a follow-up draft."
      },
      eventType: "reminder_scheduled",
      summary: "Follow-up draft requested. No external email was sent."
    };
  }

  return {
    data: {
      reminderActive: true,
      statusChangeReason: "User kept the reminder active."
    },
    eventType: "reminder_scheduled",
    summary: "User kept the reminder active."
  };
}

function parseEvidence(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : ["manual"];
  } catch {
    return ["manual"];
  }
}

function nullableFormValue(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : null;
}
