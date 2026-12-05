import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdPreview } from "@/components/ad-preview";
import { MyAdSkeleton } from "@/components/skeletons";
import { MyStatus } from "@/components/my-status";
import { ResubmitForm, type FeedbackIssue } from "@/components/resubmit-form";
import { resubmit } from "@/app/actions";
import { getReview, type Review } from "@/lib/server/repo";
import { SUBMITTERS } from "@/lib/server/seed-data";
import { CHANNEL_FIELDS, CHANNEL_LABEL, PRODUCT_LABEL, isProblem } from "@/lib/domain/types";
import { sentBackText } from "@/lib/domain/wording";
import { ago, dateTime } from "@/lib/format";
import { AutoRefresh } from "@/components/auto-refresh";
import { DocTitle } from "@/components/doc-title";

export const metadata = { title: "My ad" };

export default function MyAdPage({ params }: PageProps<"/my/[who]/ads/[id]">) {
  return (
    <main className="page">
      <Suspense fallback={<MyAdSkeleton />}>
        <MyAd params={params} />
      </Suspense>
    </main>
  );
}

async function MyAd({ params }: { params: PageProps<"/my/[who]/ads/[id]">["params"] }) {
  await connection();
  const { who, id } = await params;
  const me = SUBMITTERS.find((s) => s.slug === who);
  if (!me) notFound();
  let r: Review;
  try { r = await getReview(Number(id)); } catch { notFound(); }
  if (r.ad.submitterName !== me.name) notFound();

  const sentBack = r.events.filter((e) => e.type === "sent_back").at(-1);
  const note = sentBack?.payload.note as string | null | undefined;
  const sentIds = new Set((sentBack?.payload.issueIds as number[] | undefined) ?? []);
  const issues: FeedbackIssue[] = r.issues
    .filter((i) => i.reviewStatus === "open" && (sentIds.size === 0 || sentIds.has(i.id)))
    .map(({ id, ruleId, source, severity, title, explanation, field, quote, quoteInPrevious, suggestion, replacement, citation }) =>
      ({ id, ruleId, source, severity, title, explanation, field, quote, quoteInPrevious, suggestion, replacement, citation }));
  const fields = CHANNEL_FIELDS[r.ad.channel].map((t) => r.version.fields.find((f) => f.name === t.name) ?? { name: t.name, label: t.label, text: "" });
  const rows = Object.fromEntries(CHANNEL_FIELDS[r.ad.channel].map((t) => [t.name, t.rows]));
  const checking = r.ad.status === "in_review" && r.check?.status !== "done" && r.check?.status !== "failed";

  return (
    <>
      <AutoRefresh active={checking} />
      <DocTitle title={r.ad.title} />
      <Link className="crumb" href={`/my/${me.slug}`}>← My ads</Link>
      <div className="head">
        <div>
          <h1>{r.ad.title}</h1>
          <div className="meta">
            <MyStatus q={{ status: r.ad.status, sentBackIssues: issues.filter(isProblem).length, approval: null }} />
            <span>{PRODUCT_LABEL[r.ad.product]} · {CHANNEL_LABEL[r.ad.channel]}</span>
            <span className="dot">Version {r.version.number}</span>
          </div>
        </div>
      </div>

      {r.ad.status === "sent_back" && (
        <>
          {sentBack && (
            <div className="callout">
              <div>
                <div><b>{sentBack.actorName}</b> <span className="muted">· Compliance · {ago(sentBack.createdAt)}</span></div>
                <div>{note || sentBackText(issues)}</div>
                {Boolean(sentBack.payload.approveOnceFixed) && (
                  <div style={{ marginTop: 8, color: "var(--insert-line)", fontWeight: 500 }}>
                    {sentBack.actorName.split(" ")[0]} approved this in advance. Apply every suggestion as is, change nothing else, and it&apos;s approved as soon as you resubmit.
                  </div>
                )}
              </div>
            </div>
          )}
          <ResubmitForm action={resubmit.bind(null, me.slug, r.ad.id)} fields={fields} issues={issues} nextVersion={r.version.number + 1} rows={rows} />
        </>
      )}

      {r.ad.status !== "sent_back" && (
        <>
          <div className={`callout ${r.ad.status === "approved" ? "good" : ""}`}>
            <div>
              {r.ad.status === "approved"
                ? <><b>Approved{r.approval ? ` on ${dateTime(r.approval.createdAt)}` : ""}.</b> {r.approval?.kind === "exact_reuse" ? "This is an exact copy of an approved ClearPath ad, so it was approved right away."
                  : r.approval?.kind === "approved_once_fixed" ? `${r.approval.approvedBy} approved it in advance, and your fixes matched exactly. It can run as shown below.`
                  : "It can run as shown below."} Any edit needs a new review.</>
                : <><b>With compliance.</b> {checking ? "Automatic checks are running. " : ""}You&apos;ll get an email when it&apos;s reviewed. Submitted {ago(r.version.submittedAt)}.</>}
            </div>
          </div>
          <section className="panel" style={{ marginTop: 24, maxWidth: 760 }}>
            <div className="panel-b">
              <AdPreview channel={r.ad.channel} fields={r.version.fields.map((f) => ({ name: f.name, label: f.label, node: f.text, empty: !f.text }))} />
            </div>
          </section>
        </>
      )}
    </>
  );
}
