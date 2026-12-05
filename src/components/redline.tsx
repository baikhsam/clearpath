import type { ReactNode } from "react";
import type { RenderSegment } from "@/lib/domain/markers";

const PIN_LABEL = { problem: "has a problem", fixed: "fixes an earlier issue", change: "change" } as const;

export function Pin({ n, tone, href }: { n: number; tone: "problem" | "fixed" | "change"; href?: string }) {
  const cls = tone === "change" ? "pin" : `pin pin-${tone}`;
  return href
    ? <a className={cls} href={href} aria-label={`Item ${n}, ${PIN_LABEL[tone]}`}>{n}</a>
    : <span className={cls} aria-hidden="true">{n}</span>;
}

/** Word-style marks: added (underline), removed (strikethrough), has a problem (wavy underline). */
export function Redline({ segments }: { segments: RenderSegment[] }) {
  return (
    <>
      {segments.map((s, i) => {
        let node: ReactNode = s.problem ? <mark className="prob">{s.text}</mark> : s.text;
        if (s.kind === "insert") node = <ins>{node}</ins>;
        if (s.kind === "delete") node = <del>{node}</del>;
        return (
          <span key={i}>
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
