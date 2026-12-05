import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BADGE } from "@/components/badges";
import { AdPreview, type PreviewField } from "@/components/ad-preview";
import { AutoRefresh } from "@/components/auto-refresh";
import { Pin, Redline, RedlineKey } from "@/components/redline";
import { AddIssueForm } from "@/components/add-issue-form";
import { AnnotatableAd } from "@/components/annotatable-ad";
import { MarkerLinks } from "@/components/marker-links";
import { ReviewSkeleton } from "@/components/skeletons";
import { DecisionButton, DecisionProbe, DecisionProvider, SubmitButton } from "@/components/pending";
import { DismissForm } from "@/components/dismiss-form";
import { DocTitle } from "@/components/doc-title";
import { StickyIfFits } from "@/components/sticky-if-fits";
import { Check, Flag } from "lucide-react";
import { addIssue, addIssueAt, approve, dismissIssue, restoreIssue, retryCheck, sendBack } from "@/app/actions";
import { buildMarkers, type Marker, type RenderField } from "@/lib/domain/markers";
import { previewOnceFixed } from "@/lib/domain/fixes";
import { diffFields } from "@/lib/domain/diff";
import { contentHash } from "@/lib/domain/hash";
import { RULES } from "@/lib/domain/rules";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain/types";
import { getReview, type Issue, type Review } from "@/lib/server/repo";
import { ago, dateTime, plural, shortDate } from "@/lib/format";
import { eventText } from "@/lib/events";

export const metadata = { title: "Review" };

