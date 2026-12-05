import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import {
  EVENT_ID,
  FAIL_URL,
  FREE_TICKET_TYPE_ID,
  OFF_URL,
  PASS_URL,
  PURCHASE_PATH,
  STAGE_ID,
  STUB_URL,
  TURNSTILE_TEST_KEYS,
} from "./support/constants";

interface StubState {
  tk_orders: { id: string; buyer_email: string | null; payment_status: string; total: number }[];
  tk_seat_holds: unknown[];
  tk_tickets: unknown[];
  tk_payments: unknown[];
}

async function resetDb(request: APIRequestContext) {
  const res = await request.post(`${STUB_URL}/__test/reset`);
  expect(res.ok()).toBeTruthy();
}

async function dbState(request: APIRequestContext): Promise<StubState> {
  return (await request.get(`${STUB_URL}/__test/state`)).json();
}

async function fillBuyer(page: Page, email: string) {
  await page.getByPlaceholder("お名前").fill("テスト 太郎");
  await page.getByPlaceholder("メールアドレス").fill(email);
}

function checkoutBody(email: string, turnstileToken?: string) {
  return {
    eventId: EVENT_ID,
    stageId: STAGE_ID,
    castId: null,
    buyerName: "テスト 太郎",
    buyerEmail: email,
    items: [{ ticketTypeId: FREE_TICKET_TYPE_ID, qty: 1 }],
    ...(turnstileToken !== undefined ? { turnstileToken } : {}),
  };
}

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test.describe("購入フロー × Turnstile(UI)", () => {
  test("検証成功: 追加操作なしで購入が完了する", async ({ page, request }) => {
    const started = Date.now();
    await page.goto(`${PASS_URL}${PURCHASE_PATH}`);
    await expect(page.getByRole("heading", { name: "E2E公演『テストの夜』" })).toBeVisible();

    // 非表示モード: チェックボックス等は表示されない
    await expect(page.getByTestId("turnstile")).toBeAttached();
    await expect(page.getByText("チェックボックスで確認を完了してから")).toHaveCount(0);

    await page.getByRole("combobox").selectOption("1");
    await fillBuyer(page, "pass@example.test");

    const checkoutReq = page.waitForRequest((r) => r.url().endsWith("/api/checkout"));
    await page.getByRole("button", { name: "決済へ進む" }).click();
    const sent = (await checkoutReq).postDataJSON();
    expect(typeof sent.turnstileToken).toBe("string");
    expect(sent.turnstileToken.length).toBeGreaterThan(0);

    await page.waitForURL(/\/order\/complete\?token=[0-9a-f]+&mock=1/);
    await expect(page.getByRole("heading", { name: "ご購入ありがとうございます" })).toBeVisible();
    // ウィジェットが購入時間を圧迫しないこと(テスト環境での目安)
    expect(Date.now() - started).toBeLessThan(30_000);

    const state = await dbState(request);
    expect(state.tk_orders).toHaveLength(1);
    expect(state.tk_orders[0]).toMatchObject({ buyer_email: "pass@example.test", payment_status: "paid", total: 3500 });
    expect(Number.isInteger(state.tk_orders[0].total)).toBe(true);
  });

  test("サーバー検証失敗: エラー表示のまま決済へ進まず、注文も座席の仮押さえも作られない", async ({ page, request }) => {
    await page.goto(`${FAIL_URL}${PURCHASE_PATH}`);
    await page.locator("svg g").filter({ hasText: "A1" }).click();
    await fillBuyer(page, "fail@example.test");

    const submit = page.getByRole("button", { name: "決済へ進む" });
    const first = page.waitForResponse((r) => r.url().endsWith("/api/checkout"));
    await submit.click();
    expect((await first).status()).toBe(403);
    expect(await (await first).json()).toMatchObject({ code: "turnstile_failed" });

    await expect(page.getByRole("alert").filter({ hasText: "ボット対策の確認に失敗しました" })).toBeVisible();
    await expect(page).toHaveURL(`${FAIL_URL}${PURCHASE_PATH}`);
    await expect(submit).toBeEnabled();

    // 失敗後はウィジェットがリセットされ、新しいトークンで再送できる(ボタンが固まらない)
    const secondReq = page.waitForRequest((r) => r.url().endsWith("/api/checkout"));
    const second = page.waitForResponse((r) => r.url().endsWith("/api/checkout"));
    await submit.click();
    expect((await secondReq).postDataJSON().turnstileToken).toBeTruthy();
    expect((await second).status()).toBe(403);
    await expect(submit).toBeEnabled();

    const state = await dbState(request);
    expect(state.tk_orders).toHaveLength(0);
    expect(state.tk_seat_holds).toHaveLength(0);
    expect(state.tk_tickets).toHaveLength(0);
    expect(state.tk_payments).toHaveLength(0);
  });

  test("ウィジェットが読み込めない: トークンなしではサーバーへ送信しない", async ({ page, request }) => {
    await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
    let checkoutCalls = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/checkout")) checkoutCalls++;
    });

    await page.goto(`${PASS_URL}${PURCHASE_PATH}`);
    await page.getByRole("combobox").selectOption("1");
    await fillBuyer(page, "blocked@example.test");
    await page.getByRole("button", { name: "決済へ進む" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "ボット対策の確認が完了していません" })).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("button", { name: "決済へ進む" })).toBeEnabled();
    expect(checkoutCalls).toBe(0);
    expect((await dbState(request)).tk_orders).toHaveLength(0);
  });
});

