import { createHash } from "node:crypto";
import type { AdContent } from "./types";

/** Fingerprint of exactly what was approved: product, channel and every field's text. */
export function contentHash(c: AdContent): string {
  const canonical = JSON.stringify([c.product, c.channel, c.fields.map((f) => [f.name, f.text])]);
  return createHash("sha256").update(canonical).digest("hex");
}
