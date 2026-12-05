export type Product = "personal_loan" | "credit_card" | "mortgage";
export type Channel = "display_banner" | "email" | "search_ad" | "social_post" | "affiliate_article";
export type Severity = "must_fix" | "should_fix" | "note";
export type IssueSource = "rule" | "ai" | "reviewer";

/** Notes are advice, so counts of problems to fix leave them out. They're still shown and sent. */
export const isProblem = (f: { severity: Severity }) => f.severity !== "note";

/** One named part of an ad, e.g. a headline or fine print. Order matters. */
export interface AdField {
  name: string;
  label: string;
  text: string;
}

export interface AdContent {
  product: Product;
  channel: Channel;
  fields: AdField[];
}

/** A problem found in a version, by code (rule), Claude (ai) or a person (reviewer). */
export interface Finding {
  ruleId: string;
  source: IssueSource;
  severity: Severity;
  title: string;
  explanation: string;
  field?: string;
  /** Exact text from the ad. For removed text, it comes from the previous version. */
  quote?: string;
  quoteInPrevious?: boolean;
  suggestion?: string;
  /** Exact text to put in place of the quote ("" removes it). Only when there is one right rewrite. */
  replacement?: string;
  citation?: string;
  dismissed?: boolean;
}

export const PRODUCT_LABEL: Record<Product, string> = {
  personal_loan: "Personal loan",
  credit_card: "Credit card",
  mortgage: "Mortgage",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  display_banner: "Display banner",
  email: "Email",
  search_ad: "Search ad",
  social_post: "Social post",
  affiliate_article: "Affiliate article",
};

/** The fields each format has, in reading order. */
export const CHANNEL_FIELDS: Record<Channel, { name: string; label: string; rows: number }[]> = {
  display_banner: [{ name: "headline", label: "Headline", rows: 3 }, { name: "fine_print", label: "Fine print", rows: 2 }],
  email: [{ name: "subject", label: "Subject", rows: 1 }, { name: "body", label: "Body", rows: 6 }, { name: "fine_print", label: "Fine print", rows: 2 }],
  search_ad: [{ name: "headline", label: "Headline", rows: 1 }, { name: "description", label: "Description", rows: 3 }],
  social_post: [{ name: "body", label: "Post", rows: 4 }, { name: "fine_print", label: "Fine print", rows: 2 }],
  affiliate_article: [{ name: "title", label: "Title", rows: 1 }, { name: "disclosure", label: "Disclosure", rows: 2 }, { name: "body", label: "Article", rows: 8 }],
};
