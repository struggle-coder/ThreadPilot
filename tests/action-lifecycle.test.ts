import { describe, expect, it } from "vitest";
import { deriveReminderOutcome, lifecycleResultSchema } from "@/lib/action-lifecycle";

describe("action lifecycle validation", () => {
  it("validates structured lifecycle decisions with evidence", () => {
    const parsed = lifecycleResultSchema.parse({
      decisions: [
        {
          actionItemId: "action_1",
          matched: true,
          status: "done",
          statusChangeReason: "Jordan confirmed the runbook was sent.",
          confidenceScore: 0.91,
          evidenceMessageIds: ["M4"],
          updatedFields: {
            owner: "Jordan",
            dueDate: "Friday noon",
            reminderDate: null,
            recipients: ["Priya", "Support"],
            task: "Send escalation runbook to Priya and Support"
          },
          clarificationQuestion: null
        }
      ]
    });

    expect(parsed.decisions[0].status).toBe("done");
    expect(parsed.decisions[0].evidenceMessageIds).toEqual(["M4"]);
  });

  it("cancels reminders only for high-confidence done decisions", () => {
    const outcome = deriveReminderOutcome({
      actionItemId: "action_1",
      matched: true,
      status: "done",
      statusChangeReason: "Explicitly completed.",
      confidenceScore: 0.9,
      evidenceMessageIds: ["M4"],
      updatedFields: {
        owner: null,
        dueDate: null,
        reminderDate: null,
        recipients: null,
        task: null
      },
      clarificationQuestion: null
    });

    expect(outcome.reminderActive).toBe(false);
    expect(outcome.eventType).toBe("reminder_cancelled");
  });

  it("keeps reminders active and asks for clarification at medium confidence", () => {
    const outcome = deriveReminderOutcome({
      actionItemId: "action_1",
      matched: true,
      status: "done",
      statusChangeReason: "Language suggests progress but not delivery.",
      confidenceScore: 0.7,
      evidenceMessageIds: ["M4"],
      updatedFields: {
        owner: null,
        dueDate: null,
        reminderDate: null,
        recipients: null,
        task: null
      },
      clarificationQuestion: "Jordan said this is being handled, but did not confirm delivery. Keep Thursday reminder?"
    });

    expect(outcome.reminderActive).toBe(true);
    expect(outcome.eventType).toBe("clarification_needed");
  });
});
