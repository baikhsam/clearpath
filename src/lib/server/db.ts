import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/** Server-only database client. Uses the secret key, which never reaches the browser. */
export function db(): SupabaseClient {
  // The project URL is public; only the secret key is sensitive.
  const url = process.env.SUPABASE_URL ?? "https://oeboytogqzgwxlpoghux.supabase.co";
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    throw new Error("Database is not configured. Set SUPABASE_SECRET_KEY.");
  }
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
