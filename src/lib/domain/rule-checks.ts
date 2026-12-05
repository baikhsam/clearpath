import { RULE_BY_ID } from "./rules";
import { PRODUCT_TERMS } from "./terms";
import type { AdField, Finding, Product } from "./types";

const PAYMENT = /\$\s?\d[\d,]*(?:\.\d{2})?\s*(?:\/\s*mo(?:nth)?\b|per month\b|a month\b|monthly\b)|monthly payments? (?:of|as low as) \$\s?\d[\d,]*(?:\.\d{2})?/i;
const TERM = /\b(\d{1,3})[\s-]?(?:months?|mos?\b|monthly payments|payments)\b|\b(\d{1,2})[\s-]?years?\b/i;
const DOWN = /\b\d{1,2}%\s+down\b|\bdown payment (?:of|as low as)\b/i;
const FINANCE_CHARGE = /\bfinance charges?\b/i;
const OPEN_END_TRIGGER = /\bno annual (?:membership )?fees?\b|\$0 annual fee|\bannual fee of\b|\bintro(?:ductory)? (?:APR|rate)\b|\b0% intro\b|\bno interest\b|\bbalance transfer fee\b/i;
const PERCENT = /(\d{1,2}(?:\.\d{1,2})?)\s?%/g;
const NOT_A_RATE_AFTER = /^\s*(?:cash ?back|back|down|off|of\b|more|less|rewards?)/i;
const DISCLOSURE = /subject to (?:credit )?approval|terms (?:and conditions )?apply|not all applicants|offer ends|NMLS|equal housing|rates? (?:and terms )?(?:are )?subject to change|see (?:full |all )?terms|variable/i;

function finding(ruleId: string, f: Partial<Finding> & { explanation: string }): Finding {
  const rule = RULE_BY_ID.get(ruleId)!;
  return { ruleId, source: "rule", severity: "must_fix", title: rule.title, citation: rule.citation, ...f };
}

function locate(fields: AdField[], re: RegExp): { field: string; text: string; index: number; source: string } | null {
  for (const f of fields) {
    const m = new RegExp(re.source, re.flags.replace("g", "")).exec(f.text);
    if (m) return { field: f.name, text: m[0].trim(), index: m.index, source: f.text };
  }
  return null;
}

interface PercentHit { field: string; value: number; quote: string; isApr: boolean }

const APR_AFTER = /^\s*(APR|annual percentage rate)\b/i;
/** "7.99% to 35.99% APR": the first number of a range labeled at its end. */
const RANGE_THEN_APR = /^\s*(?:–|-|to)\s*\d{1,2}(?:\.\d{1,2})?\s?%\s*(?:APR|annual percentage rate)\b/i;
const APR_BEFORE = /(?:APRs?|annual percentage rate)\s*:?\s*(?:of|from|as low as|starting at|between)?\s*$/i;
const RANGE_CONTINUES = /(?:–|-|\bto|\band)\s*$/i;
/** Words that make a bare percentage read as an interest rate. */
const RATE_WORDS = /\b(?:rates?|interest|financing|fixed|variable)\b[^.%$]{0,25}$/i;

/**
 * Percentages that state a rate. A percentage counts as an APR only when "APR" labels it
 * directly; it counts as an unlabeled rate only when rate words introduce it. Anything
 * else (fees, cash back, down payments) is not a rate.
 */
function percents(fields: AdField[]): PercentHit[] {
  const hits: PercentHit[] = [];
  for (const f of fields) {
    let previous: PercentHit | null = null;
    for (const m of f.text.matchAll(PERCENT)) {
      const after = f.text.slice(m.index! + m[0].length);
      const before = f.text.slice(0, m.index!);
      const continuesRange = previous !== null && RANGE_CONTINUES.test(before);
      let isApr = APR_AFTER.test(after) || RANGE_THEN_APR.test(after) || APR_BEFORE.test(before);
      let isRate = isApr || RATE_WORDS.test(before);
      if (continuesRange) { isApr ||= previous!.isApr; isRate ||= previous !== null; }
      if (NOT_A_RATE_AFTER.test(after) || !isRate) { previous = null; continue; }
      const aprAfter = APR_AFTER.exec(after);
      const hit: PercentHit = { field: f.name, value: parseFloat(m[1]), quote: aprAfter ? `${m[0]} ${aprAfter[1]}` : m[0], isApr };
      hits.push(hit);
      previous = hit;
    }
  }
  return hits;
}

const money = (s: string) => parseFloat(s.replace(/[$,\s]/g, ""));

