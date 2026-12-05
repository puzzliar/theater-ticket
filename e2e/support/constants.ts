export const STUB_PORT = 54329;
export const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
export const PASS_URL = "http://127.0.0.1:3100"; // Turnstile検証が常に成功するシークレットで起動
export const FAIL_URL = "http://127.0.0.1:3101"; // Turnstile検証が常に失敗するシークレットで起動
export const OFF_URL = "http://127.0.0.1:3102"; // 緊急停止手順(シークレットキー削除)後の状態
export const SERVICE_ROLE_KEY = "e2e-dummy-service-role-key";

// Cloudflare 公式のテスト用キー(公開値・本番では使えない)
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
export const TURNSTILE_TEST_KEYS = {
  siteKeyPassInvisible: "1x00000000000000000000BB",
  secretPass: "1x0000000000000000000000000000000AA",
  secretFail: "2x0000000000000000000000000000000AA",
  // テスト用シークレットはどのトークンでも結果が固定。本番シークレットはこのダミーを拒否する
  dummyToken: "XXXX.DUMMY.TOKEN.XXXX",
};

export const EVENT_ID = "e2e00000-0000-4000-8000-000000000001";
export const STAGE_ID = "e2e00000-0000-4000-8000-000000000002";
export const FREE_TICKET_TYPE_ID = "e2e00000-0000-4000-8000-000000000031";
export const PURCHASE_PATH = `/e/${EVENT_ID}/s/${STAGE_ID}`;
