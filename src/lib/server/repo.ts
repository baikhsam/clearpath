import "server-only";
import { carryIssues, summarize, type Carried, type Summary } from "@/lib/domain/carry";
import { diffFields, listChanges, similarity, type Change, type FieldDiff } from "@/lib/domain/diff";
import { contentHash } from "@/lib/domain/hash";
import { previewOnceFixed } from "@/lib/domain/fixes";
import { anchorIssue, findFixConflict } from "@/lib/domain/annotate";
import { findQuote } from "@/lib/domain/quotes";
import { throughput, type Metrics } from "@/lib/domain/metrics";
import type { AdField, Channel, Finding, IssueSource, Product, Severity } from "@/lib/domain/types";
import { isProblem } from "@/lib/domain/types";
import { liveAi, runChecks, type AiChecker } from "./checks";
import { db } from "./db";

// ---------- Clock ----------

let clock: (() => Date) | null = null;
/** Lets the demo seed write history at past times. Rows can't be edited afterwards. */
export function setClock(fn: (() => Date) | null) { clock = fn; }
const ts = () => (clock ? clock() : new Date()).toISOString();

// ---------- Row types ----------

export type AdStatus = "in_review" | "sent_back" | "approved";
export interface Ad {
  id: number; title: string; product: Product; channel: Channel;
  submitterName: string; submitterOrg: string; submitterKind: "marketing" | "affiliate";
  sourceAdId: number | null; status: AdStatus; createdAt: string; updatedAt: string;
}
export interface Version { id: number; adId: number; number: number; fields: AdField[]; contentHash: string; submittedBy: string; note: string | null; submittedAt: string }
export interface Check { id: number; versionId: number; status: "running" | "done" | "failed"; model: string | null; rulesChecked: number | null; error: string | null; startedAt: string; finishedAt: string | null }
export interface Issue extends Finding { id: number; versionId: number; checkId: number | null; reviewStatus: "open" | "dismissed"; reviewerNote: string | null }
export interface Approval { id: number; adId: number; versionId: number; versionNumber: number; contentHash: string; kind: "person" | "exact_reuse" | "approved_once_fixed"; approvedBy: string; reason: string | null; createdAt: string }
export interface Event { id: number; adId: number; versionId: number | null; actorName: string; actorRole: "reviewer" | "submitter" | "system"; type: string; payload: Record<string, unknown>; createdAt: string }

/* eslint-disable @typescript-eslint/no-explicit-any */
const toAd = (r: any): Ad => ({ id: r.id, title: r.title, product: r.product, channel: r.channel, submitterName: r.submitter_name, submitterOrg: r.submitter_org, submitterKind: r.submitter_kind, sourceAdId: r.source_ad_id, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at });
const toVersion = (r: any): Version => ({ id: r.id, adId: r.ad_id, number: r.number, fields: r.fields, contentHash: r.content_hash, submittedBy: r.submitted_by, note: r.note, submittedAt: r.submitted_at });
const toCheck = (r: any): Check => ({ id: r.id, versionId: r.version_id, status: r.status, model: r.model, rulesChecked: r.rules_checked, error: r.error, startedAt: r.started_at, finishedAt: r.finished_at });
const toIssue = (r: any): Issue => ({ id: r.id, versionId: r.version_id, checkId: r.check_id ?? null, ruleId: r.rule_id, source: r.source as IssueSource, severity: r.severity as Severity, title: r.title, explanation: r.explanation, field: r.field ?? undefined, quote: r.quote ?? undefined, quoteInPrevious: r.quote_in_previous ?? undefined, suggestion: r.suggestion ?? undefined, replacement: r.replacement ?? undefined, citation: r.citation ?? undefined, reviewStatus: r.review_status, reviewerNote: r.reviewer_note, dismissed: r.review_status === "dismissed" });
const toEvent = (r: any): Event => ({ id: r.id, adId: r.ad_id, versionId: r.version_id, actorName: r.actor_name, actorRole: r.actor_role, type: r.type, payload: r.payload, createdAt: r.created_at });
/* eslint-enable @typescript-eslint/no-explicit-any */

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

