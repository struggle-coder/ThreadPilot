import { prisma } from "@/lib/db";
import { conversationBriefSchema, type ConversationBrief } from "@/lib/brief-schema";
import type { ParsedMessage } from "@/lib/parser";

export async function createThreadWithBrief(rawText: string, messages: ParsedMessage[], brief: ConversationBrief) {
  const title = messages[0]?.subject ?? "Untitled thread";

  return prisma.thread.create({
    data: {
      title,
      rawText,
      briefJson: JSON.stringify(brief),
      messages: {
        create: messages.map((message) => ({
          localId: message.localId,
          sender: message.sender,
          sentAt: message.sentAt,
          subject: message.subject,
          body: message.body
        }))
      },
      stakeholders: {
        create: brief.stakeholderMap.map((item) => ({
          name: item.name,
          role: item.role,
          stance: item.stance,
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
        }))
      },
      topics: {
        create: brief.topics.map((item) => ({
          title: item.title,
          status: item.status,
          summary: item.summary,
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
        }))
      },
      objections: {
        create: brief.objections.map((item) => ({
          raisedBy: item.raisedBy,
          summary: item.summary,
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
        }))
      },
      decisions: {
        create: brief.decisions.map((item) => ({
          summary: item.summary,
          status: item.status,
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
        }))
      },
      riskFlags: {
        create: brief.risks.map((item) => ({
          severity: item.severity,
          summary: item.summary,
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
        }))
      },
      actionItems: {
        create: brief.recommendedNextActions.map((item) => ({
          owner: item.owner,
          task: item.task,
          dueDate: item.dueDate,
          reminderDate: null,
          recipients: JSON.stringify([]),
          status: item.unclear ? "unclear" : "pending",
          statusChangeReason: item.unclear
            ? "Created from initial brief with unclear evidence."
            : "Created from initial brief recommendation.",
          unclear: item.unclear,
          evidenceMessageIds: JSON.stringify(item.evidenceMessageIds),
          confidenceScore: item.unclear ? 0.5 : 0.72,
          lastCheckedAt: new Date(),
          reminderActive: true,
          events: {
            create: {
              eventType: "created",
              eventSummary: `Action created from brief: ${item.task}`,
              evidenceMessageIds: JSON.stringify(item.evidenceMessageIds)
            }
          }
        }))
      }
    }
  });
}

export async function getThread(id: string) {
  const thread = await prisma.thread.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { localId: "asc" } },
      stakeholders: true,
      topics: true,
      objections: true,
      decisions: true,
      riskFlags: true,
      actionItems: {
        include: {
          events: { orderBy: { createdAt: "desc" } }
        },
        orderBy: { lastCheckedAt: "desc" }
      }
    }
  });

  if (!thread?.briefJson) {
    return null;
  }

  return {
    ...thread,
    brief: conversationBriefSchema.parse(JSON.parse(thread.briefJson))
  };
}

export async function listThreads() {
  return prisma.thread.findMany({
    orderBy: { createdAt: "desc" },
    take: 8,
    include: {
      messages: true
    }
  });
}
