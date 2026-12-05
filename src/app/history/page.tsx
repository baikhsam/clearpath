import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getActivity } from "@/lib/server/repo";
import { dateTime, plural } from "@/lib/format";
import { eventText } from "@/lib/events";
import { ActivitySkeleton } from "@/components/skeletons";

export const metadata = { title: "Activity" };

export default function HistoryPage() {
  return (
    <main className="page">
      <h1>Activity</h1>
      <div className="meta">Every submission, check and decision, kept permanently. History can be added to, never edited.</div>
      <Suspense fallback={<ActivitySkeleton />}>
        <ActivityList />
      </Suspense>
    </main>
  );
}

const hours = (ms: number | null) => (ms === null ? "–" : ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : `${(ms / 3_600_000).toFixed(1)} h`);

async function ActivityList() {
  await connection();
  const { events, metrics } = await getActivity();
  const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "–");
  const stats = [
    { label: "Median time to a reviewer's first decision", value: hours(metrics.medianFirstDecisionMs), note: "From submission to sent back or approved. Automatic approvals left out." },
    { label: "Review rounds per approved ad", value: metrics.roundsPerApproval === null ? "–" : metrics.roundsPerApproval.toFixed(1), note: "Versions per ad a reviewer approved. Exact copies left out." },
    { label: "Approved with no extra round", value: `${metrics.exactCopies + metrics.approvedInAdvance} of ${metrics.approved}`, note: `${plural(metrics.exactCopies, "exact copy", "exact copies")}, ${metrics.approvedInAdvance} approved in advance once fixed.` },
    { label: "AI flags dismissed", value: pct(metrics.aiDismissed, metrics.aiFlags), note: `${metrics.aiDismissed} of ${plural(metrics.aiFlags, "flag")}. Safety check: a rising share means the AI is getting noisy.` },
    { label: "In review now", value: String(metrics.inReview), note: "" },
  ];
  return (
    <>
      <div className="panel" style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {stats.map((s) => (
          <div key={s.label} className="panel-b">
            <div className="muted" style={{ fontSize: 13 }}>{s.label}</div>
            <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4 }}>{s.value}</div>
            {s.note && <div className="subtle" style={{ fontSize: 12, marginTop: 4 }}>{s.note}</div>}
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Measured from the history below. Not measured yet: reviewer minutes per ad (needs time-on-page tracking) and problems found after approval (needs monitoring of live ads).</p>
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
