import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            SALT_SECRET: "test-salt",
            TEST_MIGRATIONS: migrations,
            ACCESS_TEAM_DOMAIN: "team.example.com",
            ACCESS_AUD: "test-aud",
            OWNER_EMAIL: "owner@example.com",
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/setup.ts"] },
  };
});