export default function ReviewPage({ params, searchParams }: PageProps<"/review/[id]">) {
  return (
    <main className="page">
      <Link className="crumb" href="/">← Queue</Link>
      <Suspense fallback={<ReviewSkeleton />}>
        <ReviewScreen params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type View = "marked" | "clean" | "before";

async function ReviewScreen({ params, searchParams }: Pick<PageProps<"/review/[id]">, "params" | "searchParams">) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  let r: Review;
  try { r = await getReview(Number(id)); } catch { notFound(); }
  const view: View = sp.view === "clean" || (sp.view === "before" && r.base) ? (sp.view as View) : "marked";

  const checking = r.check?.status === "running" || (!r.check && r.ad.status === "in_review" && !r.approval);
  const open = r.issues.filter((i) => i.reviewStatus === "open");
  const dismissed = r.issues.filter((i) => i.reviewStatus === "dismissed");
  const built = buildMarkers(r.diffs, r.version.fields, checking ? [] : open, checking ? [] : r.carried.fixed);
  const mustFix = open.filter((i) => i.severity === "must_fix").length;
  const firstName = r.ad.submitterName.split(" ")[0];
  const onceFixed = !checking && r.ad.status === "in_review" ? previewOnceFixed({ product: r.ad.product, fields: r.version.fields }, open) : null;

  const before: PreviewField[] = (r.base?.fields ?? []).map((f) => ({ name: f.name, label: f.label, node: f.text, empty: !f.text }));
  const segs = built.fields.flatMap((f) => f.segments);
  const canAnnotate = r.ad.status === "in_review" && !checking;
  const plain: RenderField[] = r.version.fields.map((f) => ({ name: f.name, label: f.label, segments: f.text ? [{ kind: "equal", text: f.text, start: 0, problem: false }] : [] }));

  const approveAction = approve.bind(null, r.ad.id), sendBackAction = sendBack.bind(null, r.ad.id);

  return (
    <DecisionProvider>
      <AutoRefresh active={checking} />
      <DocTitle title={r.ad.title} />
      <MarkerLinks />
      <div className="head">
        <div>
          <h1>{r.ad.title}</h1>
          <div className="meta">
            <StatusBadge r={r} />
            <span>{r.ad.submitterKind === "affiliate" ? `${r.ad.submitterName} · ${r.ad.submitterOrg} (affiliate)` : `${r.ad.submitterName} · Marketing`}</span>
            <span className="dot">{PRODUCT_LABEL[r.ad.product]} · {CHANNEL_LABEL[r.ad.channel]}</span>
            <span className="dot">Version {r.version.number}, {r.version.number > 1 ? "resubmitted" : "submitted"} {ago(r.version.submittedAt)}</span>
          </div>
        </div>
        {r.ad.status === "in_review" && <Decision r={r} checking={checking} open={open.length} mustFix={mustFix} approve={approveAction} sendBack={sendBackAction} />}
      </div>

      <Outcome r={r} />

      <div className="grid2">
        <StickyIfFits className="ad-col">
        <section className="panel" aria-label="The ad">
          <div className="panel-h">
            <div className="compare">
              {r.base?.kind === "previous" ? <>Changes since <b>version {r.base.number}</b>{r.base.sentBackAt && <>, sent back {shortDate(r.base.sentBackAt)}</>}</>
                : r.base?.kind === "source" ? <>Changes from the approved ad <b>{r.base.title}</b> · {Math.round((r.similarity ?? 0) * 100)}% the same</>
                : r.unrelatedSource ? <>Version {r.version.number} · started from <b>{r.unrelatedSource.title}</b>, but only {Math.round((r.similarity ?? 0) * 100)}% is the same, so it&apos;s reviewed as a new ad</>
                : <>Version {r.version.number}</>}
            </div>
            <nav className="seg" aria-label="How to show the ad">
              <ViewLink id={r.ad.id} v="marked" cur={view}>{r.base ? "With changes marked" : "With problems marked"}</ViewLink>
              <ViewLink id={r.ad.id} v="clean" cur={view}>As customers see it</ViewLink>
              {r.base && <ViewLink id={r.ad.id} v="before" cur={view}>{r.base.kind === "source" ? "Approved ad" : `Version ${r.base.number}`}</ViewLink>}
            </nav>
          </div>
          <div className="panel-b">
            {view === "before"
              ? <AdPreview channel={r.ad.channel} fields={before} />
              : <AnnotatableAd channel={r.ad.channel} fields={view === "marked" ? built.fields : plain} text={r.version.fields} canAnnotate={canAnnotate} action={addIssueAt.bind(null, r.ad.id)} />}
            {canAnnotate && view !== "before" && <p className="annot-hint">Select text in the ad to flag an issue or suggest an edit.</p>}
            {view === "marked" && (
              <RedlineKey added={segs.some((s) => s.kind === "insert")} removed={segs.some((s) => s.kind === "delete")} problem={segs.some((s) => s.problem)} />
            )}
          </div>
        </section>
        </StickyIfFits>

        <section className="panel" aria-label="Review">
          <div className="panel-b">
            {checking ? (
              <>
                <div className="summary" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className="spinner" aria-hidden="true" />
                  {r.changes.length ? `${plural(r.changes.length, "change")}. Checking against ${RULES.length} rules…` : `Checking against ${RULES.length} rules…`}
                </div>
                <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>
                  {r.changes.length ? "The changes are ready to read now. Problems will appear next to them." : "The ad is ready to read now. Problems will appear next to it."}
                </div>
              </>
            ) : (
              <div className="summary" role="status">
                <b className={r.summary.tone}>{r.summary.lead}</b> {r.summary.rest}
              </div>
            )}

            {r.check?.status === "failed" && (
              <div className="callout" style={{ marginTop: 16 }}>
                <div>
                  <div><b>The AI check didn&apos;t finish.</b> {r.check.error}</div>
                  <div className="muted" style={{ fontSize: 13 }}>Rule checks still ran. You can review manually or try again.</div>
                  <form action={retryCheck.bind(null, r.ad.id)} style={{ marginTop: 8 }}><SubmitButton variant="outline" size="sm" pendingText="Starting the check…">Try the AI check again</SubmitButton></form>
                </div>
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              {built.markers.map((m) => <MarkerItem key={m.n} m={m} r={r} canAct={r.ad.status === "in_review"} />)}
            </div>

            {r.ad.status === "in_review" && !checking && <AddIssueForm action={addIssue.bind(null, r.ad.id)} />}

            {dismissed.length > 0 && (
              <details className="checked">
                <summary>{plural(dismissed.length, "dismissed issue")}</summary>
                {dismissed.map((i) => (
                  <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginTop: 8 }}>
                    <span><b className="text-foreground">{i.title}</b>{i.quote && <> · <span className="quote">{i.quote}</span></>}{i.reviewerNote && <> · {i.reviewerNote}</>}</span>
                    {r.ad.status === "in_review" && <form action={restoreIssue.bind(null, i.id)}><SubmitButton variant="ghost" size="sm" pendingText="Restoring…">Restore</SubmitButton></form>}
                  </div>
                ))}
              </details>
            )}

            {!checking && r.check && (
              <details className="checked" style={{ marginTop: dismissed.length ? 12 : 0 }}>
                <summary>{RULES.length} rules checked{r.check.model ? ` · AI checks by ${r.check.model}` : ""}</summary>
                <ul className="rules">
                  {RULES.map((rule) => ({ rule, hit: r.issues.some((i) => i.ruleId === rule.id && i.reviewStatus === "open") }))
                    .sort((a, b) => Number(b.hit) - Number(a.hit))
                    .map(({ rule, hit }) => (
                      <li key={rule.id} className={hit ? "hit" : undefined}>
                        {hit ? <Flag aria-hidden="true" /> : <Check aria-hidden="true" />}
                        <span><span className="sr-only">{hit ? "Flagged: " : "Passed: "}</span>{rule.title} <span className="subtle">({rule.checkedBy === "rule" ? "rule check" : "AI judgment"} · {rule.citation})</span></span>
                      </li>
                    ))}
                </ul>
              </details>
            )}

            {r.ad.status === "in_review" && (
              <form id="decision" style={{ marginTop: 16 }}>
                <DecisionProbe />
                <label className="flabel" htmlFor="note">Note to {firstName} <span className="subtle">(optional)</span></label>
                <Textarea id="note" name="note" rows={3} placeholder="Add context for the issues above…" className="border-[var(--input)] bg-card" />
                {onceFixed && <OnceFixed r={r} preview={onceFixed} firstName={firstName} />}
                <div className="decision-foot">
                  <Decision r={r} checking={checking} open={open.length} mustFix={mustFix} approve={approveAction} sendBack={sendBackAction} />
                </div>
              </form>
            )}
          </div>
        </section>
      </div>

      <History r={r} />
    </DecisionProvider>
  );
}

/** The exact text "approve once fixed" approves, shown before the reviewer commits to it. */
function OnceFixed({ r, preview, firstName }: { r: Review; preview: NonNullable<ReturnType<typeof previewOnceFixed>>; firstName: string }) {
  if (preview.problems.length) {
    return (
      <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        Approve once fixed isn&apos;t offered: with the suggested fixes applied, the ad would still fail “{preview.problems[0].title}”.
      </p>
    );
  }
  const changed = diffFields(r.version.fields, preview.fields).filter((d) => d.segments.some((s) => s.kind !== "equal"));
  const hash = contentHash({ product: r.ad.product, channel: r.ad.channel, fields: preview.fields });
  return (
    <div className="oncefixed">
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14 }}>
        <input type="checkbox" name="approveOnceFixed" className="check" />
        <span><b>Approve once these fixes are applied</b><br /><span className="muted" style={{ fontSize: 13 }}>If {firstName} resubmits exactly the text below, it&apos;s approved without coming back to you. Rule checks pass on it.</span></span>
      </label>
      <input type="hidden" name="shownHash" value={hash} />
      <div className="oncefixed-text" aria-label="The text you would approve">
        {changed.map((d) => (
          <div key={d.name}>
            <div className="subtle" style={{ fontSize: 12 }}>{d.label}</div>
            <div><Redline segments={d.segments.map((s) => ({ kind: s.kind, text: s.text, problem: false }))} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Approve and Send back, shown at the top of the page and again under the note. */
function Decision({ r, checking, open, mustFix, approve, sendBack }: {
  r: Review; checking: boolean; open: number; mustFix: number;
  approve: (form: FormData) => Promise<void>; sendBack: (form: FormData) => Promise<void>;
}) {
  return (
    <div className="actions">
      {checking ? (
        <>
          <div className="row">
            <Button variant="outline" size="lg" disabled>Approve</Button>
            <DecisionButton size="lg" intent="send_back" action={sendBack} pendingText="Sending back…">Send back</DecisionButton>
          </div>
          <div className="reason">Approve turns on when the check finishes.</div>
        </>
      ) : open ? (
        <>
          <div className="row">
            <DecisionButton variant="outline" size="lg" disabled={mustFix > 0} intent="approve" action={approve} pendingText="Approving…">Approve</DecisionButton>
            <DecisionButton size="lg" intent="send_back" action={sendBack} pendingText="Sending back…">Send back with {plural(open, "issue")}</DecisionButton>
          </div>
          {mustFix > 0 && <div className="reason">Approve is off while {plural(mustFix, "must-fix issue")} {mustFix === 1 ? "is" : "are"} open.</div>}
        </>
      ) : (
        <div className="row">
          <DecisionButton variant="outline" size="lg" intent="send_back" action={sendBack} pendingText="Sending back…">Send back</DecisionButton>
          <DecisionButton size="lg" intent="approve" action={approve} pendingText="Approving…">Approve version {r.version.number}</DecisionButton>
        </div>
      )}
    </div>
  );
}

function ViewLink({ id, v, cur, children }: { id: number; v: View; cur: View; children: ReactNode }) {
  return <Link href={v === "marked" ? `/review/${id}` : `/review/${id}?view=${v}`} aria-current={v === cur ? "true" : undefined} scroll={false}>{children}</Link>;
}

function StatusBadge({ r }: { r: Review }) {
  if (r.ad.status === "in_review") return <Badge className={BADGE.turn}>Your turn</Badge>;
  if (r.ad.status === "sent_back") return <Badge className={BADGE.neutral}>Waiting on {r.ad.submitterName.split(" ")[0]}</Badge>;
  return <Badge className={BADGE.fixed}>Approved</Badge>;
}

function Outcome({ r }: { r: Review }) {
  if (r.ad.status === "approved" && r.approval) {
    const text = r.approval.kind === "exact_reuse" ? r.approval.reason
      : r.approval.kind === "approved_once_fixed" ? `${r.approval.approvedBy} approved this in advance, once the suggested fixes were applied. They were applied exactly, with no other changes.`
      : `Approved by ${r.approval.approvedBy} on ${dateTime(r.approval.createdAt)}.${r.approval.reason ? ` Reason: ${r.approval.reason}` : ""}`;
    return <div className="callout good"><div><b>Approved version {r.approval.versionNumber}.</b> {text} Any edit to the text needs a new review.</div></div>;
  }
  if (r.ad.status === "sent_back") {
    const ev = r.events.filter((e) => e.type === "sent_back").at(-1);
    return <div className="callout"><div><b>Sent back to {r.ad.submitterName} {ev ? ago(ev.createdAt) : ""}.</b> Their next version will show up in your queue with only what changed.</div></div>;
  }
  return null;
}

const SEVERITY: Record<Issue["severity"], { label: string; cls: string }> = {
  must_fix: { label: "Must fix", cls: BADGE.must },
  should_fix: { label: "Should fix", cls: BADGE.neutral },
  note: { label: "Note", cls: BADGE.neutral },
};

const SOURCE_LABEL: Record<Issue["source"], string> = { ai: "AI judgment", rule: "Rule check", reviewer: "Raised by reviewer" };

function changeText(m: Marker<Issue>): string {
  const c = m.change!;
  if (c.inserted && c.deleted) return `Changed “${c.deleted}” to “${c.inserted}”`;
  if (c.inserted) return `Added “${c.inserted}”`;
  return `Removed “${c.deleted}”`;
}

function MarkerItem({ m, r, canAct }: { m: Marker<Issue>; r: Review; canAct: boolean }) {
  const stillOpen = new Set(r.carried.stillOpen.map((i) => i.id));
  return (
    <div className="item" id={`item-${m.n}`} data-item={m.n}>
      <Pin n={m.n} tone={m.tone} />
      <div>
        {m.change && m.issues.length === 0 && (
          <>
            {m.fixes.length > 0 && <div className="item-tags"><Badge className={BADGE.fixed}>Fixed</Badge></div>}
            <div className={m.fixes.length ? "item-t" : "muted"}>{changeText(m)}</div>
          </>
        )}
        {!m.change && m.fixes.length > 0 && <div className="item-tags"><Badge className={BADGE.fixed}>Fixed</Badge></div>}
        {m.fixes.length > 0 && (
          <div className="muted">Fixes your {m.fixes.length === 1 ? "issue" : "issues"}: {m.fixes.map((f) => `“${f.title}”`).join(", ")}.</div>
        )}
        {m.issues.map((i, k) => (
          <div key={i.id} style={{ marginTop: k ? 16 : 0 }}>
            <div className="item-tags">
              <Badge className={SEVERITY[i.severity].cls}>{SEVERITY[i.severity].label}</Badge>
              {stillOpen.has(i.id) && <Badge className={BADGE.neutral}>Still open</Badge>}
              <span className="subtle">{SOURCE_LABEL[i.source]} · {i.citation}</span>
            </div>
            <div className="item-t">{i.title}</div>
            <div className="muted">{i.quote && !i.explanation.includes(i.quote) && <><span className="quote">{i.quote}</span> </>}{i.explanation}</div>
            {i.suggestion && <div className="fix"><b>Suggested fix:</b> {i.suggestion}</div>}
            {canAct && <DismissForm id={i.id} title={i.title} action={dismissIssue.bind(null, i.id)} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function History({ r }: { r: Review }) {
  const vnum = new Map(r.versions.map((v) => [v.id, v.number]));
  return (
    <details className="panel" style={{ marginTop: 24 }}>
      <summary className="panel-h" style={{ cursor: "pointer", borderBottom: 0 }}><span className="flabel" style={{ margin: 0 }}>History · {plural(r.versions.length, "version")}, {plural(r.events.length, "event")}</span></summary>
      <div className="panel-b" style={{ paddingTop: 0 }}>
        <ol className="hist">
          {[...r.events].reverse().map((e) => (
            <li key={e.id}>
              <span className="muted">{dateTime(e.createdAt)}</span>
              <span><b>{e.actorName}</b> {eventText(e.type, e.payload)}{e.versionId ? <span className="subtle"> · version {vnum.get(e.versionId)}</span> : null}</span>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
