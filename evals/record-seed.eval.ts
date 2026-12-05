import { it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { writeFileSync } from "node:fs";
import { contentHash } from "@/lib/domain/hash";
import { runAiCheck, type ParseClient } from "@/lib/server/ai-check";
import { claude } from "@/lib/server/claude";
import { SEED } from "@/lib/server/seed-data";

/** Runs the real AI check once on every seeded version and saves the results. */
it("records AI results for the demo seed", async () => {
  const meta = new Map<string, { product: never; channel: never; kind: "marketing" | "affiliate" }>();
  const out: Record<string, unknown> = {};
  for (const s of SEED) {
    if (s.kind === "create") meta.set(s.key, { product: s.product as never, channel: s.channel as never, kind: s.submitterKind });
    if (s.kind !== "create" && s.kind !== "resubmit") continue;
    const m = meta.get(s.key)!;
    const ad = { product: m.product, channel: m.channel, fields: s.fields };
    const hash = contentHash(ad);
    if (out[hash]) continue;
    const r = await runAiCheck(ad, claude() as unknown as ParseClient, { submitterKind: m.kind });
    if (r.status !== "done") throw new Error(`AI check failed for ${s.key}: ${r.error}`);
    out[hash] = { key: s.key, model: r.model, findings: r.findings };
  }
  writeFileSync("src/lib/server/seed-ai.json", JSON.stringify(out, null, 2) + "\n");
}, 300_000);
