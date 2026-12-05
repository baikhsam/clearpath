import { checkRemovedDisclosures, runRuleChecks } from "./rule-checks";
import type { AdField, Finding, Product } from "./types";

/**
 * Applies the exact replacements from a set of issues. Pure and deterministic, so the
 * result can be hashed: "approve once fixed" approves exactly this text in advance.
 */
export function applyFixes(fields: AdField[], issues: Finding[]): AdField[] {
  const out = fields.map((f) => ({ ...f }));
  for (const i of issues) {
    if (i.replacement === undefined || !i.quote || !i.field) continue;
    const field = out.find((f) => f.name === i.field);
    if (!field) continue;
    if (i.quoteInPrevious) {
      if (!field.text.includes(i.replacement)) field.text = field.text.trim() ? `${field.text.trim()} ${i.replacement}` : i.replacement;
      continue;
    }
    const at = field.text.indexOf(i.quote);
    if (at === -1) continue;
    field.text = (field.text.slice(0, at) + i.replacement + field.text.slice(at + i.quote.length)).replace(/ {2,}/g, " ").replace(/ +([.,!?;:])/g, "$1").trim();
  }
  return out;
}

export const hasExactFix = (i: Finding) => i.replacement !== undefined && Boolean(i.quote && i.field);

export interface OnceFixedPreview {
  /** Exactly the text the reviewer approves in advance. */
  fields: AdField[];
  /** Rule-check problems the fixed text would still have. Any problem means it can't be approved in advance. */
  problems: Finding[];
}

/**
 * What "approve once fixed" would approve: every open issue's exact fix applied, then the
 * code rules run on the result. Null when some open issue has no exact fix.
 */
export function previewOnceFixed(ad: { product: Product; fields: AdField[] }, open: Finding[]): OnceFixedPreview | null {
  if (!open.length || !open.every(hasExactFix)) return null;
  const fields = applyFixes(ad.fields, open);
  return { fields, problems: [...runRuleChecks({ product: ad.product, fields }), ...checkRemovedDisclosures(ad.fields, fields)] };
}
