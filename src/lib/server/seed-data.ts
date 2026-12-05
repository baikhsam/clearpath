import type { AdField, Channel, Product } from "@/lib/domain/types";

/**
 * The demo story, as steps run in order. `hoursAgo` sets when each step happened.
 * AI results for every version are recorded once (pnpm seed:record) so a reset never calls Claude.
 */
export const REVIEWER = "Alex Kim";

type Fields = AdField[];
const banner = (headline: string, finePrint: string): Fields => [
  { name: "headline", label: "Headline", text: headline },
  { name: "fine_print", label: "Fine print", text: finePrint },
];

const DEBT_BANNER = banner(
  "One fixed monthly payment for your credit card debt. Personal loans from $2,000 to $50,000. APR 7.99%–35.99%, terms 24–72 months.",
  "*Subject to credit approval. Origination fee of 0%–8% may apply.",
);

export type SeedStep =
  | { kind: "create"; key: string; hoursAgo: number; title: string; product: Product; channel: Channel;
      submitterName: string; submitterOrg: string; submitterKind: "marketing" | "affiliate"; sourceKey?: string; fields: Fields; note?: string }
  | { kind: "sendBack"; key: string; hoursAgo: number; note?: string; approveOnceFixed?: boolean }
  | { kind: "resubmit"; key: string; hoursAgo: number; fields: Fields; by: string; note?: string }
  | { kind: "approve"; key: string; hoursAgo: number };

export const SEED: SeedStep[] = [
  // Approved last week; the source for both affiliate copies.
  { kind: "create", key: "debt", hoursAgo: 150, title: "Debt consolidation banner", product: "personal_loan", channel: "display_banner",
    submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields: DEBT_BANNER },
  { kind: "approve", key: "debt", hoursAgo: 140 },

  // The main story: sent back once, then resubmitted with one fix and two new problems.
  { kind: "create", key: "spring", hoursAgo: 52, title: "Spring personal loan banner", product: "personal_loan", channel: "display_banner",
    submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing", submitterKind: "marketing",
    fields: banner("Borrow $10,000 for just $203/month. Apply today!", "*Subject to credit approval.") },
  { kind: "sendBack", key: "spring", hoursAgo: 46, note: "Please add the loan length and APR next to the payment." },
  { kind: "resubmit", key: "spring", hoursAgo: 3, by: "Dana Lee", note: "Added the term and APR.",
    fields: banner("Borrow $10,000 for just $203/month for 60 months at 7.99% APR. Guaranteed approval — Apply today!", "") },

  // Mortgage ad waiting on the submitter (the submitter's view).
  { kind: "create", key: "mortgage", hoursAgo: 30, title: "Mortgage prequalification search ad", product: "mortgage", channel: "search_ad",
    submitterName: "Priya Shah", submitterOrg: "ClearPath Marketing", submitterKind: "marketing",
    fields: [
      { name: "headline", label: "Headline", text: "Get Prequalified in Minutes | ClearPath Mortgage" },
      { name: "description", label: "Description", text: "Your rate is locked and your loan is approved. See how much home you can afford today." },
    ] },
  { kind: "sendBack", key: "mortgage", hoursAgo: 26, approveOnceFixed: true, note: "One fix and this is good to go. I've approved it once the suggestion is applied." },

  // Affiliate copies of the approved banner: one exact, one with a changed APR.
  { kind: "create", key: "ff", hoursAgo: 20, title: "Debt consolidation banner (FinanceFriend)", product: "personal_loan", channel: "display_banner",
    submitterName: "Sam Ortiz", submitterOrg: "FinanceFriend", submitterKind: "affiliate", sourceKey: "debt", fields: DEBT_BANNER },
  { kind: "create", key: "article", hoursAgo: 6, title: "Best personal loans of 2026", product: "personal_loan", channel: "affiliate_article",
    submitterName: "Jordan Park", submitterOrg: "LoanBlog", submitterKind: "affiliate",
    fields: [
      { name: "title", label: "Title", text: "Best personal loans of 2026" },
      { name: "body", label: "Article", text: "Our top pick this year is ClearPath. You can check your rate in two minutes without affecting your credit score, borrow $2,000 to $50,000, and get funds as soon as the next business day. APRs range from 7.99% to 35.99%." },
    ] },
  { kind: "create", key: "ratehub", hoursAgo: 1.5, title: "Debt consolidation banner (RateHub)", product: "personal_loan", channel: "display_banner",
    submitterName: "Chris Wu", submitterOrg: "RateHub", submitterKind: "affiliate", sourceKey: "debt",
    fields: banner(DEBT_BANNER[0].text.replace("APR 7.99%", "APR 6.99%"), DEBT_BANNER[1].text) },

  // A clean first version.
  { kind: "create", key: "card", hoursAgo: 0.5, title: "Rewards card launch email", product: "credit_card", channel: "email",
    submitterName: "Marcus Webb", submitterOrg: "ClearPath Marketing", submitterKind: "marketing",
    fields: [
      { name: "subject", label: "Subject", text: "Cash back on the things you already buy" },
      { name: "body", label: "Body", text: "Earn 3% cash back on up to $1,500 in purchases each quarter, then 1%. No annual fee. Purchase APR: 21.24%–29.99% variable, based on your credit." },
    ] },
];

/** People you can view the demo as. Affiliates have no account: their page is a private link. */
export const SUBMITTERS = [
  { slug: "dana", name: "Dana Lee", org: "ClearPath Marketing", kind: "marketing" as const },
  { slug: "priya", name: "Priya Shah", org: "ClearPath Marketing", kind: "marketing" as const },
  { slug: "loanblog", name: "Jordan Park", org: "LoanBlog", kind: "affiliate" as const },
  { slug: "ratehub", name: "Chris Wu", org: "RateHub", kind: "affiliate" as const },
];
export type Submitter = (typeof SUBMITTERS)[number];
