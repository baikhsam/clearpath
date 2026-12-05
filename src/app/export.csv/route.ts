import { connection } from "next/server";
import { toCsv } from "@/lib/domain/csv";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain/types";
import { getQueue } from "@/lib/server/repo";

const STATUS = { in_review: "In review", sent_back: "Sent back", approved: "Approved" } as const;
const HOW = { person: "By a reviewer", exact_reuse: "Exact copy of an approved ad", approved_once_fixed: "Approved once fixed" } as const;

/** The queue as a spreadsheet, for people who still want one. */
export async function GET() {
  await connection();
  const rows = (await getQueue()).map((q) => [
    q.id, q.title, PRODUCT_LABEL[q.product], CHANNEL_LABEL[q.channel], q.submitterName, q.submitterOrg, STATUS[q.status],
    q.versionNumber, q.since, q.problems, q.approval?.approvedBy ?? "", q.approval ? HOW[q.approval.kind] : "",
  ]);
  const csv = toCsv([["ID", "Ad", "Product", "Format", "Submitted by", "Organization", "Status", "Version", "Since", "Open issues", "Approved by", "How approved"], ...rows]);
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="clearpath-review-queue.csv"` },
  });
}
