import { defineConfig, devices } from "@playwright/test";
import {
  FAIL_URL,
  OFF_URL,
  PASS_URL,
  SERVICE_ROLE_KEY,
  STUB_PORT,
  STUB_URL,
  TURNSTILE_TEST_KEYS,
} from "./e2e/support/constants";

// E2E は本物の Supabase / Stripe / Resend を一切使わない:
// - Supabase … e2e/support/supabase-stub.mjs(メモリ上のスタブ)
// - Stripe    … STRIPE_SECRET_KEY を空にしてモック決済モード(実課金なし)
// - Resend    … RESEND_API_KEY を空にして送信スキップ
// - Turnstile … Cloudflare 公式のテスト用キー(challenges.cloudflare.com への通信が必要)
//
// .env.local に本物のキーがあっても、ここで空文字を明示すると Next.js はそちらを優先する(上書きしない)。

const appEnv = {
  NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-dummy-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
  NEXT_PUBLIC_SITE_URL: PASS_URL,
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  RESEND_API_KEY: "",
  CRON_SECRET: "",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: TURNSTILE_TEST_KEYS.siteKeyPassInvisible,
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // スタブDBを共有するため直列実行
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: PASS_URL,
    trace: "off",
    locale: "ja-JP",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // 起動は配列の順番どおり(前のサーバーが応答してから次を起動)
  webServer: [
    {
      command: "node e2e/support/supabase-stub.mjs",
      url: `${STUB_URL}/__test/state`,
      env: { SUPABASE_STUB_PORT: String(STUB_PORT), STUB_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY },
      reuseExistingServer: false,
    },
    {
      command: "npx next build && npx next start -p 3100 -H 127.0.0.1",
      url: PASS_URL + "/order/complete",
      env: { ...appEnv, TURNSTILE_SECRET_KEY: TURNSTILE_TEST_KEYS.secretPass },
      timeout: 300_000,
      reuseExistingServer: false,
    },
    {
      command: "npx next start -p 3101 -H 127.0.0.1",
      url: FAIL_URL + "/order/complete",
      env: { ...appEnv, TURNSTILE_SECRET_KEY: TURNSTILE_TEST_KEYS.secretFail },
      reuseExistingServer: false,
    },
    {
      // 緊急停止手順(TURNSTILE_SECRET_KEY を削除)を適用した状態
      command: "npx next start -p 3102 -H 127.0.0.1",
      url: OFF_URL + "/order/complete",
      env: { ...appEnv, TURNSTILE_SECRET_KEY: "" },
      reuseExistingServer: false,
    },
  ],
});
