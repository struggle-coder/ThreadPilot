# ThreadPilot MVP

ThreadPilot turns a pasted email thread into a stored, cited Conversation State Brief.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables:

```bash
cp .env.example .env
touch .env.local
```

Set `OPENAI_API_KEY` in `.env.local` to enable AI extraction. Without it, the app runs in fallback mode with cautious unclear claims so local testing still works.

3. Create the SQLite database and Prisma client:

```bash
npm run db:setup
npm run prisma:seed
```

`npm run prisma:migrate -- --name init` is also available for environments where the Prisma migration engine runs normally. The checked-in setup script uses SQLite directly so this MVP can be bootstrapped even when the local schema engine is unavailable.

4. Start the app:

```bash
npm run dev
```

Open http://localhost:3000.

## Environment Variables

- `DATABASE_URL`: SQLite database URL. The default is `file:./dev.db`.
- `OPENAI_API_KEY`: OpenAI API key used by the structured extraction step. Store it in `.env.local`, never in tracked files.
- `OPENAI_MODEL`: Optional model override. Defaults to `gpt-5-mini`.

## What This MVP Includes

- Paste-only email thread intake.
- Deterministic parsing into `Message` records.
- SQLite persistence through Prisma for `Thread`, `Message`, `Stakeholder`, `Topic`, `Objection`, `Decision`, `RiskFlag`, and `ActionItem`.
- OpenAI structured JSON extraction with local schema validation.
- Conversation State Brief UI with message-level citations.
- Stateful Action Board with lifecycle statuses, confidence, reminder state, and event history.
- New reply ingestion that checks existing actions against new evidence and updates status/reminder handling.
- Seed/sample data and basic parser/schema validation tests.

## Action Lifecycle

Action items support these statuses: `pending`, `in_progress`, `done`, `blocked`, `unclear`, `cancelled`, and `overdue`.

When a new email is added to a thread, ThreadPilot parses it, checks it against existing actions, updates fields such as owner, due date, recipients, and deliverable when the reply clarifies them, then writes an `ActionEvent` with evidence message IDs.

Reminder rules:

- `done` with confidence `>= 0.85`: cancel the active reminder and log the cited cancellation reason.
- confidence `0.50` to `0.84`: mark the action `unclear`, keep the reminder active, and log a clarification question.
- confidence `< 0.50`: keep the reminder active.
- No external emails are sent.

## Limitations and Next Steps

- The parser handles common pasted thread formats, but real email exports vary widely.
- Fallback mode is intentionally conservative and does not replace AI extraction.
- Evidence validation confirms cited message IDs exist; it does not independently prove semantic support.
- No auth, email/calendar integration, or auto-send behavior is included.
- Useful next steps: richer parser fixtures, user-editable briefs, export, confidence scoring, and background job handling for long threads.
