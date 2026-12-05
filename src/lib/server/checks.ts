import "server-only";
import { RULES } from "@/lib/domain/rules";
import { checkRemovedDisclosures, runRuleChecks } from "@/lib/domain/rule-checks";
import type { AdContent, AdField, Finding } from "@/lib/domain/types";
import { runAiCheck, type AiCheckResult, type ParseClient } from "./ai-check";
import { claude } from "./claude";

export type AiChecker = (ad: AdContent, ctx: { submitterKind: "marketing" | "affiliate" }) => Promise<AiCheckResult>;

export const liveAi: AiChecker = (ad, ctx) => runAiCheck(ad, claude() as unknown as ParseClient, ctx);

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
