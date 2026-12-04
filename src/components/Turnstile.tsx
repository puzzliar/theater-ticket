"use client";

import Script from "next/script";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

// Cloudflare Turnstile ウィジェット(明示レンダリング)。
// - appearance: "interaction-only" … 通常は何も表示しない。Cloudflareが追加確認を求めた場合だけチェックボックスを表示する
// - execution: "render"(既定) … ページ表示時に裏でトークンを取得しておき、購入ボタン押下時の待ち時間を発生させない
// - refresh-expired: "auto" … トークン(有効300秒)が切れたら自動で再取得する
// https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  language?: string;
  appearance?: "always" | "execute" | "interaction-only";
  "refresh-expired"?: "auto" | "manual" | "never";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (code: string) => boolean | void;
  "timeout-callback"?: () => void;
  "before-interactive-callback"?: () => void;
  "after-interactive-callback"?: () => void;
}

interface TurnstileApi {
  render: (el: HTMLElement, opts: TurnstileRenderOptions) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileHandle {
  /** 有効なトークンを返す。未取得なら timeoutMs まで待ち、取れなければ null */
  getToken: (timeoutMs?: number) => Promise<string | null>;
  /** トークンは1回限り有効なので、サーバー送信後(失敗時)は必ず reset して取り直す */
  reset: () => void;
}

interface Props {
  siteKey: string;
  action: string;
}

const Turnstile = forwardRef<TurnstileHandle, Props>(function Turnstile({ siteKey, action }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  // スクリプト自体が読み込めない(広告ブロッカー・通信断等)場合は待たずに即エラーにする
  const loadFailedRef = useRef(false);
  const [interactive, setInteractive] = useState(false);

  const renderWidget = useCallback(() => {
    const ts = window.turnstile;
    const el = containerRef.current;
    if (!ts || !el || widgetIdRef.current) return;
    widgetIdRef.current =
      ts.render(el, {
        sitekey: siteKey,
        action,
        theme: "dark",
        language: "ja",
        appearance: "interaction-only",
        "refresh-expired": "auto",
        callback: (token) => {
          tokenRef.current = token;
        },
        "expired-callback": () => {
          tokenRef.current = null;
        },
        "error-callback": () => {
          tokenRef.current = null;
          // false を返すと Turnstile が自動で再試行する
          return false;
        },
        "timeout-callback": () => {
          tokenRef.current = null;
        },
        "before-interactive-callback": () => setInteractive(true),
        "after-interactive-callback": () => setInteractive(false),
      }) ?? null;
  }, [siteKey, action]);

  // クライアント遷移で戻ってきた場合など、スクリプトが既に読み込み済みのときにも描画する
  useEffect(() => {
    renderWidget();
    return () => {
      if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
      tokenRef.current = null;
    };
  }, [renderWidget]);

  // Stripe画面からブラウザの「戻る」で bfcache 復元された場合、手元のトークンは使用済みなので取り直す
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      tokenRef.current = null;
      if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      async getToken(timeoutMs = 10000) {
        const deadline = Date.now() + timeoutMs;
        while (!tokenRef.current && !loadFailedRef.current && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 100));
        }
        return tokenRef.current;
      },
      reset() {
        tokenRef.current = null;
        if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current);
      },
    }),
    [],
  );

  return (
    <>
      <Script
        src={SCRIPT_SRC}
        strategy="afterInteractive"
        onReady={renderWidget}
        onError={() => {
          loadFailedRef.current = true;
        }}
      />
      <div ref={containerRef} data-testid="turnstile" />
      {interactive && (
        <p className="mt-2 text-xs text-neutral-400">
          お手数ですが、上のチェックボックスで確認を完了してから「決済へ進む」を押してください。
        </p>
      )}
    </>
  );
});

export default Turnstile;
