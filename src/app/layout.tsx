import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { APP_DESCRIPTION, APP_ICON, APP_LOGO, APP_NAME, BRAND_HOME_URL, IS_BRAND, IS_PAY, IS_REHEARSAL, SCHEDULE_SITE_URL } from "@/lib/app";
import { getSessionUser } from "@/lib/core/session";
import { getMode, modeHome } from "@/lib/core/mode";
import ModeSwitch from "@/components/ModeSwitch";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: APP_DESCRIPTION,
  // サービスごとのタブアイコン(public/favicon.ico はブランド共通のフォールバック)
  icons: { icon: [{ url: APP_ICON, type: "image/svg+xml" }] },
  // ブランドのトップだけ SNS 共有用の画像を出す(public/brand/lp/og.png。docs/lp-og.mjs で生成)
  ...(IS_BRAND
    ? {
        metadataBase: new URL(BRAND_HOME_URL),
        openGraph: {
          type: "website",
          siteName: "ZAGUMI",
          title: "ZAGUMI — 座組のことは、ZAGUMI で。",
          description: APP_DESCRIPTION,
          locale: "ja_JP",
          images: [{ url: "/brand/lp/og.png", width: 1200, height: 630, alt: "ZAGUMI 芝居に集中したい。でも、調整は減らない。小劇場の舞台で台本を手に稽古をする俳優たちと、スマートフォンで予定表を見る舞台監督" }],
        },
        twitter: { card: "summary_large_image", images: ["/brand/lp/og.png"] },
      }
    : {}),
};

// サービスごとに独立したシェル。ZAGUMIスケジュール・ZAGUMIシフト・ZAGUMIチケット・ZAGUMI精算は ZAGUMIアカウントを共有するが相互リンクは置かない
// (各サービスのトップページの末尾にだけ、ブランドのトップ zagumi.app への BrandSiteLink を置く)
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+JP:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen bg-bg text-fg antialiased">
        {IS_BRAND ? <BrandTopBar /> : IS_PAY ? <PayTopBar /> : IS_REHEARSAL ? <RehearsalTopBar /> : <TicketTopBar />}
        <main className={IS_REHEARSAL || IS_BRAND ? "" : IS_PAY ? "mx-auto max-w-5xl px-4 py-8" : "mx-auto max-w-4xl px-4 py-8"}>{children}</main>
        <footer className="mx-auto max-w-7xl space-x-4 px-4 py-10 text-center text-xs text-dim print:hidden">
          <span>© PUZZLIAR</span>
          {(IS_REHEARSAL || IS_BRAND || IS_PAY) && <Link href="/terms" className="hover:text-fg">利用規約</Link>}
          <Link href="/privacy" className="hover:text-fg">プライバシーポリシー</Link>
        </footer>
      </body>
    </html>
  );
}

function BrandTopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" aria-label="ZAGUMI" className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/zagumi-logo.svg" alt="ZAGUMI" className="h-9 w-auto" />
        </Link>
        <nav className="flex items-center gap-1 text-sm text-muted sm:gap-2">
          {[["/#services", "サービス"], ["/#flow", "使い方"], ["/#account", "アカウント"], ["/#faq", "よくある質問"]].map(([href, label], i) => (
            <Link key={href} href={href} className={`rounded-lg px-2.5 py-1.5 hover:bg-surface-2 hover:text-fg ${i > 0 ? "hidden md:inline-block" : "hidden sm:inline-block"}`}>{label}</Link>
          ))}
          {SCHEDULE_SITE_URL && (
            <a href={`${SCHEDULE_SITE_URL.replace(/\/$/, "")}/signup`} className="ml-1 whitespace-nowrap rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:bg-accent-hover">無料ではじめる</a>
          )}
        </nav>
      </div>
    </header>
  );
}

function TicketTopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <Link href="/" aria-label="ZAGUMIチケット" className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/zagumi-ticket.svg" alt="ZAGUMIチケット" className="h-9 w-auto" />
        </Link>
        <nav className="text-sm text-muted">
          <Link href="/login" className="rounded-lg border border-line px-3 py-1.5 hover:bg-surface-2 hover:text-fg">関係者ログイン</Link>
        </nav>
      </div>
    </header>
  );
}

// ZAGUMI精算: ログイン中はホーム・経費申請・精算書への導線と表示名
async function PayTopBar() {
  const session = await getSessionUser();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href={session ? "/home" : "/"} aria-label="ZAGUMI精算" className="flex shrink-0 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/zagumi-pay.svg" alt="ZAGUMI精算" className="h-9 w-auto" />
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          {session ? (
            <>
              <Link href="/home" className="rounded-lg px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">ホーム</Link>
              <Link href="/expenses" className="rounded-lg px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">経費申請</Link>
              <Link href="/settlements" className="rounded-lg px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">精算書</Link>
              <span className="ml-1 hidden max-w-32 truncate text-fg-2 sm:inline">{session.profile.display_name}</span>
            </>
          ) : (
            <Link href="/login" className="rounded-lg border border-line px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">ログイン</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

async function RehearsalTopBar() {
  const session = await getSessionUser();
  const mode = await getMode(session);
  const initial = (session?.profile.display_name ?? "?").slice(0, 1);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link href={session ? modeHome(mode) : "/"} aria-label={APP_NAME} className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={APP_LOGO} alt={APP_NAME} className="h-9 w-auto" />
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          {session && <ModeSwitch mode={mode} />}
          {session ? (
            <Link href="/me/settings" className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-fg-2 hover:bg-surface-2 hover:text-fg">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-ink">{initial}</span>
              <span className="max-w-32 truncate">{session.profile.display_name || "設定"}</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="rounded-lg px-3 py-1.5 text-muted hover:text-fg">ログイン</Link>
              <Link href="/signup" className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:bg-accent-hover">無料ではじめる</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
