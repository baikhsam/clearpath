import { Badge } from "@/components/ui/badge";
import { BADGE } from "@/components/badges";
import type { QueueItem } from "@/lib/server/repo";

export function MyStatus({ q }: { q: Pick<QueueItem, "status" | "sentBackIssues" | "approval"> }) {
  if (q.status === "sent_back") return <Badge className={BADGE.turn}>Sent back to you</Badge>;
  if (q.status === "approved") return <Badge className={BADGE.fixed}>Approved · ready to run</Badge>;
  return <Badge className={BADGE.neutral}>With compliance</Badge>;
}