// ---------- Snapshot of everything (demo scale: one read per table) ----------

interface Snapshot { ads: Ad[]; versions: Version[]; checks: Check[]; issues: Issue[]; approvals: Omit<Approval, "versionNumber">[]; events: Event[] }

async function snapshot(): Promise<Snapshot> {
  const [ads, versions, checks, issues, approvals, events] = await Promise.all([
    db().from("ads").select("*").order("id"),
    db().from("versions").select("*").order("number"),
    db().from("checks").select("*").order("id"),
    db().from("issues").select("*").order("id"),
    db().from("approvals").select("*").order("id"),
    db().from("events").select("*").order("created_at").order("id"),
  ]);
  return {
    ads: must(ads, "load ads").map(toAd),
    versions: must(versions, "load versions").map(toVersion),
    checks: must(checks, "load checks").map(toCheck),
    issues: must(issues, "load issues").map(toIssue),
    approvals: must(approvals, "load approvals").map((r: Record<string, unknown>) => ({ id: r.id as number, adId: r.ad_id as number, versionId: r.version_id as number, contentHash: r.content_hash as string, kind: r.kind as Approval["kind"], approvedBy: r.approved_by as string, reason: r.reason as string | null, createdAt: r.created_at as string })),
    events: must(events, "load events").map(toEvent),
  };
}

/**
 * The issues that count for a version: the latest check's findings plus anything a reviewer raised.
 * A retried check writes a fresh set, so older checks' findings are ignored rather than duplicated.
 */
function currentIssues(s: Snapshot, versionId: number): Issue[] {
  const latest = s.checks.filter((c) => c.versionId === versionId).at(-1);
  return s.issues.filter((i) => i.versionId === versionId && (i.checkId === null || i.checkId === latest?.id));
}

// ---------- Views ----------

export interface Base {
  kind: "previous" | "source";
  adId: number; title: string; number: number; fields: AdField[];
  sentBackAt: string | null;
}

export interface Review {
  ad: Ad;
  versions: Version[];
  version: Version;
  base: Base | null;
  check: Check | null;
  issues: Issue[];
  diffs: FieldDiff[];
  changes: Change[];
  carried: Carried<Issue>;
  summary: Summary;
  approval: Approval | null;
  events: Event[];
  similarity: number | null;
  sourceAd: Ad | null;
  /** The approved ad this one started from, when it was rewritten too much to compare against. */
  unrelatedSource: { adId: number; title: string } | null;
}

/** Below this share of unchanged text, an adaptation is reviewed as a new ad (like a translation-memory cutoff). */
export const SIMILARITY_CUTOFF = 0.5;

