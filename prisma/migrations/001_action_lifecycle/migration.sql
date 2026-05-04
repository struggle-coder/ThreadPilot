ALTER TABLE "ActionItem" ADD COLUMN "reminderDate" TEXT;
ALTER TABLE "ActionItem" ADD COLUMN "recipients" TEXT;
ALTER TABLE "ActionItem" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "ActionItem" ADD COLUMN "statusChangeReason" TEXT;
ALTER TABLE "ActionItem" ADD COLUMN "confidenceScore" REAL NOT NULL DEFAULT 0.5;
ALTER TABLE "ActionItem" ADD COLUMN "lastCheckedAt" DATETIME;
ALTER TABLE "ActionItem" ADD COLUMN "reminderActive" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "ActionEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "actionItemId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "eventSummary" TEXT NOT NULL,
  "evidenceMessageIds" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ActionEvent_actionItemId_fkey" FOREIGN KEY ("actionItemId") REFERENCES "ActionItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ActionEvent_actionItemId_idx" ON "ActionEvent"("actionItemId");
