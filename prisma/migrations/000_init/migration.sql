PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS "Thread" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "rawText" TEXT NOT NULL,
  "briefJson" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Message" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "localId" TEXT NOT NULL,
  "sender" TEXT NOT NULL,
  "sentAt" DATETIME,
  "subject" TEXT,
  "body" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Message_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Message_threadId_localId_key" ON "Message"("threadId", "localId");
CREATE INDEX IF NOT EXISTS "Message_threadId_idx" ON "Message"("threadId");

CREATE TABLE IF NOT EXISTS "Stakeholder" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "role" TEXT,
  "stance" TEXT,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  CONSTRAINT "Stakeholder_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Stakeholder_threadId_idx" ON "Stakeholder"("threadId");

CREATE TABLE IF NOT EXISTS "Topic" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  CONSTRAINT "Topic_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Topic_threadId_idx" ON "Topic"("threadId");

CREATE TABLE IF NOT EXISTS "Objection" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "raisedBy" TEXT,
  "summary" TEXT NOT NULL,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  CONSTRAINT "Objection_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Objection_threadId_idx" ON "Objection"("threadId");

CREATE TABLE IF NOT EXISTS "Decision" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  CONSTRAINT "Decision_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Decision_threadId_idx" ON "Decision"("threadId");

CREATE TABLE IF NOT EXISTS "RiskFlag" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "severity" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  CONSTRAINT "RiskFlag_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "RiskFlag_threadId_idx" ON "RiskFlag"("threadId");

CREATE TABLE IF NOT EXISTS "ActionItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL,
  "owner" TEXT,
  "task" TEXT NOT NULL,
  "dueDate" TEXT,
  "reminderDate" TEXT,
  "recipients" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "statusChangeReason" TEXT,
  "unclear" BOOLEAN NOT NULL DEFAULT false,
  "evidenceMessageIds" TEXT NOT NULL,
  "confidenceScore" REAL NOT NULL DEFAULT 0.5,
  "lastCheckedAt" DATETIME,
  "reminderActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "ActionItem_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "Thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ActionItem_threadId_idx" ON "ActionItem"("threadId");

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