function buildReview(s: Snapshot, adId: number, versionNumber?: number): Review {
  const ad = s.ads.find((a) => a.id === adId);
  if (!ad) throw new Error(`Ad ${adId} not found`);
  const versions = s.versions.filter((v) => v.adId === adId);
  const version = versionNumber ? versions.find((v) => v.number === versionNumber) : versions.at(-1);
  // An ad with no version was only half saved (before ads were saved all or nothing): there's nothing to show.
  if (!version) throw new Error(`Ad ${adId} not found`);
  const events = s.events.filter((e) => e.adId === adId);

  let base: Base | null = null;
  let earlier: Issue[] = [];
  const sourceAd = ad.sourceAdId ? s.ads.find((a) => a.id === ad.sourceAdId) ?? null : null;
  if (version.number > 1) {
    const prev = versions.find((v) => v.number === version.number - 1)!;
    const sentBack = events.filter((e) => e.type === "sent_back" && e.versionId === prev.id).at(-1);
    base = { kind: "previous", adId, title: ad.title, number: prev.number, fields: prev.fields, sentBackAt: sentBack?.createdAt ?? null };
    earlier = currentIssues(s, prev.id);
  } else if (sourceAd) {
    const approval = s.approvals.filter((a) => a.adId === sourceAd.id).at(-1);
    const approved = approval && s.versions.find((v) => v.id === approval.versionId);
    if (approved) base = { kind: "source", adId: sourceAd.id, title: sourceAd.title, number: approved.number, fields: approved.fields, sentBackAt: null };
  }
  const sim = base?.kind === "source" ? similarity(base.fields, version.fields) : null;
  let unrelatedSource: Review["unrelatedSource"] = null;
  if (base?.kind === "source" && sim !== null && sim < SIMILARITY_CUTOFF) {
    unrelatedSource = { adId: base.adId, title: base.title };
    base = null;
  }

  const check = s.checks.filter((c) => c.versionId === version.id).at(-1) ?? null;
  const issues = currentIssues(s, version.id);
  const open = issues.filter((i) => i.reviewStatus === "open");
  const carried = carryIssues(earlier, open);
  const diffs = diffFields(base?.fields ?? null, version.fields);
  const summary = summarize(
    { fixed: carried.fixed.filter(isProblem).length, stillOpen: carried.stillOpen.filter(isProblem).length, added: carried.added.filter(isProblem).length },
    base?.kind === "previous" ? base.number : null,
  );
  const a = s.approvals.filter((x) => x.adId === adId).at(-1);
  const approval = a ? { ...a, versionNumber: s.versions.find((v) => v.id === a.versionId)!.number } : null;

  return {
    ad, versions, version, base, check, issues, diffs, changes: listChanges(diffs), carried, summary, approval, events,
    similarity: sim, sourceAd, unrelatedSource,
  };
}

export async function getReview(adId: number, versionNumber?: number): Promise<Review> {
  return buildReview(await snapshot(), adId, versionNumber);
}

export interface QueueItem {
  id: number; title: string; product: Product; channel: Channel;
  submitterName: string; submitterOrg: string; submitterKind: "marketing" | "affiliate";
  status: AdStatus; versionNumber: number; submittedAt: string;
  checking: boolean; checkFailed: boolean;
  problems: number; fixed: number; added: number; stillOpen: number;
  baseKind: "previous" | "source" | null; changeCount: number;
  /** When it reached its current state: submitted, sent back or approved. */
  since: string;
  approval: { kind: Approval["kind"]; approvedBy: string } | null;
  sentBackIssues: number;
  sentBackNotes: number;
}

export async function getQueue(): Promise<QueueItem[]> {
  const s = await snapshot();
  const saved = new Set(s.versions.map((v) => v.adId));
  return s.ads.filter((ad) => saved.has(ad.id)).map((ad) => {
    const r = buildReview(s, ad.id);
    return {
      id: ad.id, title: ad.title, product: ad.product, channel: ad.channel,
      submitterName: ad.submitterName, submitterOrg: ad.submitterOrg, submitterKind: ad.submitterKind,
      status: ad.status, versionNumber: r.version.number, submittedAt: r.version.submittedAt,
      checking: r.check?.status === "running" || (!r.check && ad.status === "in_review"),
      checkFailed: r.check?.status === "failed",
      problems: r.issues.filter((i) => i.reviewStatus === "open" && isProblem(i)).length,
      fixed: r.carried.fixed.filter(isProblem).length, added: r.carried.added.filter(isProblem).length, stillOpen: r.carried.stillOpen.filter(isProblem).length,
      baseKind: r.base?.kind ?? null, changeCount: r.changes.length,
      since: ad.status === "approved" ? r.approval?.createdAt ?? r.version.submittedAt
        : ad.status === "sent_back" ? r.events.filter((e) => e.type === "sent_back").at(-1)?.createdAt ?? r.version.submittedAt
        : r.version.submittedAt,
      approval: r.approval ? { kind: r.approval.kind, approvedBy: r.approval.approvedBy } : null,
      sentBackIssues: r.issues.filter((i) => i.reviewStatus === "open" && isProblem(i)).length,
      sentBackNotes: r.issues.filter((i) => i.reviewStatus === "open" && !isProblem(i)).length,
    };
  });
}

// ---------- Writes ----------

