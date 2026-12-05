"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import * as repo from "@/lib/server/repo";
import { REVIEWER, SUBMITTERS } from "@/lib/server/seed-data";
import type { AddIssueState } from "@/components/add-issue-form";
import type { AddIssueAtInput } from "@/components/annotatable-ad";
import { CHANNEL_FIELDS, type AdField, type Channel, type Product } from "@/lib/domain/types";

const MAX_FIELD = 4000;
const defer = (task: () => Promise<void>) => after(task);

function readFields(form: FormData, channel: Channel): AdField[] {
  return CHANNEL_FIELDS[channel].map((f) => ({
    name: f.name,
    label: f.label,
    text: String(form.get(`field:${f.name}`) ?? "").slice(0, MAX_FIELD).trim(),
  }));
}

export async function sendBack(adId: number, form: FormData) {
  await repo.sendBack(adId, {
    reviewer: REVIEWER,
    note: String(form.get("note") ?? ""),
    approveOnceFixed: form.get("approveOnceFixed") === "on",
    shownHash: String(form.get("shownHash") ?? "") || undefined,
  });
  redirect("/?sent=" + adId);
}

export async function approve(adId: number, form: FormData) {
  await repo.approve(adId, { reviewer: REVIEWER, reason: String(form.get("reason") ?? "") || undefined });
  refresh();
}

const SEVERITIES = ["must_fix", "should_fix", "note"] as const;

export async function addIssue(adId: number, prev: AddIssueState, form: FormData): Promise<AddIssueState> {
  const n = (prev.n ?? 0) + 1;
  const severity = SEVERITIES.find((x) => x === form.get("severity")) ?? "should_fix";
  const replacement = String(form.get("replacement") ?? "").trim();
  try {
    await repo.addReviewerIssue(adId, {
      reviewer: REVIEWER, severity,
      title: String(form.get("title") ?? "").slice(0, 80),
      quote: String(form.get("quote") ?? ""),
      explanation: String(form.get("explanation") ?? "").slice(0, 600),
      replacement: replacement ? replacement.slice(0, 600) : undefined,
    });
  } catch (e) {
    const values = Object.fromEntries(["quote", "title", "explanation", "severity", "replacement"].map((k) => [k, String(form.get(k) ?? "")]));
    return { n, values, error: e instanceof Error ? e.message : "Couldn't add the issue." };
  }
  refresh();
  return { n };
}

/** Adds an issue on text the reviewer selected in the ad. */
export async function addIssueAt(adId: number, input: AddIssueAtInput): Promise<{ error?: string }> {
  const severity = SEVERITIES.find((s) => s === input.severity);
  if (!severity) return { error: "Pick a severity." };
  try {
    await repo.addReviewerIssue(adId, {
      reviewer: REVIEWER, severity,
      title: String(input.title ?? "").slice(0, 80),
      quote: String(input.quote ?? ""),
      at: { field: String(input.field), start: Number(input.start), end: Number(input.end) },
      explanation: String(input.explanation ?? "").slice(0, 600),
      replacement: input.replacement === undefined ? undefined : String(input.replacement).slice(0, 600),
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't add the issue." };
  }
  refresh();
  return {};
}

export async function dismissIssue(issueId: number, form: FormData) {
  await repo.dismissIssue(issueId, { reviewer: REVIEWER, reason: String(form.get("reason") ?? "") });
  refresh();
}

export async function restoreIssue(issueId: number) {
  await repo.restoreIssue(issueId, { reviewer: REVIEWER });
  refresh();
}

export async function retryCheck(adId: number) {
  const r = await repo.getReview(adId);
  defer(() => repo.runChecksForVersion(r.version.id));
  refresh();
}

export async function submitAd(slug: string, form: FormData) {
  const who = SUBMITTERS.find((s) => s.slug === slug);
  if (!who) throw new Error("Unknown submitter");
  const channel = String(form.get("channel")) as Channel;
  const product = String(form.get("product")) as Product;
  if (!(channel in CHANNEL_FIELDS)) throw new Error("Pick a format");
  const fields = readFields(form, channel);
  if (!fields.some((f) => f.text)) throw new Error("The ad is empty");
  const source = Number(form.get("sourceAdId")) || null;
  const id = await repo.createAd({
    title: String(form.get("title") ?? "").trim().slice(0, 120) || "Untitled ad",
    product, channel, submitterName: who.name, submitterOrg: who.org, submitterKind: who.kind,
    sourceAdId: source, fields, note: String(form.get("note") ?? "") || undefined,
  }, { defer });
  redirect(`/my/${slug}/ads/${id}`);
}

export async function resubmit(slug: string, adId: number, form: FormData) {
  const who = SUBMITTERS.find((s) => s.slug === slug);
  if (!who) throw new Error("Unknown submitter");
  const r = await repo.getReview(adId);
  const fields = readFields(form, r.ad.channel);
  await repo.submitVersion(adId, { fields, by: who.name, note: String(form.get("note") ?? "") || undefined }, { defer });
  redirect(`/my/${slug}/ads/${adId}`);
}

export async function resetDemo() {
  await repo.resetDemo();
  redirect("/?reset=1");
}
