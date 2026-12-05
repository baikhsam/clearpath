import "server-only";
import { RULES } from "@/lib/domain/rules";
import { checkRemovedDisclosures, runRuleChecks } from "@/lib/domain/rule-checks";
import type { AdContent, AdField, Finding } from "@/lib/domain/types";
import { runAiCheck, type AiCheckResult, type ParseClient } from "./ai-check";
import { CHECK_MODEL, claude } from "./claude";
import { db } from "./db";

export type AiChecker = (ad: AdContent, ctx: { submitterKind: "marketing" | "affiliate" }) => Promise<AiCheckResult>;

/** Caps live AI checks per hour so a shared demo link can't run up the API bill. */
export function withHourlyLimit(ai: AiChecker, limit: number, countLastHour: () => Promise<number>): AiChecker {
  return async (ad, ctx) => {
    if ((await countLastHour()) >= limit) {
      return { status: "failed", findings: [], dropped: 0, model: CHECK_MODEL, error: `The demo's hourly limit of ${limit} AI checks was reached. Rule checks still ran.` };
    }
    return ai(ad, ctx);
  };
}

const AI_CHECKS_PER_HOUR = 40;

async function countAiChecksLastHour(): Promise<number> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await db().from("checks").select("id", { count: "exact", head: true }).eq("model", CHECK_MODEL).gte("started_at", since);
  if (error) throw new Error(`count checks: ${error.message}`);
  return count ?? 0;
}

export const liveAi: AiChecker = withHourlyLimit(
  (ad, ctx) => runAiCheck(ad, claude() as unknown as ParseClient, ctx),
  AI_CHECKS_PER_HOUR,
  countAiChecksLastHour,
);

export interface CheckOutcome {
  status: "done" | "failed";
  findings: Finding[];
  model: string;
  rulesChecked: number;
  error?: string;
}

/** Code rules always run. The AI adds judgment calls; if it fails, the rule findings still stand. */
export async function runChecks(
  ad: AdContent,
  previous: AdField[] | null,
  ai: AiChecker,
  ctx: { submitterKind: "marketing" | "affiliate" },
): Promise<CheckOutcome> {
  const findings = [...runRuleChecks(ad), ...(previous ? checkRemovedDisclosures(previous, ad.fields) : [])];
  const aiResult = await ai(ad, ctx);
  return {
    status: aiResult.status,
    findings: [...findings, ...aiResult.findings],
    model: aiResult.model,
    rulesChecked: RULES.length,
    error: aiResult.error,
  };
}
