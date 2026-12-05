import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MyStatus } from "@/components/my-status";
import { MyAdsSkeleton } from "@/components/skeletons";
import { getQueue } from "@/lib/server/repo";
import { SUBMITTERS } from "@/lib/server/seed-data";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain/types";
import { ago } from "@/lib/format";
import { toFixText } from "@/lib/domain/wording";

export const metadata = { title: "My ads" };

export default function MyAdsPage({ params }: PageProps<"/my/[who]">) {
  return (
    <main className="page">
      <Suspense fallback={<MyAdsSkeleton />}>
        <MyAds params={params} />
      </Suspense>
    </main>
  );
}

async function MyAds({ params }: { params: PageProps<"/my/[who]">["params"] }) {
  await connection();
  const { who } = await params;
  const me = SUBMITTERS.find((s) => s.slug === who);
  if (!me) notFound();
  const order = { sent_back: 0, in_review: 1, approved: 2 } as const;
  const mine = (await getQueue())
    .filter((q) => q.submitterName === me.name)
    .sort((a, b) => order[a.status] - order[b.status] || Date.parse(b.since) - Date.parse(a.since));

  return (
    <>
      <div className="qhead">
        <div>
          <h1>My ads</h1>
          <div className="meta">
            {me.name} · {me.org}
            {me.kind === "affiliate" && <span className="dot">Affiliate partner. This page is your private link; no account needed.</span>}
          </div>
        </div>
        <Button asChild className="h-9 px-4"><Link href={`/my/${me.slug}/new`}><Plus aria-hidden="true" />Submit an ad</Link></Button>
      </div>
      {mine.length === 0 ? (
        <p className="empty">You haven&apos;t submitted anything yet.</p>
      ) : (
        <div className="panel qtable" style={{ marginTop: 24 }}>
          {mine.map((q) => (
            <Link className="tr" key={q.id} href={`/my/${me.slug}/ads/${q.id}`} style={{ gridTemplateColumns: "minmax(0,2fr) minmax(0,1.6fr) 120px" }}>
              <div className="c1">
                <div className="t">{q.title}</div>
                <div className="s">{PRODUCT_LABEL[q.product]} · {CHANNEL_LABEL[q.channel]} · version {q.versionNumber}</div>
              </div>
              <div className="c4 att" style={{ fontSize: 14 }}>
                <MyStatus q={q} />
                {q.status === "sent_back" && <span className="muted font-normal">{toFixText(q.sentBackIssues, q.sentBackNotes, "thing")}</span>}
              </div>
              <div className="c5 wait">{ago(q.since)}</div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
