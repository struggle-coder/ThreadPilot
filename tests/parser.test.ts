import { describe, expect, it } from "vitest";
import { parseEmailThread } from "@/lib/parser";
import { sampleThread } from "@/lib/sample";

describe("parseEmailThread", () => {
  it("splits a pasted thread into ordered messages with stable local ids", () => {
    const messages = parseEmailThread(sampleThread);

    expect(messages).toHaveLength(3);
    expect(messages.map((message) => message.localId)).toEqual(["M1", "M2", "M3"]);
    expect(messages[0].sender).toContain("Priya Shah");
    expect(messages[1].body).toContain("escalation runbook");
    expect(messages[2].subject).toBe("Pilot rollout plan");
  });

  it("falls back to one unknown-sender message for plain text", () => {
    const messages = parseEmailThread("Can we approve this on Friday?");

    expect(messages).toEqual([
      {
        localId: "M1",
        sender: "Unknown sender",
        sentAt: null,
        subject: null,
        body: "Can we approve this on Friday?"
      }
    ]);
  });
});
