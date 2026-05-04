import Link from "next/link";
import { analyzeThread } from "@/app/actions";
import { sampleThread } from "@/lib/sample";
import { listThreads } from "@/lib/persistence";

export default async function Home() {
  const recentThreads = await listThreads().catch(() => []);

  return (
    <main className="shell">
      <div className="topbar">
        <div>
          <div className="brand">ThreadPilot</div>
          <div className="muted">Paste an email thread. Get a cited conversation state brief.</div>
        </div>
      </div>

      <div className="grid">
        <section className="panel">
          <h1>Analyze thread</h1>
          <form action={analyzeThread} className="stack">
            <textarea
              className="thread-input"
              name="thread"
              defaultValue={sampleThread}
              aria-label="Email thread"
            />
            <div className="row">
              <button className="button" type="submit">
                Generate brief
              </button>
              <span className="muted">No sending, auth, email, or calendar integration.</span>
            </div>
          </form>
        </section>

        <aside className="panel stack">
          <h2>Recent briefs</h2>
          {recentThreads.length === 0 ? (
            <p className="muted">Run the sample thread to create the first stored brief.</p>
          ) : (
            <ul className="brief-list">
              {recentThreads.map((thread) => (
                <li key={thread.id} className="card">
                  <Link href={`/thread/${thread.id}`}>
                    <strong>{thread.title}</strong>
                  </Link>
                  <div className="muted">
                    {thread.messages.length} messages · {thread.createdAt.toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
