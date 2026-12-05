"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdPreview } from "@/components/ad-preview";
import { StickyIfFits } from "@/components/sticky-if-fits";
import { CHANNEL_FIELDS, CHANNEL_LABEL, PRODUCT_LABEL, type AdField, type Channel, type Product } from "@/lib/domain/types";

interface Source { id: number; title: string; product: Product; channel: Channel; fields: AdField[] }

/** New-ad form. Affiliates can start from one of ClearPath's approved ads. */
export function AdForm({ action, sources, affiliate }: { action: (form: FormData) => Promise<void>; sources: Source[]; affiliate: boolean }) {
  const [sourceId, setSourceId] = useState<number | null>(null);
  const [product, setProduct] = useState<Product>("personal_loan");
  const [channel, setChannel] = useState<Channel>("display_banner");
  const [title, setTitle] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const pick = (id: number | null) => {
    const prev = sources.find((x) => x.id === sourceId);
    setSourceId(id);
    const s = sources.find((x) => x.id === id);
    if (!s) {
      // Back to writing their own: clear the approved ad's text, unless they've already edited it.
      const untouched = prev && title === prev.title && prev.fields.every((f) => (values[f.name] ?? "") === f.text);
      if (untouched) { setTitle(""); setValues({}); }
      return;
    }
    setProduct(s.product);
    setChannel(s.channel);
    setTitle(`${s.title}`);
    setValues(Object.fromEntries(s.fields.map((f) => [f.name, f.text])));
  };
  const source = sources.find((x) => x.id === sourceId);

  return (
    <div className="compose">
    <form action={async (fd) => { setPending(true); try { await action(fd); } finally { setPending(false); } }} className="panel">
      <div className="panel-b">
        {affiliate && sources.length > 0 && (
          <div className="field">
            <label htmlFor="source">Start from an approved ClearPath ad <span className="subtle">(recommended)</span></label>
            <select id="source" className="native" value={sourceId ?? ""} onChange={(e) => pick(Number(e.target.value) || null)}>
              <option value="">Write my own</option>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
              {source ? "Unchanged copies are approved right away. If you edit it, compliance only reviews what you changed." : "Ads you write yourself get a full review."}
            </p>
            {sourceId && <input type="hidden" name="sourceAdId" value={sourceId} />}
          </div>
        )}
        <div className="field">
          <label htmlFor="title">Name for this ad</label>
          <Input id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Spring personal loan banner" className="h-9 border-[var(--input)] bg-card" required />
        </div>
        <div className="formgrid field">
          <div>
            <label className="flabel" htmlFor="product">Product</label>
            <select id="product" name="product" className="native" value={product} onChange={(e) => setProduct(e.target.value as Product)} disabled={!!source}>
              {Object.entries(PRODUCT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {source && <input type="hidden" name="product" value={product} />}
          </div>
          <div>
            <label className="flabel" htmlFor="channel">Format</label>
            <select id="channel" name="channel" className="native" value={channel} onChange={(e) => setChannel(e.target.value as Channel)} disabled={!!source}>
              {Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {source && <input type="hidden" name="channel" value={channel} />}
          </div>
        </div>
        {CHANNEL_FIELDS[channel].map((f) => (
          <div className="field" key={f.name}>
            <label htmlFor={`f-${f.name}`}>{f.label}</label>
            <Textarea id={`f-${f.name}`} name={`field:${f.name}`} rows={f.rows} maxLength={4000} value={values[f.name] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} className="border-[var(--input)] bg-card text-base" />
          </div>
        ))}
        <div className="field">
          <label htmlFor="note">Note to compliance <span className="subtle">(optional)</span></label>
          <Textarea id="note" name="note" rows={2} className="border-[var(--input)] bg-card" />
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Button size="lg" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit for review"}</Button>
          <span className="muted" style={{ fontSize: 13 }}>Automatic checks run as soon as you submit.</span>
        </div>
      </div>
    </form>
    <StickyIfFits className="compose-preview">
    <aside className="panel" aria-label="Preview">
      <div className="panel-h"><span className="compare">Preview · <b>as customers will see it</b></span></div>
      <div className="panel-b">
        <AdPreview channel={channel} fields={CHANNEL_FIELDS[channel].map((f) => {
          const text = values[f.name]?.trim() ?? "";
          return { name: f.name, label: f.label, empty: false, node: text || <span className="ad-ph">{f.label}</span> };
        })} />
      </div>
    </aside>
    </StickyIfFits>
    </div>
  );
}