test.describe("POST /api/checkout × Turnstile(API)", () => {
  test("トークンなしは 403 で拒否し、注文を作らない", async ({ request }) => {
    const res = await request.post(`${PASS_URL}/api/checkout`, { data: checkoutBody("no-token@example.test") });
    expect(res.status()).toBe(403);
    expect(await res.json()).toMatchObject({ code: "turnstile_failed" });
    expect((await dbState(request)).tk_orders).toHaveLength(0);
  });

  test("空文字・長すぎるトークンは siteverify を呼ばずに拒否する", async ({ request }) => {
    for (const token of ["", "x".repeat(2049)]) {
      const res = await request.post(`${PASS_URL}/api/checkout`, { data: checkoutBody("bad-token@example.test", token) });
      expect(res.status()).toBe(403);
    }
    expect((await dbState(request)).tk_orders).toHaveLength(0);
  });

  test("siteverify が失敗を返したら 403 で拒否し、注文を作らない", async ({ request }) => {
    const res = await request.post(`${FAIL_URL}/api/checkout`, {
      data: checkoutBody("api-fail@example.test", TURNSTILE_TEST_KEYS.dummyToken),
    });
    expect(res.status()).toBe(403);
    expect(await res.json()).toMatchObject({ code: "turnstile_failed" });
    expect((await dbState(request)).tk_orders).toHaveLength(0);
  });

  test("siteverify が成功したら従来どおり注文作成へ進む", async ({ request }) => {
    const res = await request.post(`${PASS_URL}/api/checkout`, {
      data: checkoutBody("api-pass@example.test", TURNSTILE_TEST_KEYS.dummyToken),
    });
    expect(res.status()).toBe(200);
    expect((await res.json()).url).toContain("/order/complete?token=");
    expect((await dbState(request)).tk_orders).toHaveLength(1);
  });
});

test.describe("緊急停止手順(Cloudflare障害時に TURNSTILE_SECRET_KEY を削除)", () => {
  test("ウィジェットを出さず、トークンなしでも従来どおり購入できる", async ({ page, request }) => {
    let cloudflareRequests = 0;
    page.on("request", (r) => {
      if (r.url().startsWith("https://challenges.cloudflare.com/")) cloudflareRequests++;
    });
    await page.goto(`${OFF_URL}${PURCHASE_PATH}`);
    await expect(page.getByTestId("turnstile")).toHaveCount(0);

    await page.getByRole("combobox").selectOption("1");
    await fillBuyer(page, "off@example.test");
    await page.getByRole("button", { name: "決済へ進む" }).click();
    await page.waitForURL(/\/order\/complete\?token=[0-9a-f]+&mock=1/);
    expect(cloudflareRequests).toBe(0);
    expect((await dbState(request)).tk_orders).toHaveLength(1);
  });
});
