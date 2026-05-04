import { describe, expect, it } from "vitest";
import { conversationBriefSchema, validateBriefEvidence } from "@/lib/brief-schema";

const validBrief = {
  executiveSummary: [{ text: "Pilot is not fully approved.", evidenceMessageIds: ["M1"], unclear: false }],
  currentState: [{ text: "Legal is still reviewing retention.", evidenceMessageIds: ["M1"], unclear: false }],
  stakeholderMap: [
    {
      name: "Priya Shah",
      role: "Customer sponsor",
      stance: "Conditional approval",
      evidenceMessageIds: ["M1"],
      unclear: false
    }
  ],
  openIssues: [{ text: "SSO credentials are missing.", evidenceMessageIds: ["M2"], unclear: false }],
  risks: [{ severity: "medium", summary: "SSO testing slipped.", evidenceMessageIds: ["M2"], unclear: false }],
  recommendedNextActions: [
    {
      owner: "Jordan Lee",
      task: "Deliver escalation runbook",
      dueDate: "Friday",
      evidenceMessageIds: ["M2"],
      unclear: false
    }
  ],
  coverageReport: {
    parsedMessageCount: 2,
    messagesWithEvidence: ["M1", "M2"],
    unsupportedAreas: [],
    notes: []
  },
  topics: [
    {
      title: "Pilot launch",
      status: "conditional",
      summary: "Launch depends on runbook, legal, and SSO.",
      evidenceMessageIds: ["M1", "M2"],
      unclear: false
    }
  ],
  objections: [],
  decisions: []
};

describe("conversation brief validation", () => {
  it("accepts a structured brief with evidence on every claim", () => {
    const parsed = conversationBriefSchema.parse(validBrief);
    expect(validateBriefEvidence(parsed, ["M1", "M2"])).toEqual([]);
  });

  it("rejects missing evidence and reports unknown message ids", () => {
    const parsed = conversationBriefSchema.parse({
      ...validBrief,
      executiveSummary: [{ text: "Unsupported claim", evidenceMessageIds: ["M9"], unclear: false }]
    });

    expect(validateBriefEvidence(parsed, ["M1", "M2"])).toContain(
      "executiveSummary[0] references unknown message M9"
    );
  });
});
