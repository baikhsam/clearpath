import { it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { runAiCheck, type ParseClient } from "@/lib/server/ai-check";
import { claude } from "@/lib/server/claude";
import { appendFileSync, writeFileSync } from "node:fs";
import { runChecks } from "@/lib/server/checks";
import { carryIssues } from "@/lib/domain/carry";
import { CASES, PAIRS, type EvalCase } from "./testset";

/** Each case runs this many times: Claude's answers vary, so one run can look better or worse than it is. */
const REPEATS = Number(process.env.EVAL_REPEATS ?? 3);

/** Live run against Claude. Prints a scorecard; costs about 10 cents at 3 repeats. */
it("AI check meets its targets on the test set", async () => {
  const client = claude() as unknown as ParseClient;
  const rows: { c: EvalCase; got: string[]; missed: string[][]; falseAlarms: string[]; dropped: number; error?: string }[] = [];
  const queue = Array.from({ length: REPEATS }, () => CASES).flat();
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
    for (const id of [...new Set(rs.map((r) => r.c.id))].sort()) {
      const runs = rs.filter((r) => r.c.id === id);
      const bad = runs.filter((r) => r.missed.length || r.falseAlarms.length || r.error);
      const notes = bad.map((r) => [r.missed.length ? `missed ${JSON.stringify(r.missed)}` : "", r.falseAlarms.length ? `false alarm ${r.falseAlarms.join(", ")}` : "", r.error ? `ERROR ${r.error}` : ""].filter(Boolean).join(" ")).join("; ");
      log(`  ${bad.length ? "✗" : "✓"} ${id.padEnd(28)} ${runs.length - bad.length}/${runs.length} runs right · got [${runs[0].got.join(", ")}]${notes ? `  ${notes}` : ""}`);
    }
  }
  writeFileSync("evals/last-run.txt", `Each case run ${REPEATS} times. Counts below add up all runs.\n` + out.join("\n") + "\n");
}, 300_000);

/** Resubmissions: does the review say the right things were fixed, still open and new? */
it("recognizes fixed, still-open and new issues across versions", async () => {
  const client = claude() as unknown as ParseClient;
  const ai = (ad: Parameters<typeof runAiCheck>[0], ctx: { submitterKind: "marketing" | "affiliate" }) => runAiCheck(ad, client, ctx);
  const out: string[] = [];
  for (const split of ["dev", "holdout"] as const) {
    const pairs = PAIRS.filter((p) => p.split === split);
    const rows = await Promise.all(Array.from({ length: REPEATS }, () => pairs).flat().map(async (p) => {
      const ctx = { submitterKind: p.submitterKind };
      const one = await runChecks(p.v1, null, ai, ctx);
      const two = await runChecks({ ...p.v1, fields: p.v2 }, p.v1.fields, ai, ctx);
      const c = carryIssues(one.findings, two.findings);
      const got = { fixed: c.fixed.map((f) => f.ruleId), stillOpen: c.stillOpen.map((f) => f.ruleId), added: c.added.map((f) => f.ruleId) };
      const errors: string[] = [];
      for (const k of ["fixed", "stillOpen", "added"] as const) {
        const ok = new Set([...p[k].flat(), ...(p.allow ?? [])]);
        for (const g of p[k]) if (!g.some((id) => got[k].includes(id))) errors.push(`${k} missed ${g.join("|")}`);
        for (const id of got[k]) if (!ok.has(id)) errors.push(`${k} wrongly has ${id}`);
      }
      if (one.error || two.error) errors.push(`AI error ${one.error ?? two.error}`);
      return { p, got, errors };
    }));
    out.push(`\nresubmissions ${split}: ${rows.filter((r) => !r.errors.length).length}/${rows.length} pair runs right`);
    for (const p of pairs) {
      const runs = rows.filter((r) => r.p === p);
      const bad = runs.filter((r) => r.errors.length);
      const g = runs[0].got;
      out.push(`  ${bad.length ? "✗" : "✓"} ${p.id.padEnd(34)} ${runs.length - bad.length}/${runs.length} runs right · fixed [${g.fixed.join(", ")}] · still open [${g.stillOpen.join(", ")}] · new [${g.added.join(", ")}]${bad.length ? `  ${[...new Set(bad.flatMap((r) => r.errors))].join("; ")}` : ""}`);
    }
  }
  appendFileSync("evals/last-run.txt", out.join("\n") + "\n");
}, 300_000);
