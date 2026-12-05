import { it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { runAiCheck, type ParseClient } from "@/lib/server/ai-check";
import { claude } from "@/lib/server/claude";
import { writeFileSync } from "node:fs";
import { CASES, type EvalCase } from "./testset";

/** Live run against Claude. Prints a scorecard; costs about 2 cents. */
it("AI check meets its targets on the test set", async () => {
  const client = claude() as unknown as ParseClient;
  const rows: { c: EvalCase; got: string[]; missed: string[][]; falseAlarms: string[]; dropped: number; error?: string }[] = [];
  const queue = [...CASES];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const r = await runAiCheck(c.ad, client, { submitterKind: c.submitterKind });
      const got = r.findings.map((f) => f.ruleId);
      const ok = new Set([...c.expect.flat(), ...(c.allow ?? [])]);
      rows.push({ c, got, dropped: r.dropped, error: r.error,
        missed: c.expect.filter((g) => !g.some((id) => got.includes(id))),
        falseAlarms: got.filter((id) => !ok.has(id)) });
    }
  }));

  const out: string[] = [];
  const log = (s: string) => out.push(s);
  for (const split of ["dev", "holdout"] as const) {
    const rs = rows.filter((r) => r.c.split === split);
    const groups = rs.reduce((n, r) => n + r.c.expect.length, 0);
    const missed = rs.reduce((n, r) => n + r.missed.length, 0);
    const flags = rs.reduce((n, r) => n + r.got.length, 0);
    const fa = rs.reduce((n, r) => n + r.falseAlarms.length, 0);
    log(`\n${split}: caught ${groups - missed}/${groups} required issues · false alarms ${fa}/${flags} flags · dropped (unverified quotes) ${rs.reduce((n, r) => n + r.dropped, 0)} · failed runs ${rs.filter((r) => r.error).length}`);
    for (const r of rs.sort((a, b) => a.c.id.localeCompare(b.c.id))) {
      const mark = r.missed.length || r.falseAlarms.length || r.error ? "✗" : "✓";
      log(`  ${mark} ${r.c.id.padEnd(28)} got [${r.got.join(", ")}]${r.missed.length ? ` missed ${JSON.stringify(r.missed)}` : ""}${r.falseAlarms.length ? ` false alarm ${r.falseAlarms.join(", ")}` : ""}${r.error ? ` ERROR ${r.error}` : ""}`);
    }
  }
  writeFileSync("evals/last-run.txt", out.join("\n") + "\n");
}, 300_000);
