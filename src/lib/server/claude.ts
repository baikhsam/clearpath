import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** Cheapest model that passes the test set (decision 11). */
export const CHECK_MODEL = "claude-haiku-5-5";

let client: Anthropic | undefined;

export function claudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY ?? process.env["ANTHROPIC-API-KEY"]);
}

export function claude(): Anthropic {
  // Locally the key may be saved as ANTHROPIC-API-KEY; Vercel needs ANTHROPIC_API_KEY.
  const apiKey = process.env.ANTHROPIC_API_KEY ?? process.env["ANTHROPIC-API-KEY"];
  if (!apiKey) throw new Error("Claude is not configured. Set ANTHROPIC_API_KEY.");
  client ??= new Anthropic({ apiKey, timeout: 60_000, maxRetries: 2 });
  return client;
}