interface Deps {
  ai?: AiChecker;
  /** Run the check after the response is sent (Next's `after`). Tests run it inline. */
  defer?: (task: () => Promise<void>) => void;
}

async function addEvent(e: { adId: number; versionId?: number | null; actorName: string; actorRole: Event["actorRole"]; type: string; payload?: Record<string, unknown> }) {
  must(await db().from("events").insert({ ad_id: e.adId, version_id: e.versionId ?? null, actor_name: e.actorName, actor_role: e.actorRole, type: e.type, payload: e.payload ?? {}, created_at: ts() }), "record event");
}

/**
 * Moves an ad from one status to the next in a single conditional update, so two people acting
 * at once can't both decide: the second finds the status already changed and is refused.
 * It runs before the approval or history rows are written. Those writes aren't in one transaction,
 * so a failure between them can leave a status without its row; at demo scale that's accepted.
 */
async function moveStatus(adId: number, from: AdStatus, to: AdStatus) {
  const rows = must(await db().from("ads").update({ status: to, updated_at: ts() }).eq("id", adId).eq("status", from).select("id"), "update ad") as { id: number }[];
  if (!rows.length) throw new Error("This ad changed while you were looking at it. Reload to see its current state.");
}

async function loadAd(adId: number): Promise<Ad> {
  return toAd(must(await db().from("ads").select("*").eq("id", adId).single(), "load ad"));
}

/** Database version of currentIssues: the latest check's findings plus reviewer-raised issues. */
async function loadCurrentIssues(versionId: number, filter: { status?: Issue["reviewStatus"] } = {}): Promise<Issue[]> {
  const latest = must(await db().from("checks").select("id").eq("version_id", versionId).order("id", { ascending: false }).limit(1), "load latest check") as { id: number }[];
  let q = db().from("issues").select("*").eq("version_id", versionId)
    .or(latest[0] ? `check_id.eq.${latest[0].id},check_id.is.null` : "check_id.is.null");
  if (filter.status) q = q.eq("review_status", filter.status);
  return (must(await q.order("id"), "load issues") as unknown[]).map(toIssue);
}

async function latestVersion(adId: number): Promise<Version> {
  return toVersion(must(await db().from("versions").select("*").eq("ad_id", adId).order("number", { ascending: false }).limit(1).single(), "load version"));
}

/** If this exact text (same product and channel) was already approved by a person, approve it again. */
async function tryExactReuse(ad: Ad, version: Version): Promise<boolean> {
  const candidates = [ad.id, ...(ad.sourceAdId ? [ad.sourceAdId] : [])];
  const rows = must(await db().from("approvals").select("*, versions(number), ads(title, submitter_kind)").in("ad_id", candidates).eq("content_hash", version.contentHash).order("id", { ascending: false }).limit(1), "find approval") as Record<string, unknown>[];
  const match = rows[0];
  if (!match) return false;
  const original = match as { approved_by: string; ad_id: number; versions: { number: number }; ads: { title: string; submitter_kind: Ad["submitterKind"] } };
  // Same words, new context: an affiliate publishing ClearPath's article needs a paid-relationship disclosure
  // that ClearPath's own copy didn't, so it gets a review instead of reusing the approval.
  if (ad.channel === "affiliate_article" && ad.submitterKind === "affiliate" && original.ads.submitter_kind !== "affiliate") return false;
  const reason = `Exact copy of “${original.ads.title}” version ${original.versions.number}, approved by ${original.approved_by}.`;
  await moveStatus(ad.id, "in_review", "approved");
  must(await db().from("approvals").insert({ ad_id: ad.id, version_id: version.id, content_hash: version.contentHash, kind: "exact_reuse", approved_by: original.approved_by, reason, created_at: ts() }), "record approval");
  await addEvent({ adId: ad.id, versionId: version.id, actorName: "ClearPath Review", actorRole: "system", type: "auto_approved", payload: { reason } });
  return true;
}

