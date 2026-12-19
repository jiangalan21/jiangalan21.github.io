declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    SITE_ORIGIN: string;
    SALT_SECRET: string;
    ACCESS_TEAM_DOMAIN: string;
    ACCESS_AUD: string;
    OWNER_EMAIL: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
