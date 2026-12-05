import { test, expect, type Browser, type Page } from "@playwright/test";
import { EVENT_ID, PASS_URL, STAGE_ID, STUB_URL } from "./support/constants";
import { STAFF_PASSWORD } from "./support/fixture.mjs";
import { totp } from "./support/totp.mjs";

const ADMIN = "admin@example.test";
const CAST = "cast@example.test";

test.use({ baseURL: PASS_URL });

test.beforeEach(async ({ request }) => {
  expect((await request.post(`${STUB_URL}/__test/reset`)).ok()).toBeTruthy();
});

async function newPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: PASS_URL, locale: "ja-JP" });
  return ctx.newPage();
}

async function passwordLogin(page: Page, email: string) {
  await page.goto("/login");
  await page.getByPlaceholder("メールアドレス").fill(email);
  await page.getByPlaceholder("パスワード").fill(STAFF_PASSWORD);
  await page.getByRole("button", { name: "メールでログイン" }).click();
}

// 登録画面(QRコード)からセットアップキーを読み、認証アプリと同じ計算でコードを出して登録する
async function completeEnrollment(page: Page): Promise<string> {
  await page.getByText("QRコードを読み取れない場合").click();
  const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
  await page.getByLabel("認証コード(6桁)").fill(totp(secret));
  await page.getByRole("button", { name: "登録する" }).click();
  return secret;
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel("認証コード(6桁)").fill(code);
  await page.getByRole("button", { name: "確認する" }).click();
}

function wrongCode(secret: string) {
  const right = totp(secret);
  return right === "000000" ? "111111" : "000000";
}

test.describe("関係者ログインの2段階認証", () => {
  test("管理者: 初回は2段階認証の設定が必須。設定するまで管理画面・管理APIに入れない", async ({ page }) => {
    await passwordLogin(page, ADMIN);
    await expect(page.getByRole("heading", { name: "2段階認証の設定(初回のみ)" })).toBeVisible();

    // パスワードだけのセッションでは、画面もAPIも通さない(サーバー側で強制)
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "2段階認証の設定(初回のみ)" })).toBeVisible();
    const csv = await page.request.get(`/admin/e/${EVENT_ID}/export`);
    expect(csv.status()).toBe(403);
    // Google ログインのコールバック後と同じ経路(/portal)でも「権限がありません」ではなく2段階目へ戻す
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText("チケット管理の権限がありません")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "2段階認証の設定(初回のみ)" })).toBeVisible();

    // 間違ったコードでは登録できない
    await page.getByText("QRコードを読み取れない場合").click();
    const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
    await page.getByLabel("認証コード(6桁)").fill(wrongCode(secret));
    await page.getByRole("button", { name: "登録する" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "コードが正しくありません" })).toBeVisible();

    await page.getByLabel("認証コード(6桁)").fill(totp(secret));
    await page.getByRole("button", { name: "登録する" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "主催ダッシュボード" })).toBeVisible();
    expect((await page.request.get(`/admin/e/${EVENT_ID}/export`)).status()).toBe(200);
  });

  test("管理者: 2回目以降はパスワードの後に認証アプリのコードが必要", async ({ page, browser }) => {
    await passwordLogin(page, ADMIN);
    const secret = await completeEnrollment(page);
    await expect(page).toHaveURL(/\/admin$/);

    const other = await newPage(browser); // 別の端末(Cookieなし)
    await passwordLogin(other, ADMIN);
    await expect(other.getByRole("heading", { name: "2段階認証", exact: true })).toBeVisible();
    await other.goto("/admin");
    await expect(other).toHaveURL(/\/login$/);

    await enterCode(other, wrongCode(secret));
    await expect(other.getByRole("alert").filter({ hasText: "コードが正しくありません" })).toBeVisible();
    await expect(other).toHaveURL(/\/login$/);

    await enterCode(other, totp(secret));
    await expect(other).toHaveURL(/\/admin$/);
  });

  test("キャスト: 未設定ならパスワードだけで入れる。設定すると次回からコード必須で、未入力のままキャストAPIは使えない", async ({
    page,
    browser,
  }) => {
    await passwordLogin(page, CAST);
    await expect(page).toHaveURL(/\/cast$/);
    await expect(page.getByRole("heading", { name: "キャストダッシュボード" })).toBeVisible();

    // 任意設定: アカウント設定から登録
    await page.getByRole("link", { name: /アカウント設定/ }).click();
    await expect(page.getByTestId("mfa-status")).toHaveText(/未設定/);
    await page.getByRole("button", { name: "2段階認証を設定する" }).click();
    const secret = await completeEnrollment(page);
    await expect(page.getByTestId("mfa-status")).toHaveText(/設定済み/);

    const other = await newPage(browser);
    await passwordLogin(other, CAST);
    await expect(other.getByRole("heading", { name: "2段階認証", exact: true })).toBeVisible();
    // コード未入力(パスワードのみ)のセッションでキャストAPIを直接叩いても通らない
    const res = await other.request.post("/api/guest-reservation", {
      data: {
        stageId: STAGE_ID,
        seatClassId: "e2e00000-0000-4000-8000-000000000021",
        qty: 1,
        guestName: "ゲスト",
        paymentMethod: "cash_at_door",
      },
    });
    expect(res.status()).toBe(403);

    await enterCode(other, totp(secret));
    await expect(other).toHaveURL(/\/cast$/);
  });

  test("管理者が2段階認証をリセットすると、本人は次回パスワードだけでログインでき、設定し直せる", async ({
    page,
    browser,
  }) => {
    // キャストが登録
    await passwordLogin(page, CAST);
    await expect(page).toHaveURL(/\/cast$/);
    await page.goto("/account/security");
    await page.getByRole("button", { name: "2段階認証を設定する" }).click();
    await completeEnrollment(page);
    await expect(page.getByTestId("mfa-status")).toHaveText(/設定済み/);

    // 管理者がリセット(スマートフォン紛失を想定)
    const adminPage = await newPage(browser);
    await passwordLogin(adminPage, ADMIN);
    await completeEnrollment(adminPage);
    await expect(adminPage).toHaveURL(/\/admin$/);
    const castRow = adminPage.getByRole("listitem").filter({ hasText: "テスト役者" });
    await expect(castRow).toContainText("2段階認証あり");
    await castRow.getByRole("button", { name: "リセット" }).click();
    await expect(castRow).toContainText("未設定");

    // キャストは新しい端末からパスワードだけで入れる
    const castNew = await newPage(browser);
    await passwordLogin(castNew, CAST);
    await expect(castNew).toHaveURL(/\/cast$/);
  });
});
