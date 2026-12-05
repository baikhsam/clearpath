import type { FieldPos } from "@/lib/domain/annotate";

/**
 * Maps a DOM selection boundary to a position in a field's current text, using the data-field,
 * data-start and data-end attributes Redline puts on each piece of text.
 * Pins and text that isn't in the current version (deletions, unsaved suggestions) count as zero width.
 */
export function boundaryPos(root: HTMLElement, node: Node, offset: number, side: "start" | "end"): FieldPos | null {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const seg = el?.closest<HTMLElement>("[data-start]");
  if (seg && root.contains(seg)) {
    const field = seg.dataset.field!;
    const start = Number(seg.dataset.start), end = Number(seg.dataset.end);
    if (seg.hasAttribute("data-gone")) return { field, pos: start };
    if (el!.closest("[data-skip]")) return { field, pos: end };
    const r = document.createRange();
    r.setStart(seg, 0);
    r.setEnd(node, offset);
    return { field, pos: Math.min(start + r.toString().length, end) };
  }
  // The boundary is between elements (a triple-click, or a drag past the text):
  // use the nearest piece of text on the inside of the selection.
  const segs = [...root.querySelectorAll<HTMLElement>("[data-start]:not([data-gone])")];
  const where = (s: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(s); return r.comparePoint(node, offset); };
  const pick = side === "start" ? segs.find((s) => where(s) <= 0) : segs.findLast((s) => where(s) >= 0);
  if (!pick) return null;
  return { field: pick.dataset.field!, pos: Number(side === "start" ? pick.dataset.start : pick.dataset.end) };
}

/** The box around the reviewer's draft (or anything matching the selector), relative to the root. */
export function boxOf(root: HTMLElement, selector: string): { top: number; bottom: number; left: number; right: number } | null {
  const els = [...root.querySelectorAll(selector)];
  if (!els.length) return null;
  const base = root.getBoundingClientRect();
  const rects = els.flatMap((e) => [...e.getClientRects()]);
  if (!rects.length) return null;
  return {
    top: Math.min(...rects.map((r) => r.top)) - base.top,
    bottom: Math.max(...rects.map((r) => r.bottom)) - base.top,
    left: Math.min(...rects.map((r) => r.left)) - base.left,
    right: Math.max(...rects.map((r) => r.right)) - base.left,
  };
}