export async function runChecksForVersion(versionId: number, ai: AiChecker = liveAi): Promise<void> {
  const version = toVersion(must(await db().from("versions").select("*").eq("id", versionId).single(), "load version"));
  const ad = await loadAd(version.adId);
  const prev = version.number > 1
    ? toVersion(must(await db().from("versions").select("*").eq("ad_id", ad.id).eq("number", version.number - 1).single(), "load previous"))
    : null;
  // Read what the reviewer already decided before this run's check becomes the latest one.
  const priorOnThis = await loadCurrentIssues(versionId, { status: "dismissed" });
  const priorOnPrev = prev ? await loadCurrentIssues(prev.id, { status: "dismissed" }) : [];
  const check = must(await db().from("checks").insert({ version_id: versionId, status: "running", started_at: ts() }).select("id").single(), "start check") as { id: number };

  const outcome = await runChecks({ product: ad.product, channel: ad.channel, fields: version.fields }, prev?.fields ?? null, ai, { submitterKind: ad.submitterKind });
  // An issue the reviewer already dismissed stays dismissed: on a retry of this version, or on the next version.
  const stripCarried = (note: string | null) => note?.replace(/^Dismissed on version \d+: /, "") || null;
  const dismissedBefore = [
    ...priorOnThis.filter((i) => i.source !== "reviewer").map((i) => ({ issue: i, note: i.reviewerNote })),
    ...priorOnPrev.filter((i) => i.source !== "reviewer").map((i) => {
      const reason = stripCarried(i.reviewerNote);
      return { issue: i, note: `Dismissed on version ${prev!.number}${reason ? `: ${reason}` : ""}` };
    }),
  ];
  const dismissedNote = (f: Finding) => dismissedBefore.find((d) => carryIssues([{ ...d.issue, dismissed: true }], [f]).dismissedEarlier.length);
  if (outcome.findings.length) {
    must(await db().from("issues").insert(outcome.findings.map((f) => {
      const d = dismissedNote(f);
      return {
        review_status: d ? "dismissed" : "open",
        reviewer_note: d ? d.note : null,
        version_id: versionId, check_id: check.id, rule_id: f.ruleId, source: f.source, severity: f.severity, title: f.title,
        explanation: f.explanation, field: f.field ?? null, quote: f.quote ?? null, suggestion: f.suggestion ?? null, citation: f.citation ?? null, created_at: ts(),
        replacement: f.replacement ?? null, quote_in_previous: f.quoteInPrevious ?? false,
      };
    })), "save issues");
  }
  must(await db().from("checks").update({ status: outcome.status, model: outcome.model, rules_checked: outcome.rulesChecked, error: outcome.error ?? null, finished_at: ts() }).eq("id", check.id), "finish check");
  await addEvent({ adId: ad.id, versionId, actorName: "ClearPath Review", actorRole: "system", type: outcome.status === "done" ? "check_finished" : "check_failed", payload: { issues: outcome.findings.length, error: outcome.error } });
}

async function afterInsert(ad: Ad, version: Version, deps: Deps) {
  if (await tryExactReuse(ad, version)) return;
  if (version.number > 1 && (await tryApprovedOnceFixed(ad, version))) return;
  const task = () => runChecksForVersion(version.id, deps.ai ?? liveAi);
  if (deps.defer) deps.defer(task);
  else await task();
}

export interface NewAd {
  title: string; product: Product; channel: Channel;
  submitterName: string; submitterOrg: string; submitterKind: "marketing" | "affiliate";
  sourceAdId?: number | null; fields: AdField[]; note?: string;
}

export async function createAd(input: NewAd, deps: Deps = {}): Promise<number> {
  // The ad and its first version are saved in one transaction (see create_ad in the migrations),
  // so the queue never sees an ad without a version.
  const saved = must(await db().rpc("create_ad", {
    p_ad: {
      title: input.title, product: input.product, channel: input.channel, submitter_name: input.submitterName,
      submitter_org: input.submitterOrg, submitter_kind: input.submitterKind, source_ad_id: input.sourceAdId ?? null,
      created_at: ts(), updated_at: ts(),
    },
    p_version: {
      fields: input.fields, submitted_by: input.submitterName, note: input.note ?? null, submitted_at: ts(),
      content_hash: contentHash({ product: input.product, channel: input.channel, fields: input.fields }),
    },
  }), "create ad") as { ad: Record<string, unknown>; version: Record<string, unknown> };
  const ad = toAd(saved.ad);
  const version = toVersion(saved.version);
  await addEvent({ adId: ad.id, versionId: version.id, actorName: input.submitterName, actorRole: "submitter", type: "submitted", payload: { note: input.note ?? null } });
  await afterInsert(ad, version, deps);
  return ad.id;
}

