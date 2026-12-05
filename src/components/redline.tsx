import type { ReactNode } from "react";
import type { RenderSegment } from "@/lib/domain/markers";

const PIN_LABEL = { problem: "has a problem", fixed: "fixes an earlier issue", change: "change" } as const;

export function Pin({ n, tone, href }: { n: number; tone: "problem" | "fixed" | "change"; href?: string }) {
  const cls = tone === "change" ? "pin" : `pin pin-${tone}`;
  return href
    ? <a className={cls} href={href} aria-label={`Item ${n}, ${PIN_LABEL[tone]}`} data-skip="">{n}</a>
    : <span className={cls} aria-hidden="true">{n}</span>;
}

type Segment = Omit<RenderSegment, "start"> & { start?: number };

/**
 * Word-style marks: added (underline), removed (strikethrough), has a problem (wavy underline).
 * With a field name, each piece carries its position in the field's current text, so a selection
 * in the ad can be mapped back to exact text, and its item numbers, so the ad and the list can link.
 */
export function Redline({ segments, field }: { segments: Segment[]; field?: string }) {
  return (
    <>
      {segments.map((s, i) => {
        let node: ReactNode = s.problem ? <mark className="prob">{s.text}</mark> : s.text;
        if (s.kind === "insert") node = <ins>{node}</ins>;
        if (s.kind === "delete") node = <del>{node}</del>;
        if (s.suggest) node = <span className={`sg sg-${s.suggest}`}>{node}</span>;
        const data = field === undefined || s.start === undefined ? {} : {
          "data-field": field,
          "data-start": s.start,
          "data-end": s.kind === "delete" ? s.start : s.start + s.text.length,
          // Text that isn't in the current version: the submitter's deletions and the reviewer's unsaved new words.
          ...(s.kind === "delete" || s.suggest === "added" ? { "data-gone": "" } : {}),
          ...(s.refs ? { "data-refs": s.refs.join(" ") } : {}),
        };
        return (
          <span key={i} {...data}>
            {s.suggest === "added" && <span className="sr-only">Suggested: </span>}
            {node}
            {s.pin && <Pin n={s.pin.n} tone={s.pin.tone} href={`#item-${s.pin.n}`} />}
          </span>
        );
      })}
    </>
  );
}

export function RedlineKey({ added, removed, problem }: { added: boolean; removed: boolean; problem: boolean }) {
  if (!added && !removed && !problem) return null;
  return (
    <div className="key" aria-label="Key">
      {added && <span><ins>Added</ins></span>}
      {removed && <span><del>Removed</del></span>}
      {problem && <span><mark className="prob">Has a problem</mark></span>}
    </div>
  );
}
