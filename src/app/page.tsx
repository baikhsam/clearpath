import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocTitle } from "@/components/doc-title";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { BADGE } from "@/components/badges";
import { AutoRefresh } from "@/components/auto-refresh";
import { Flash } from "@/components/flash";
import { QueueSkeleton } from "@/components/skeletons";
import { getQueue, type QueueItem } from "@/lib/server/repo";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain/types";
import { plural, waited } from "@/lib/format";
import { toFixText } from "@/lib/domain/wording";

type Tab = "turn" | "waiting" | "approved";
const TABS: { id: Tab; label: string; short?: string; status: QueueItem["status"]; when: string }[] = [
  { id: "turn", label: "Your turn", status: "in_review", when: "Waiting" },
  { id: "waiting", label: "Waiting on submitters", short: "Waiting", status: "sent_back", when: "Sent back" },
  { id: "approved", label: "Approved", status: "approved", when: "Approved" },
];

export const metadata = { title: "Review queue" };

export default function QueuePage({ searchParams }: PageProps<"/">) {
  return (
    <main className="page">
      <div className="qhead">
        <div>
          <h1>Review queue</h1>
          <div className="meta">Oldest first. Each ad shows only what needs your attention.</div>
        </div>
        <Button variant="outline" asChild className="h-9 border-[var(--input)] bg-card px-4"><a href="/export.csv" download><Download aria-hidden="true" />Export to spreadsheet</a></Button>
      </div>
      <Suspense fallback={<QueueSkeleton />}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Queue({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab) ?? TABS[0];
  const all = await getQueue();
  const rows = all
    .filter((q) => q.status === tab.status)
    .sort((a, b) => (tab.id === "approved" ? Date.parse(b.since) - Date.parse(a.since) : Date.parse(a.since) - Date.parse(b.since)));

  const sent = all.find((q) => String(q.id) === sp.sent && q.status === "sent_back");

  return (
    <>
      <AutoRefresh active={rows.some((r) => r.checking)} />
      <DocTitle title={`Review queue (${all.filter((q) => q.status === "in_review").length})`} />
      {sent && <Flash id={`sent-${sent.id}`} param="sent" message={`Sent “${sent.title}” back to ${sent.submitterKind === "affiliate" ? sent.submitterOrg : sent.submitterName}.`} link={{ label: "View", href: "/?tab=waiting" }} />}
      {sp.reset === "1" && <Flash id="reset" param="reset" message="Demo data reset. Everything is back to the start." />}
      <div className="qtools">
        <nav className="seg" aria-label="Queue views">
          {TABS.map((t) => (
            <Link key={t.id} href={t.id === "turn" ? "/" : `/?tab=${t.id}`} aria-current={t.id === tab.id ? "true" : undefined}>
              {t.short ? <><span className="tab-long">{t.label}</span><span className="tab-short">{t.short}</span></> : t.label}<span className="n">{all.filter((q) => q.status === t.status).length}</span>
            </Link>
          ))}
        </nav>
      </div>
      {rows.length === 0 ? (
        <p className="empty">
          {tab.id === "turn" ? "Nothing is waiting on you. New ads appear here as soon as they're submitted." :
           tab.id === "waiting" ? "No ads are with submitters right now." : "Nothing approved yet."}
        </p>
      ) : (
        <div className="panel qtable" role="table" aria-label={tab.label}>
          <div className="tr th" role="row">
            <div role="columnheader">Ad</div><div role="columnheader">{tab.id === "turn" ? "Needs your attention" : tab.id === "waiting" ? "Sent back with" : "How"}</div><div role="columnheader">From</div><div role="columnheader" style={{ textAlign: "right" }}>{tab.when}</div>
          </div>
          {rows.map((q) => (
            <div className="tr link-row" role="row" key={q.id}>
              <div className="c1" role="cell">
                <Link className="t row-link" href={`/review/${q.id}`}>{q.title}</Link>
                <div className="s">{PRODUCT_LABEL[q.product]} · {CHANNEL_LABEL[q.channel]} · version {q.versionNumber}</div>
              </div>
              <div className="c4 att" role="cell"><Attention q={q} tab={tab.id} /></div>
              <div className="c2 s" role="cell">
                {q.submitterKind === "affiliate"
                  ? <>{q.submitterOrg} <Badge className={`ml-1 ${BADGE.neutral}`}>Affiliate</Badge></>
                  : <>{q.submitterName} · Marketing</>}
              </div>
              <div className="c5 wait" role="cell">{waited(q.since)}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Attention({ q, tab }: { q: QueueItem; tab: Tab }) {
  if (tab === "approved") {
    const how = q.approval?.kind === "exact_reuse" ? "Exact copy, approved automatically"
      : q.approval?.kind === "approved_once_fixed" ? `Fixes applied, as ${q.approval.approvedBy} approved`
      : `Approved by ${q.approval?.approvedBy}`;
    return <span className="muted text-sm font-normal">{how}</span>;
  }
  if (tab === "waiting") return <span className="text-sm font-normal">{toFixText(q.sentBackIssues, q.sentBackNotes, "issue")}</span>;
  if (q.checking) return <><span className="spinner" aria-hidden="true" /><span className="muted">Checking…</span></>;
  if (q.checkFailed) return <span className="muted">AI check failed · review manually</span>;

  const parts: React.ReactNode[] = [];
  if (q.baseKind === "previous") {
    if (q.fixed) parts.push(<span key="f" className="good">{q.fixed} fixed</span>);
    if (q.stillOpen) parts.push(<span key="o" className="bad">{q.stillOpen} still open</span>);
    if (q.added) parts.push(<span key="a" className="bad">{plural(q.added, "new problem")}</span>);
    if (!q.stillOpen && !q.added) parts.push(<span key="n" className="muted">nothing new</span>);
  } else {
    parts.push(<span key="k">{q.baseKind === "source" ? `${plural(q.changeCount, "change")} from the approved ad` : "New ad"}</span>);
    parts.push(q.problems ? <span key="p" className="bad">{plural(q.problems, "problem")}</span> : <span key="p" className="good">no problems found</span>);
  }
  return <>{parts}</>;
}