export async function submitVersion(adId: number, input: { fields: AdField[]; by: string; note?: string }, deps: Deps = {}): Promise<number> {
  const ad = await loadAd(adId);
  if (ad.status !== "sent_back") throw new Error("Only an ad that was sent back can be resubmitted.");
  const prev = await latestVersion(adId);
  const version = toVersion(must(await db().from("versions").insert({
    ad_id: adId, number: prev.number + 1, fields: input.fields, submitted_by: input.by, note: input.note ?? null,
    content_hash: contentHash({ product: ad.product, channel: ad.channel, fields: input.fields }), submitted_at: ts(),
  }).select("*").single(), "create version"));
  await moveStatus(adId, "sent_back", "in_review");
  await addEvent({ adId, versionId: version.id, actorName: input.by, actorRole: "submitter", type: "resubmitted", payload: { note: input.note ?? null } });
  await carryReviewerIssues(prev, version);
  await afterInsert(ad, version, deps);
  return version.number;
}

export async function sendBack(adId: number, input: {
  reviewer: string; note?: string; approveOnceFixed?: boolean;
  /** Fingerprint of the fixed text the reviewer was shown. If it no longer matches, nothing is approved. */
  shownHash?: string;
}): Promise<void> {
  const ad = await loadAd(adId);
  if (ad.status !== "in_review") throw new Error("Only an ad in review can be sent back.");
  const version = await latestVersion(adId);
  const open = await loadCurrentIssues(version.id, { status: "open" });
  // Approve once fixed: the reviewer approves, in advance, exactly the text the suggested fixes produce.
  let expectedHash: string | null = null;
  if (input.approveOnceFixed) {
    const preview = previewOnceFixed({ product: ad.product, fields: version.fields }, open);
    if (!preview) throw new Error("Approve once fixed needs an exact fix for every open issue.");
    if (preview.problems.length) throw new Error(`Approve once fixed isn't available: the fixed text would still fail “${preview.problems[0].title}”.`);
    expectedHash = contentHash({ product: ad.product, channel: ad.channel, fields: preview.fields });
    if (input.shownHash !== undefined && input.shownHash !== expectedHash) {
      throw new Error("The issues changed since this page loaded, so the fixed text is different. Reload and check it again.");
    }
  }
  await moveStatus(adId, "in_review", "sent_back");
  await addEvent({ adId, versionId: version.id, actorName: input.reviewer, actorRole: "reviewer", type: "sent_back",
    payload: { note: input.note?.trim() || null, issueIds: open.map((i) => i.id), approveOnceFixed: expectedHash } });
}

/** If the reviewer approved "once fixed" and this version is exactly that text, record their approval. */
async function tryApprovedOnceFixed(ad: Ad, version: Version): Promise<boolean> {
  const rows = must(await db().from("events").select("*").eq("ad_id", ad.id).eq("type", "sent_back").order("id", { ascending: false }).limit(1), "load send back") as unknown[];
  const ev = rows[0] ? toEvent(rows[0]) : null;
  if (!ev || !ev.payload.approveOnceFixed || ev.payload.approveOnceFixed !== version.contentHash) return false;
  const reason = `${ev.actorName} approved this text in advance on ${new Date(ev.createdAt).toISOString().slice(0, 10)}: the suggested fixes, applied exactly.`;
  await moveStatus(ad.id, "in_review", "approved");
  must(await db().from("approvals").insert({ ad_id: ad.id, version_id: version.id, content_hash: version.contentHash, kind: "approved_once_fixed", approved_by: ev.actorName, reason, created_at: ts() }), "record approval");
  await addEvent({ adId: ad.id, versionId: version.id, actorName: "ClearPath Review", actorRole: "system", type: "auto_approved", payload: { reason } });
  return true;
}

