import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getActivity } from "@/lib/server/repo";
import { dateTime } from "@/lib/format";
import { eventText } from "@/lib/events";

export default function HistoryPage() {
  return (
    <main className="page">
      <h1>Activity</h1>
      <div className="meta">Every submission, check and decision, kept permanently. History can be added to, never edited.</div>
      <Suspense fallback={<p className="empty">Loading…</p>}>
        <ActivityList />
      </Suspense>
    </main>
  );
}

const hours = (ms: number | null) => (ms === null ? "–" : ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : `${(ms / 3_600_000).toFixed(1)} h`);

async function ActivityList() {
  await connection();
  const { events, metrics } = await getActivity();
  const stats = [
    { label: "Median time to first review", value: hours(metrics.medianFirstDecisionMs) },
    { label: "Versions per approved ad", value: metrics.roundsPerApproval === null ? "–" : metrics.roundsPerApproval.toFixed(1) },
    { label: "Approved without another review round", value: `${metrics.approvedWithoutRound} of ${metrics.approved}` },
    { label: "In review now", value: String(metrics.inReview) },
  ];
  return (
    <>
      <div className="panel" style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {stats.map((s) => (
          <div key={s.label} className="panel-b">
            <div className="muted" style={{ fontSize: 13 }}>{s.label}</div>
            <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4 }}>{s.value}</div>
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Measured from the history below. These are the numbers that show whether reviewers are spending less time per ad.</p>
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-b">
          <ol className="hist">
            {events.map((e) => (
              <li key={e.id} style={{ gridTemplateColumns: "130px 1fr" }}>
                <span className="muted">{dateTime(e.createdAt)}</span>
                <span>
                  <b>{e.actorName}</b> {eventText(e.type, e.payload)}
                  <span className="subtle"> · <Link href={`/review/${e.adId}`} className="underline underline-offset-2">{e.adTitle}</Link>{e.versionNumber ? `, version ${e.versionNumber}` : ""}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
