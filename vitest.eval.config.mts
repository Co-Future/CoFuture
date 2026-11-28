import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Quality measurement against real models (eval/): keys from .env.local, made-up data only.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["eval/**/*.eval.ts"],
    fileParallelism: false,
    disableConsoleIntercept: true,
    testTimeout: 60 * 60_000,
  },
});
