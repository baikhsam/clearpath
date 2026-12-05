import { defineConfig } from "vitest/config";
import { loadEnvConfig } from "@next/env";
import path from "node:path";

loadEnvConfig(process.cwd());

/** Integration tests run against the real Supabase project and reset its demo data. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["src/**/*.int.test.ts"], environment: "node", fileParallelism: false, testTimeout: 60_000 },
});