/** Dismissals carry over to later versions, so each one needs a reason an auditor can read. */
export interface ReviewerIssueInput {
  reviewer: string; title: string; quote: string; explanation: string; severity: Severity;
  /** Exact text to put in place of the quote ("" removes it). Omit when there's no single right rewrite. */
  replacement?: string;
  /** Where the reviewer selected the quote in the latest version. Without it, the quote is searched for. */
  at?: { field: string; start: number; end: number };
}

/** An issue the reviewer raises, tied to exact text in the ad like the automated ones. */
export async function addReviewerIssue(adId: number, input: ReviewerIssueInput): Promise<void> {
  const ad = await loadAd(adId);
  if (ad.status !== "in_review") throw new Error("Only an ad in review can get new issues.");
  const title = input.title.trim();
  const explanation = input.explanation.trim();
  if (!title || !explanation) throw new Error("Give the issue a title and say what's wrong.");
  const version = await latestVersion(adId);
  const typed = input.replacement === undefined ? undefined : input.replacement.trim();
  let located: { field: string; quote: string; replacement?: string };
  if (input.at) {
    const { field, start, end } = input.at;
    const text = version.fields.find((f) => f.name === field)?.text;
    if (text === undefined || start < 0 || end <= start || text.slice(start, end) !== input.quote) {
      throw new Error("The ad has changed since you selected this text. Reload and select it again.");
    }
    located = anchorIssue(version.fields, input.at, typed);
  } else {
    const found = findQuote(version.fields, input.quote);
    if (!found) throw new Error("That text isn't in the ad. Copy it exactly from the ad.");
    located = { field: found.field, quote: found.text, replacement: typed };
  }
  if (located.replacement !== undefined) {
    const conflict = findFixConflict(version.fields, await loadCurrentIssues(version.id, { status: "open" }), located);
    if (conflict) throw new Error(`That text already has a suggested fix (“${conflict.title}”). Dismiss it first, or raise this without a fix.`);
  }
  const replacement = located.replacement === undefined ? null : located.replacement;
  const row = must(await db().from("issues").insert({
    version_id: version.id, check_id: null, rule_id: "reviewer", source: "reviewer", severity: input.severity, title, explanation,
    field: located.field, quote: located.quote, citation: input.reviewer, replacement,
    suggestion: replacement === null ? null : replacement ? `Replace “${located.quote}” with “${replacement}”.` : "Remove it.",
    created_at: ts(),
  }).select("id").single(), "add issue") as { id: number };
  await addEvent({ adId, versionId: version.id, actorName: input.reviewer, actorRole: "reviewer", type: "issue_added", payload: { issueId: row.id, title } });
}

/**
 * Checks re-raise their own findings on every version, but a reviewer's issue has to be carried by hand:
 * it stays open on the new version while its text is still there, and counts as fixed once it's gone.
 */
async function carryReviewerIssues(prev: Version, next: Version) {
  const open = (await loadCurrentIssues(prev.id, { status: "open" })).filter((i) => i.source === "reviewer");
  const rows = open.flatMap((i) => {
    const located = i.quote ? findQuote(next.fields, i.quote) : null;
    if (!located) return [];
    return [{
      version_id: next.id, check_id: null, rule_id: i.ruleId, source: "reviewer", severity: i.severity, title: i.title, explanation: i.explanation,
      field: located.field, quote: located.text, citation: i.citation ?? null, replacement: i.replacement ?? null, suggestion: i.suggestion ?? null, created_at: ts(),
    }];
  });
  if (rows.length) must(await db().from("issues").insert(rows), "carry reviewer issues");
}

