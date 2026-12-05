import Anthropic from "@anthropic-ai/sdk";
import { connection } from "next/server";
import { db } from "@/lib/server/db";
import { claude, claudeConfigured, CHECK_MODEL } from "@/lib/server/claude";

/** Reports whether the database and Claude are reachable. `?ai=1` makes one tiny Claude call. */
export async function GET(request: Request) {
  await connection(); // always run per request, never prerender
  const result: Record<string, string> = {};

  try {
    const { count, error } = await db().from("ads").select("*", { count: "exact", head: true });
    result.database = error ? `error: ${error.message}` : `ok (${count ?? 0} ads)`;
  } catch (e) {
    result.database = `not configured: ${(e as Error).message}`;
  }

  if (!claudeConfigured()) {
    result.claude = "not configured";
  } else if (new URL(request.url).searchParams.get("ai") !== "1") {
    result.claude = "key present (add ?ai=1 to test a call)";
  } else {
    try {
      const response = await claude().messages.create({
        model: CHECK_MODEL,
        max_tokens: 16,
        messages: [{ role: "user", content: "Reply with the single word: ready" }],
      });
      const text = response.content.find((b) => b.type === "text");
      result.claude = `ok (${CHECK_MODEL}: ${text?.type === "text" ? text.text.trim() : response.stop_reason})`;
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) result.claude = "error: invalid API key";
      else if (e instanceof Anthropic.RateLimitError) result.claude = "error: rate limited";
      else if (e instanceof Anthropic.APIError) result.claude = `error ${e.status}: ${e.message}`;
      else result.claude = `error: ${(e as Error).message}`;
    }
  }

  return Response.json(result);
}
