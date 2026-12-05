import "server-only";
import { contentHash } from "@/lib/domain/hash";
import type { Finding } from "@/lib/domain/types";
import type { AiChecker } from "./checks";
import recorded from "./seed-ai.json";
import * as repo from "./repo";
import { REVIEWER, SEED } from "./seed-data";

/** Replays AI results recorded from Claude Haiku 5.5, so resetting the demo costs nothing. */
const recordedAi: AiChecker = async (ad) => {
  const hit = (recorded as Record<string, { model: string; findings: Finding[] }>)[contentHash(ad)];
  if (!hit) throw new Error("No recorded AI result for a seeded ad. Run pnpm seed:record.");
  return { status: "done", findings: hit.findings, dropped: 0, model: hit.model };
};

export async function seedDemo(): Promise<void> {
  const ids = new Map<string, number>();
  const base = Date.now();
  try {
    for (const step of SEED) {
      repo.setClock(() => new Date(base - step.hoursAgo * 3_600_000));
      const id = ids.get(step.key);
      switch (step.kind) {
        case "create": {
          const { title, product, channel, submitterName, submitterOrg, submitterKind, fields, note, sourceKey } = step;
          ids.set(step.key, await repo.createAd(
            { title, product, channel, submitterName, submitterOrg, submitterKind, fields, note, sourceAdId: sourceKey ? ids.get(sourceKey) : null },
            { ai: recordedAi },
          ));
          break;
        }
        case "sendBack": await repo.sendBack(id!, { reviewer: REVIEWER, note: step.note, approveOnceFixed: step.approveOnceFixed }); break;
        case "resubmit": await repo.submitVersion(id!, { fields: step.fields, by: step.by, note: step.note }, { ai: recordedAi }); break;
        case "approve": await repo.approve(id!, { reviewer: REVIEWER }); break;
      }
    }
  } finally {
    repo.setClock(null);
  }
}