export async function dismissIssue(issueId: number, input: { reviewer: string; reason: string }): Promise<void> {
  const reason = input.reason?.trim();
  if (!reason) throw new Error("Say why you're dismissing this issue.");
  const issue = must(await db().from("issues").update({ review_status: "dismissed", reviewer_note: reason }).eq("id", issueId).select("version_id, title, versions(ad_id)").single(), "dismiss issue") as unknown as { version_id: number; title: string; versions: { ad_id: number } };
  await addEvent({ adId: issue.versions.ad_id, versionId: issue.version_id, actorName: input.reviewer, actorRole: "reviewer", type: "issue_dismissed", payload: { issueId, title: issue.title, reason } });
}

export async function restoreIssue(issueId: number, input: { reviewer: string }): Promise<void> {
  const issue = must(await db().from("issues").update({ review_status: "open", reviewer_note: null }).eq("id", issueId).select("version_id, title, versions(ad_id)").single(), "restore issue") as unknown as { version_id: number; title: string; versions: { ad_id: number } };
  await addEvent({ adId: issue.versions.ad_id, versionId: issue.version_id, actorName: input.reviewer, actorRole: "reviewer", type: "issue_restored", payload: { issueId, title: issue.title } });
}

export async function approve(adId: number, input: { reviewer: string; reason?: string }): Promise<void> {
  const ad = await loadAd(adId);
  if (ad.status !== "in_review") throw new Error("Only an ad in review can be approved.");
  const version = await latestVersion(adId);
  const blocking = (await loadCurrentIssues(version.id, { status: "open" })).filter((i) => i.severity === "must_fix");
  if (blocking.length && !input.reason?.trim()) {
    throw new Error(`Can't approve while ${blocking.length} must-fix ${blocking.length === 1 ? "issue is" : "issues are"} open.`);
  }
  await moveStatus(adId, "in_review", "approved");
  must(await db().from("approvals").insert({ ad_id: adId, version_id: version.id, content_hash: version.contentHash, kind: "person", approved_by: input.reviewer, reason: input.reason?.trim() || null, created_at: ts() }), "record approval");
  await addEvent({ adId, versionId: version.id, actorName: input.reviewer, actorRole: "reviewer", type: "approved", payload: { reason: input.reason?.trim() || null, overrode: blocking.length } });
}

export async function resetDemo(opts: { seed?: boolean } = {}): Promise<void> {
  must(await db().rpc("reset_demo"), "reset demo");
  if (opts.seed ?? true) {
    const { seedDemo } = await import("./seed");
    await seedDemo();
  }
}

export interface ApprovedSource { id: number; title: string; product: Product; channel: Channel; fields: AdField[] }

/** ClearPath's own approved ads, which affiliates can reuse or adapt. */
export async function getApprovedSources(): Promise<ApprovedSource[]> {
  const s = await snapshot();
  return s.ads
    .filter((a) => a.status === "approved" && a.submitterKind === "marketing")
    .map((a) => {
      const approval = s.approvals.filter((x) => x.adId === a.id).at(-1)!;
      const v = s.versions.find((x) => x.id === approval.versionId)!;
      return { id: a.id, title: a.title, product: a.product, channel: a.channel, fields: v.fields };
    });
}

export interface Activity {
  events: (Event & { adTitle: string; versionNumber: number | null })[];
  metrics: Metrics;
}

/** Everything that happened, newest first, plus the throughput measures the app records. */
export async function getActivity(limit = 60): Promise<Activity> {
  const s = await snapshot();
  const title = new Map(s.ads.map((a) => [a.id, a.title]));
  const vnum = new Map(s.versions.map((v) => [v.id, v.number]));
  const aiIssues = s.versions.flatMap((v) => currentIssues(s, v.id)).filter((i) => i.source === "ai");
  const metrics = throughput({ ads: s.ads, versions: s.versions, events: s.events, approvals: s.approvals, aiIssues });
  return {
    events: [...s.events].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id).slice(0, limit).map((e) => ({ ...e, adTitle: title.get(e.adId) ?? "", versionNumber: e.versionId ? vnum.get(e.versionId) ?? null : null })),
    metrics,
  };
}
