import OpenAI from "openai";
import { z } from "zod";
import type { ActionItem, Message } from "@prisma/client";
import type { ParsedMessage } from "@/lib/parser";

export const actionStatuses = ["pending", "in_progress", "done", "blocked", "unclear", "cancelled", "overdue"] as const;
export const actionEventTypes = [
  "created",
  "updated",
  "completed",
  "blocked",
  "reminder_cancelled",
  "reminder_scheduled",
  "clarification_needed"
] as const;

export type ActionStatus = (typeof actionStatuses)[number];
export type ActionEventType = (typeof actionEventTypes)[number];

export const lifecycleDecisionSchema = z.object({
  actionItemId: z.string().min(1),
  matched: z.boolean(),
  status: z.enum(actionStatuses),
  statusChangeReason: z.string().min(1),
  confidenceScore: z.number().min(0).max(1),
  evidenceMessageIds: z.array(z.string().min(1)).min(1),
  updatedFields: z.object({
    owner: z.string().nullable(),
    dueDate: z.string().nullable(),
    reminderDate: z.string().nullable(),
    recipients: z.array(z.string()).nullable(),
    task: z.string().nullable()
  }),
  clarificationQuestion: z.string().nullable()
});

export const lifecycleResultSchema = z.object({
  decisions: z.array(lifecycleDecisionSchema)
});

export type LifecycleDecision = z.infer<typeof lifecycleDecisionSchema>;

type ExistingAction = Pick<
  ActionItem,
  "id" | "task" | "owner" | "dueDate" | "reminderDate" | "recipients" | "status" | "evidenceMessageIds"
>;

export async function assessActionLifecycle({
  actions,
  existingMessages,
  newMessages
}: {
  actions: ExistingAction[];
  existingMessages: Message[];
  newMessages: ParsedMessage[];
}): Promise<LifecycleDecision[]> {
  if (actions.length === 0 || newMessages.length === 0) {
    return [];
  }

  if (!process.env.OPENAI_API_KEY) {
    return fallbackAssess(actions, newMessages);
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  try {
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL ?? "gpt-5-mini",
      input: [
        {
          role: "system",
          content:
            "You are ThreadPilot's Chief-of-Staff action lifecycle agent. Update action status only with cited message evidence. Never infer completion from vague language. If ambiguity affects reminder execution, set status unclear and ask a concise clarification question."
        },
        {
          role: "user",
          content: JSON.stringify({
            rules: [
              "Use only provided message IDs in evidenceMessageIds.",
              "If completion is explicitly confirmed, status done can be high confidence.",
              "If the email says work is being handled but not delivered, use in_progress or unclear, not done.",
              "If legal/review/sign-off is mentioned without approval, keep pending or unclear.",
              "Extract gap-filling fields when a new reply clarifies owner, due date, recipients, deliverable, or approval condition.",
              "Reminder cancellation is handled by the app from status and confidence; do not claim a cancellation occurred."
            ],
            actions: actions.map((action) => ({
              id: action.id,
              task: action.task,
              owner: action.owner,
              dueDate: action.dueDate,
              reminderDate: action.reminderDate,
              recipients: parseJsonArray(action.recipients),
              status: action.status,
              evidenceMessageIds: parseJsonArray(action.evidenceMessageIds)
            })),
            existingMessages: existingMessages.map((message) => ({
              id: message.localId,
              sender: message.sender,
              body: message.body
            })),
            newMessages: newMessages.map((message) => ({
              id: message.localId,
              sender: message.sender,
              sentAt: message.sentAt?.toISOString() ?? null,
              subject: message.subject,
              body: message.body
            }))
          })
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "action_lifecycle_result",
          schema: lifecycleJsonSchema,
          strict: true
        }
      }
    });

    const parsed = lifecycleResultSchema.parse(JSON.parse(response.output_text));
    const validNewIds = new Set(newMessages.map((message) => message.localId));

    return parsed.decisions.filter((decision) =>
      decision.evidenceMessageIds.every((id) => validNewIds.has(id))
    );
  } catch (error) {
    console.error("OpenAI lifecycle assessment failed; using fallback lifecycle assessment.", error);
    return fallbackAssess(actions, newMessages);
  }
}

export function deriveReminderOutcome(decision: LifecycleDecision) {
  if (decision.status === "done" && decision.confidenceScore >= 0.85) {
    return {
      reminderActive: false,
      eventType: "reminder_cancelled" as ActionEventType,
      summary: `Reminder cancelled: ${decision.statusChangeReason}`
    };
  }

  if (decision.confidenceScore >= 0.5 && decision.confidenceScore < 0.85) {
    return {
      reminderActive: true,
      eventType: "clarification_needed" as ActionEventType,
      summary:
        decision.clarificationQuestion ??
        `Clarification needed before changing reminder: ${decision.statusChangeReason}`
    };
  }

  return {
    reminderActive: true,
    eventType: "updated" as ActionEventType,
    summary: `Reminder kept active: ${decision.statusChangeReason}`
  };
}

