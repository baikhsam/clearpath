import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdForm } from "@/components/ad-form";
import { FormSkeleton } from "@/components/skeletons";
import { submitAd } from "@/app/actions";
import { getApprovedSources } from "@/lib/server/repo";
import { SUBMITTERS } from "@/lib/server/seed-data";

export const metadata = { title: "Submit an ad" };

export default function NewAdPage({ params }: PageProps<"/my/[who]/new">) {
  return (
    <main className="page">
      <Suspense fallback={<FormSkeleton />}>
        <NewAd params={params} />
      </Suspense>
    </main>
  );
}

async function NewAd({ params }: { params: PageProps<"/my/[who]/new">["params"] }) {
  await connection();
  const { who } = await params;
  const me = SUBMITTERS.find((s) => s.slug === who);
  if (!me) notFound();
  const sources = me.kind === "affiliate" ? await getApprovedSources() : [];
  return (
    <>
      <Link className="crumb" href={`/my/${me.slug}`}>← My ads</Link>
      <div className="head"><div><h1>Submit an ad</h1><div className="meta">Compliance reviews it before it can run.</div></div></div>
      <AdForm action={submitAd.bind(null, me.slug)} sources={sources} affiliate={me.kind === "affiliate"} />
    </>
  );
}
