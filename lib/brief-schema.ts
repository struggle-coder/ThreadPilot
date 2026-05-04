import { z } from "zod";

const evidenceSchema = z.array(z.string().min(1)).min(1);

export const claimSchema = z.object({
  text: z.string().min(1),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const stakeholderSchema = z.object({
  name: z.string().min(1),
  role: z.string().nullable(),
  stance: z.string().nullable(),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const topicSchema = z.object({
  title: z.string().min(1),
  status: z.string().min(1),
  summary: z.string().min(1),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const objectionSchema = z.object({
  raisedBy: z.string().nullable(),
  summary: z.string().min(1),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const decisionSchema = z.object({
  summary: z.string().min(1),
  status: z.string().min(1),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const riskSchema = z.object({
  severity: z.enum(["low", "medium", "high"]),
  summary: z.string().min(1),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const actionItemSchema = z.object({
  owner: z.string().nullable(),
  task: z.string().min(1),
  dueDate: z.string().nullable(),
  evidenceMessageIds: evidenceSchema,
  unclear: z.boolean().default(false)
});

export const coverageReportSchema = z.object({
  parsedMessageCount: z.number().int().nonnegative(),
  messagesWithEvidence: z.array(z.string()),
  unsupportedAreas: z.array(z.string()),
  notes: z.array(z.string())
});

export const conversationBriefSchema = z.object({
  executiveSummary: z.array(claimSchema),
  currentState: z.array(claimSchema),
  stakeholderMap: z.array(stakeholderSchema),
  openIssues: z.array(claimSchema),
  risks: z.array(riskSchema),
  recommendedNextActions: z.array(actionItemSchema),
  coverageReport: coverageReportSchema,
  topics: z.array(topicSchema).default([]),
  objections: z.array(objectionSchema).default([]),
  decisions: z.array(decisionSchema).default([])
});

export type ConversationBrief = z.infer<typeof conversationBriefSchema>;

export function validateBriefEvidence(brief: ConversationBrief, validMessageIds: string[]) {
  const validIds = new Set(validMessageIds);
  const errors: string[] = [];

  const check = (section: string, index: number, ids: string[]) => {
    if (ids.length === 0) {
      errors.push(`${section}[${index}] has no evidence`);
    }

    ids.forEach((id) => {
      if (!validIds.has(id)) {
        errors.push(`${section}[${index}] references unknown message ${id}`);
      }
    });
  };

  brief.executiveSummary.forEach((item, index) => check("executiveSummary", index, item.evidenceMessageIds));
  brief.currentState.forEach((item, index) => check("currentState", index, item.evidenceMessageIds));
  brief.stakeholderMap.forEach((item, index) => check("stakeholderMap", index, item.evidenceMessageIds));
  brief.openIssues.forEach((item, index) => check("openIssues", index, item.evidenceMessageIds));
  brief.risks.forEach((item, index) => check("risks", index, item.evidenceMessageIds));
  brief.recommendedNextActions.forEach((item, index) => check("recommendedNextActions", index, item.evidenceMessageIds));
  brief.topics.forEach((item, index) => check("topics", index, item.evidenceMessageIds));
  brief.objections.forEach((item, index) => check("objections", index, item.evidenceMessageIds));
  brief.decisions.forEach((item, index) => check("decisions", index, item.evidenceMessageIds));

  return errors;
}
