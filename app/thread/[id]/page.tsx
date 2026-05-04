import Link from "next/link";
import { notFound } from "next/navigation";
import { addEmailToThread, editAction, updateActionStatus } from "@/app/actions";
import type { ConversationBrief } from "@/lib/brief-schema";
import { getThread } from "@/lib/persistence";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ThreadPage({ params }: PageProps) {
  const { id } = await params;
  const thread = await getThread(id);

  if (!thread) {
    notFound();
  }

  return (
    <main className="shell">
      <div className="topbar">
        <div>
          <div className="brand">ThreadPilot</div>
          <div className="muted">{thread.title}</div>
        </div>
        <Link className="button secondary" href="/">
          New brief
        </Link>
      </div>

      <div className="grid">
        <section className="panel stack">
          <h1>Conversation State Brief</h1>
          <BriefSection title="Executive summary" items={thread.brief.executiveSummary} />
          <BriefSection title="Current state" items={thread.brief.currentState} />
          <Stakeholders brief={thread.brief} />
          <BriefSection title="Open issues" items={thread.brief.openIssues} />
          <Risks brief={thread.brief} />
          <Actions brief={thread.brief} />
          <Coverage brief={thread.brief} />
        </section>

        <aside className="panel stack">
          <h2>Add new email or reply</h2>
          <form action={addEmailToThread.bind(null, thread.id)} className="stack">
            <textarea className="reply-input" name="email" aria-label="New email reply" />
            <button className="button" type="submit">
              Update action lifecycle
            </button>
          </form>

          <h2>Messages</h2>
          {thread.messages.map((message) => (
            <article className="message" id={message.localId} key={message.id}>
              <div className="row">
                <span className="cite">{message.localId}</span>
                <strong>{message.sender}</strong>
              </div>
              <div className="muted">
                {message.sentAt ? message.sentAt.toLocaleString() : "Date unknown"}
              </div>
              <pre>{message.body}</pre>
            </article>
          ))}
        </aside>
      </div>

      <ActionBoard actions={thread.actionItems} />

      <div className="section panel">
        <h2>Stored extraction records</h2>
        <div className="row">
          <span className="pill">{thread.stakeholders.length} stakeholders</span>
          <span className="pill">{thread.topics.length} topics</span>
          <span className="pill">{thread.objections.length} objections</span>
          <span className="pill">{thread.decisions.length} decisions</span>
          <span className="pill">{thread.riskFlags.length} risks</span>
          <span className="pill">{thread.actionItems.length} actions</span>
        </div>
      </div>
    </main>
  );
}

type ThreadAction = NonNullable<Awaited<ReturnType<typeof getThread>>>["actionItems"][number];

