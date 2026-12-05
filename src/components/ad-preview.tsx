import type { ReactNode } from "react";
import { CHANNEL_LABEL, type Channel } from "@/lib/domain/types";

export interface PreviewField { name: string; label: string; node: ReactNode; empty: boolean }

const FORMAT_NOTE: Record<Channel, string> = {
  display_banner: "Display banner · links to the application page",
  email: "Email",
  search_ad: "Search ad",
  social_post: "Social post",
  affiliate_article: "Affiliate article · on the partner's site",
};

/** Shows the ad the way customers would see it, in its format. */
export function AdPreview({ channel, fields }: { channel: Channel; fields: PreviewField[] }) {
  const get = (...names: string[]) => fields.find((f) => names.includes(f.name));
  const used = new Set<string>();
  const take = (...names: string[]) => { const f = get(...names); if (f) used.add(f.name); return f; };
  const rest = () => fields.filter((f) => !used.has(f.name) && !f.empty);
  const extra = (cls: string) => rest().map((f) => (
    <div key={f.name}><div className="ad-fieldlabel">{f.label}</div><div className={cls}>{f.node}</div></div>
  ));

  let body: ReactNode;
  if (channel === "email") {
    const subject = take("subject"), main = take("body"), fine = take("fine_print");
    body = (
      <div className="ad-mail">
        <div className="hd"><div><span className="muted">From</span> ClearPath</div><div><span className="muted">Subject</span> <b>{subject?.node}</b></div></div>
        <div className="bd">{main?.node}{fine && (!fine.empty || fine.node) && <div className="ad-fine" style={{ fontSize: 13 }}>{fine.node}</div>}{extra("")}</div>
      </div>
    );
  } else if (channel === "search_ad") {
    const h = take("headline"), d = take("description");
    body = (
      <div className="ad-search">
        <div className="src">Sponsored · clearpath.com</div>
        <div className="ttl">{h?.node}</div>
        <div className="desc">{d?.node}</div>
        {extra("desc")}
      </div>
    );
  } else if (channel === "affiliate_article") {
    const t = take("title"), disc = take("disclosure"), main = take("body");
    body = (
      <div className="ad-article">
        <div className="ttl">{t?.node}</div>
        {disc && (!disc.empty || disc.node) && <div className="ad-fine muted" style={{ fontSize: 13 }}>{disc.node}</div>}
        <div className="bd">{main?.node}</div>
        {extra("bd")}
      </div>
    );
  } else {
    const h = take("headline", "body"), fine = take("fine_print");
    body = (
      <div className="ad">
        <div className={channel === "social_post" ? "ad-p" : "ad-h"}>{h?.node}</div>
        {extra("ad-p")}
        {fine && <div className="ad-fine">{fine.node}</div>}
        <span className="ad-cta">Check my rate</span>
      </div>
    );
  }
  return (
    <div>
      <div className="adfmt">{FORMAT_NOTE[channel] ?? CHANNEL_LABEL[channel]}</div>
      {body}
    </div>
  );
}