function monthlyPayment(principal: number, aprPercent: number, months: number): number {
  const r = aprPercent / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

/** Deterministic checks: things with one right answer. */
export function runRuleChecks(ad: { product: Product; fields: AdField[] }): Finding[] {
  const { product, fields } = ad;
  const all = fields.map((f) => f.text).join("\n");
  const out: Finding[] = [];
  const pcts = percents(fields);
  const aprs = pcts.filter((p) => p.isApr);
  const terms = PRODUCT_TERMS[product];

  if (product === "personal_loan" || product === "mortgage") {
    const trigger = locate(fields, PAYMENT) ?? locate(fields, DOWN) ?? locate(fields, FINANCE_CHARGE) ?? locate(fields, TERM);
    if (trigger) {
      const missing: string[] = [];
      if (aprs.length === 0) missing.push("the APR");
      if (!TERM.test(all)) missing.push("the repayment terms (how long you pay)");
      if (missing.length) {
        out.push(finding("regz_closed_end_triggers", {
          field: trigger.field,
          quote: trigger.text,
          explanation: `Stating “${trigger.text}” requires the ad to also state ${missing.join(" and ")}.`,
          suggestion: product === "personal_loan" ? "Add the loan length and APR, e.g. “for 60 months at 7.99% APR.”" : "Add the APR and the loan term.",
        }));
      }
    }
  }

  if (product === "credit_card") {
    const trigger = locate(fields, OPEN_END_TRIGGER);
    if (trigger && aprs.length === 0) {
      out.push(finding("regz_open_end_triggers", {
        field: trigger.field,
        quote: trigger.text,
        explanation: `Mentioning “${trigger.text}” requires the ad to state the purchase APR.`,
        suggestion: `Add “Purchase APR: ${terms.aprMin}%–${terms.aprMax}% variable, based on your credit.”`,
      }));
    }
  }

  for (const p of pcts.filter((p) => !p.isApr)) {
    out.push(finding("regz_rate_as_apr", {
      field: p.field,
      quote: p.quote,
      explanation: `“${p.quote}” reads as a rate but isn't labeled as an APR.`,
      suggestion: `Write it as “${p.quote} APR” if it is the annual percentage rate.`,
    }));
  }

  for (const p of aprs) {
    if (p.value < terms.aprMin || p.value > terms.aprMax) {
      out.push(finding("terms_apr_range", {
        field: p.field,
        quote: p.quote,
        explanation: `${terms.name} APRs run from ${terms.aprMin}% to ${terms.aprMax}%. ${p.value}% isn't offered.`,
        suggestion: `Use a rate ClearPath offers, e.g. “as low as ${terms.aprMin}% APR.”`,
        replacement: p.quote.replace(/\d{1,2}(?:\.\d{1,2})?/, String(terms.aprMin)),
      }));
    }
  }

  const pay = locate(fields, PAYMENT);
  const principal = /\$\s?(\d{1,3}(?:,\d{3})+|\d{4,})(?!\s*(?:\/|per month|a month|monthly))/.exec(all);
  const months = /\b(\d{1,3})[\s-]?(?:months?|monthly payments|payments)\b/i.exec(all);
  if (pay && principal && months && aprs.length === 1) {
    const stated = money(/\$\s?[\d,]+(?:\.\d{2})?/.exec(pay.text)![0]);
    const expected = monthlyPayment(money(principal[1]), aprs[0].value, parseInt(months[1], 10));
    if (Math.abs(stated - expected) > 1) {
      out.push(finding("payment_math", {
        field: pay.field,
        quote: pay.text,
        explanation: `At ${aprs[0].value}% APR over ${months[1]} months, $${money(principal[1]).toLocaleString("en-US")} costs $${expected.toFixed(2)} a month, not $${stated.toFixed(2)}.`,
        suggestion: `Use $${Math.ceil(expected)}/month, or change the amount, APR or term.`,
        replacement: pay.text.replace(/\$\s?[\d,]+(?:\.\d{2})?/, `$${Math.ceil(expected)}`),
      }));
    }
  }

  return out;
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Disclosures present in the previous version but missing now. */
export function checkRemovedDisclosures(prev: AdField[], next: AdField[]): Finding[] {
  const now = squash(next.map((f) => f.text).join(" "));
  const out: Finding[] = [];
  for (const f of prev) {
    for (const s of sentences(f.text)) {
      if (DISCLOSURE.test(s) && !now.includes(squash(s))) {
        out.push(finding("disclosure_removed", {
          field: f.name,
          quote: s,
          quoteInPrevious: true,
          explanation: `“${s}” was in the previous version and has been removed.`,
          suggestion: "Put it back.",
          replacement: s,
        }));
      }
    }
  }
  return out;
}
