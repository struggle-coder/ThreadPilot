import OpenAI from "openai";
import {
  conversationBriefSchema,
  type ConversationBrief,
  validateBriefEvidence
} from "@/lib/brief-schema";
import type { ParsedMessage } from "@/lib/parser";

export async function extractConversationBrief(messages: ParsedMessage[]): Promise<ConversationBrief> {
  if (!process.env.OPENAI_API_KEY) {
    return buildFallbackBrief(messages);
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const model = process.env.OPENAI_MODEL ?? "gpt-5-mini";
  try {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content:
            "You extract a Conversation State Brief from email messages. Every claim must cite one or more provided message IDs. If evidence is weak, mark unclear true. Do not invent facts."
        },
        {
          role: "user",
          content: JSON.stringify({
            instructions: [
              "Return only JSON that matches the supplied schema.",
              "Use the message localId values exactly for evidenceMessageIds.",
              "Include executive summary, current state, stakeholder map, open issues, risks, recommended next actions, coverage report, topics, objections, and decisions."
            ],
            schema: briefJsonSchema,
            messages: messages.map((message) => ({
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
          name: "conversation_state_brief",
          schema: briefJsonSchema,
          strict: true
        }
      }
    });

    const parsed = conversationBriefSchema.parse(JSON.parse(response.output_text));
    const evidenceErrors = validateBriefEvidence(
      parsed,
      messages.map((message) => message.localId)
    );

    if (evidenceErrors.length > 0) {
      throw new Error(`AI output failed evidence validation: ${evidenceErrors.join("; ")}`);
    }

    return parsed;
  } catch (error) {
    console.error("OpenAI extraction failed; using fallback brief.", error);
    return buildFallbackBrief(messages);
  }
}

export function buildFallbackBrief(messages: ParsedMessage[]): ConversationBrief {
  const ids = messages.map((message) => message.localId);
  const allIds = ids.length > 0 ? ids : ["M1"];
  const participants = Array.from(new Set(messages.map((message) => message.sender)));
  const latest = messages[0];
  const combined = messages.map((message) => message.body).join("\n").toLowerCase();
  const hasRisk = /(risk|concern|blocked|slipped|delay|legal|not call|still reviewing)/i.test(combined);
  const firstId = allIds[0];

  return {
    executiveSummary: [
      {
        text: latest
          ? `The latest visible message is from ${latest.sender} and should be treated as the current conversation anchor.`
          : "The pasted thread needs review before firm conclusions can be drawn.",
        evidenceMessageIds: [firstId],
        unclear: messages.length === 0
      }
    ],
    currentState: [
      {
        text: "A deterministic fallback brief was generated because OPENAI_API_KEY is not configured.",
        evidenceMessageIds: [firstId],
        unclear: true
      }
    ],
    stakeholderMap: participants.map((name, index) => ({
      name,
      role: null,
      stance: null,
      evidenceMessageIds: [messages[index]?.localId ?? firstId],
      unclear: true
    })),
    openIssues: [
      {
        text: "Open issues require AI extraction or manual review to confirm.",
        evidenceMessageIds: [firstId],
        unclear: true
      }
    ],
    risks: hasRisk
      ? [
          {
            severity: "medium",
            summary: "The thread contains language that may indicate timeline, approval, or coordination risk.",
            evidenceMessageIds: allIds,
            unclear: true
          }
        ]
      : [],
    recommendedNextActions: [
      {
        owner: null,
        task: "Configure OPENAI_API_KEY and rerun extraction for a fully structured brief.",
        dueDate: null,
        evidenceMessageIds: [firstId],
        unclear: true
      }
    ],
    coverageReport: {
      parsedMessageCount: messages.length,
      messagesWithEvidence: allIds,
      unsupportedAreas: process.env.OPENAI_API_KEY ? [] : ["AI extraction unavailable without OPENAI_API_KEY"],
      notes: ["Fallback mode preserves evidence rules but intentionally avoids unsupported specific claims."]
    },
    topics: [
      {
        title: "Thread review",
        status: "unclear",
        summary: "The conversation needs structured AI extraction to classify topics with confidence.",
        evidenceMessageIds: [firstId],
        unclear: true
      }
    ],
    objections: [],
    decisions: []
  };
}

const evidenceArray = {
  type: "array",
  minItems: 1,
  items: { type: "string" }
} as const;

const claim = {
  type: "object",
  additionalProperties: false,
  required: ["text", "evidenceMessageIds", "unclear"],
  properties: {
    text: { type: "string" },
    evidenceMessageIds: evidenceArray,
    unclear: { type: "boolean" }
  }
} as const;

export const briefJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "executiveSummary",
    "currentState",
    "stakeholderMap",
    "openIssues",
    "risks",
    "recommendedNextActions",
    "coverageReport",
    "topics",
    "objections",
    "decisions"
  ],
  properties: {
    executiveSummary: { type: "array", items: claim },
    currentState: { type: "array", items: claim },
    stakeholderMap: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "role", "stance", "evidenceMessageIds", "unclear"],
        properties: {
          name: { type: "string" },
          role: { type: ["string", "null"] },
          stance: { type: ["string", "null"] },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    },
    openIssues: { type: "array", items: claim },
    risks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["severity", "summary", "evidenceMessageIds", "unclear"],
        properties: {
          severity: { type: "string", enum: ["low", "medium", "high"] },
          summary: { type: "string" },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    },
    recommendedNextActions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["owner", "task", "dueDate", "evidenceMessageIds", "unclear"],
        properties: {
          owner: { type: ["string", "null"] },
          task: { type: "string" },
          dueDate: { type: ["string", "null"] },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    },
    coverageReport: {
      type: "object",
      additionalProperties: false,
      required: ["parsedMessageCount", "messagesWithEvidence", "unsupportedAreas", "notes"],
      properties: {
        parsedMessageCount: { type: "integer", minimum: 0 },
        messagesWithEvidence: { type: "array", items: { type: "string" } },
        unsupportedAreas: { type: "array", items: { type: "string" } },
        notes: { type: "array", items: { type: "string" } }
      }
    },
    topics: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "status", "summary", "evidenceMessageIds", "unclear"],
        properties: {
          title: { type: "string" },
          status: { type: "string" },
          summary: { type: "string" },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    },
    objections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["raisedBy", "summary", "evidenceMessageIds", "unclear"],
        properties: {
          raisedBy: { type: ["string", "null"] },
          summary: { type: "string" },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    },
    decisions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["summary", "status", "evidenceMessageIds", "unclear"],
        properties: {
          summary: { type: "string" },
          status: { type: "string" },
          evidenceMessageIds: evidenceArray,
          unclear: { type: "boolean" }
        }
      }
    }
  }
} as const;