function ActionBoard({ actions }: { actions: ThreadAction[] }) {
  return (
    <section className="section panel stack">
      <div>
        <h2>Action Board</h2>
        <p className="muted">
          Reminders stay active unless there is cited evidence of completion or the user explicitly changes them.
        </p>
      </div>

      {actions.length === 0 ? (
        <p className="muted">No actions extracted yet.</p>
      ) : (
        <div className="action-grid">
          {actions.map((action) => (
            <article className="card action-card" key={action.id}>
              <div className="row">
                <span className={`pill status-${action.status}`}>{action.status}</span>
                <span className="pill">{Math.round(action.confidenceScore * 100)}% confidence</span>
                <span className={action.reminderActive ? "pill warn" : "pill"}>{action.reminderActive ? "reminder active" : "reminder off"}</span>
              </div>

              <h3>{action.task}</h3>
              <dl className="facts">
                <div>
                  <dt>Owner</dt>
                  <dd>{action.owner ?? "Unclear"}</dd>
                </div>
                <div>
                  <dt>Due</dt>
                  <dd>{action.dueDate ?? "Unclear"}</dd>
                </div>
                <div>
                  <dt>Reminder</dt>
                  <dd>{action.reminderDate ?? "Not scheduled"}</dd>
                </div>
                <div>
                  <dt>Recipients</dt>
                  <dd>{jsonList(action.recipients).join(", ") || "Unclear"}</dd>
                </div>
              </dl>

              <div>
                <strong>Latest evidence</strong>
                <Evidence ids={jsonList(action.evidenceMessageIds)} unclear={action.unclear} />
                {action.statusChangeReason && <p className="muted">{action.statusChangeReason}</p>}
              </div>

              <div className="row">
                <form action={updateActionStatus.bind(null, action.id, "mark_done")}>
                  <button className="button secondary" type="submit">
                    Mark done
                  </button>
                </form>
                <form action={updateActionStatus.bind(null, action.id, "keep_reminder")}>
                  <button className="button secondary" type="submit">
                    Keep reminder
                  </button>
                </form>
                <form action={updateActionStatus.bind(null, action.id, "cancel_reminder")}>
                  <button className="button secondary" type="submit">
                    Cancel reminder
                  </button>
                </form>
                <form action={updateActionStatus.bind(null, action.id, "draft_follow_up")}>
                  <button className="button secondary" type="submit">
                    Draft follow-up
                  </button>
                </form>
              </div>

              <details>
                <summary>Edit action</summary>
                <form action={editAction.bind(null, action.id)} className="edit-grid">
                  <label>
                    Action
                    <input name="task" defaultValue={action.task} />
                  </label>
                  <label>
                    Owner
                    <input name="owner" defaultValue={action.owner ?? ""} />
                  </label>
                  <label>
                    Due date
                    <input name="dueDate" defaultValue={action.dueDate ?? ""} />
                  </label>
                  <label>
                    Reminder date
                    <input name="reminderDate" defaultValue={action.reminderDate ?? ""} />
                  </label>
                  <label>
                    Recipients
                    <input name="recipients" defaultValue={jsonList(action.recipients).join(", ")} />
                  </label>
                  <button className="button" type="submit">
                    Save action
                  </button>
                </form>
              </details>

              <details>
                <summary>Event history</summary>
                <ol className="event-list">
                  {action.events.map((event) => (
                    <li key={event.id}>
                      <div className="row">
                        <span className="pill">{event.eventType}</span>
                        <span className="muted">{event.createdAt.toLocaleString()}</span>
                      </div>
                      <p>{event.eventSummary}</p>
                      <Evidence ids={jsonList(event.evidenceMessageIds)} unclear={false} />
                    </li>
                  ))}
                </ol>
              </details>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function BriefSection({
  title,
  items
}: {
  title: string;
  items: Array<{ text: string; evidenceMessageIds: string[]; unclear: boolean }>;
}) {
  return (
    <section className="section">
      <h2>{title}</h2>
      <ul className="brief-list">
        {items.map((item, index) => (
          <li className="card" key={`${title}-${index}`}>
            <span>{item.text}</span>
            <Evidence ids={item.evidenceMessageIds} unclear={item.unclear} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stakeholders({ brief }: { brief: ConversationBrief }) {
  return (
    <section className="section">
      <h2>Stakeholder map</h2>
      <ul className="brief-list">
        {brief.stakeholderMap.map((stakeholder) => (
          <li className="card" key={stakeholder.name}>
            <strong>{stakeholder.name}</strong>
            <span className="muted">
              {[stakeholder.role, stakeholder.stance].filter(Boolean).join(" · ") || "Role and stance unclear"}
            </span>
            <Evidence ids={stakeholder.evidenceMessageIds} unclear={stakeholder.unclear} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Risks({ brief }: { brief: ConversationBrief }) {
  return (
    <section className="section">
      <h2>Risks</h2>
      {brief.risks.length === 0 ? (
        <p className="muted">No risks extracted.</p>
      ) : (
        <ul className="brief-list">
          {brief.risks.map((risk, index) => (
            <li className="card" key={`risk-${index}`}>
              <div className="row">
                <span className="pill risk">{risk.severity}</span>
                <span>{risk.summary}</span>
              </div>
              <Evidence ids={risk.evidenceMessageIds} unclear={risk.unclear} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Actions({ brief }: { brief: ConversationBrief }) {
  return (
    <section className="section">
      <h2>Recommended next actions</h2>
      <ul className="brief-list">
        {brief.recommendedNextActions.map((action, index) => (
          <li className="card" key={`action-${index}`}>
            <strong>{action.task}</strong>
            <span className="muted">
              {[action.owner ? `Owner: ${action.owner}` : null, action.dueDate ? `Due: ${action.dueDate}` : null]
                .filter(Boolean)
                .join(" · ") || "Owner and timing unclear"}
            </span>
            <Evidence ids={action.evidenceMessageIds} unclear={action.unclear} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Coverage({ brief }: { brief: ConversationBrief }) {
  return (
    <section className="section">
      <h2>Coverage report</h2>
      <div className="card stack">
        <span>Parsed messages: {brief.coverageReport.parsedMessageCount}</span>
        <span>Messages cited: {brief.coverageReport.messagesWithEvidence.join(", ") || "None"}</span>
        {brief.coverageReport.unsupportedAreas.length > 0 && (
          <span>Unsupported: {brief.coverageReport.unsupportedAreas.join(", ")}</span>
        )}
        {brief.coverageReport.notes.map((note) => (
          <span className="muted" key={note}>
            {note}
          </span>
        ))}
      </div>
    </section>
  );
}

function Evidence({ ids, unclear }: { ids: string[]; unclear: boolean }) {
  return (
    <div className="row">
      {ids.map((id) => (
        <a className="cite" href={`#${id}`} key={id}>
          {id}
        </a>
      ))}
      {unclear && <span className="pill warn">unclear</span>}
    </div>
  );
}

function jsonList(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