export function statusToEventType(status: ActionStatus): ActionEventType {
  if (status === "done") {
    return "completed";
  }
  if (status === "blocked") {
    return "blocked";
  }
  if (status === "unclear") {
    return "clarification_needed";
  }
  return "updated";
}

function fallbackAssess(actions: ExistingAction[], newMessages: ParsedMessage[]) {
  const body = newMessages.map((message) => message.body).join("\n");
  const lower = body.toLowerCase();
  const evidenceMessageIds = newMessages.map((message) => message.localId);

  return actions.map((action) => {
    const gapFields = extractGapFields(body);
    const mentionsAction = tokenOverlap(action.task, lower) >= 1;
    const completion = /\b(done|completed|sent|delivered|approved|signed off|resolved)\b/i.test(body);
    const blocked = /\b(blocked|waiting|cannot|can't|stuck|still reviewing|not approved|slipped)\b/i.test(body);

    if (!mentionsAction && !gapFields.task) {
      return {
        actionItemId: action.id,
        matched: false,
        status: action.status as ActionStatus,
        statusChangeReason: "No reliable match to this action in the new email.",
        confidenceScore: 0.2,
        evidenceMessageIds,
        updatedFields: emptyUpdatedFields(),
        clarificationQuestion: null
      };
    }

    if (completion) {
      return {
        actionItemId: action.id,
        matched: true,
        status: "done" as ActionStatus,
        statusChangeReason: "The new email uses explicit completion language.",
        confidenceScore: 0.86,
        evidenceMessageIds,
        updatedFields: gapFields,
        clarificationQuestion: null
      };
    }

    if (blocked) {
      return {
        actionItemId: action.id,
        matched: true,
        status: "blocked" as ActionStatus,
        statusChangeReason: "The new email indicates the work is blocked or awaiting approval.",
        confidenceScore: 0.78,
        evidenceMessageIds,
        updatedFields: gapFields,
        clarificationQuestion: "This sounds blocked, but there is no completion. Keep the reminder active?"
      };
    }

    return {
      actionItemId: action.id,
      matched: true,
      status: gapFields.task ? "pending" : ("unclear" as ActionStatus),
      statusChangeReason: "The new email clarifies details but does not prove completion.",
      confidenceScore: gapFields.task ? 0.74 : 0.58,
      evidenceMessageIds,
      updatedFields: gapFields,
      clarificationQuestion: "The reply updates the action but does not confirm delivery. Keep the reminder?"
    };
  });
}

function extractGapFields(body: string) {
  const ownerMatch = body.match(/^([A-Z][a-z]+),\s+please\b/m);
  const recipientsMatch = body.match(/\bto\s+(.+?)\s+by\s+/i);
  const dueMatch = body.match(/\bby\s+([A-Za-z]+(?:\s+(?:morning|noon|afternoon|evening|\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?)/i);
  const taskMatch = body.match(/please\s+(.+?)(?:\s+by\s+|\.|$)/i);

  return {
    owner: ownerMatch?.[1] ?? null,
    dueDate: dueMatch?.[1] ?? null,
    reminderDate: null,
    recipients: recipientsMatch?.[1]
      ? recipientsMatch[1].split(/\s+and\s+|,\s*/).map((item) => item.trim()).filter(Boolean)
      : null,
    task: taskMatch?.[1] ? capitalize(taskMatch[1].trim()) : null
  };
}

function emptyUpdatedFields() {
  return {
    owner: null,
    dueDate: null,
    reminderDate: null,
    recipients: null,
    task: null
  };
}

function tokenOverlap(task: string, lowerBody: string) {
  const tokens = task
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 4);
  return tokens.filter((token) => lowerBody.includes(token)).length;
}

function parseJsonArray(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const evidenceArray = {
  type: "array",
  minItems: 1,
  items: { type: "string" }
} as const;

const nullableString = { type: ["string", "null"] } as const;

export const lifecycleJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["decisions"],
  properties: {
    decisions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "actionItemId",
          "matched",
          "status",
          "statusChangeReason",
          "confidenceScore",
          "evidenceMessageIds",
          "updatedFields",
          "clarificationQuestion"
        ],
        properties: {
          actionItemId: { type: "string" },
          matched: { type: "boolean" },
          status: { type: "string", enum: actionStatuses },
          statusChangeReason: { type: "string" },
          confidenceScore: { type: "number", minimum: 0, maximum: 1 },
          evidenceMessageIds: evidenceArray,
          updatedFields: {
            type: "object",
            additionalProperties: false,
            required: ["owner", "dueDate", "reminderDate", "recipients", "task"],
            properties: {
              owner: nullableString,
              dueDate: nullableString,
              reminderDate: nullableString,
              recipients: { type: ["array", "null"], items: { type: "string" } },
              task: nullableString
            }
          },
          clarificationQuestion: nullableString
        }
      }
    }
  }
} as const;
