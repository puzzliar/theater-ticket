import { NextResponse, type NextRequest } from "next/server";

// サービス分離: 1 つのリポジトリを NEXT_PUBLIC_APP=(未設定: チケット)|rehearsal(スケジュール)|shift(シフト)|pay(精算)|brand(ブランドのトップ) のデプロイで配信する。
// それぞれのデプロイでは他サービスのパスを提供しない(API は 404、画面は相手サービスまたはトップへ転送)。
// 共通: / (トップはサービスごとに異なる) /login /auth/callback /terms /privacy

const APP = process.env.NEXT_PUBLIC_APP === "rehearsal" || process.env.NEXT_PUBLIC_APP === "schedule" ? "rehearsal" : process.env.NEXT_PUBLIC_APP === "shift" ? "shift" : process.env.NEXT_PUBLIC_APP === "brand" ? "brand" : process.env.NEXT_PUBLIC_APP === "pay" ? "pay" : "ticket";
const BRAND_DOMAIN = process.env.NEXT_PUBLIC_BRAND_DOMAIN || null;
const TICKET_URL = process.env.NEXT_PUBLIC_TICKET_SITE_URL || (BRAND_DOMAIN ? `https://ticket.${BRAND_DOMAIN}` : null);
const SCHEDULE_URL = process.env.NEXT_PUBLIC_SCHEDULE_SITE_URL || process.env.NEXT_PUBLIC_REHEARSAL_SITE_URL || (BRAND_DOMAIN ? `https://schedule.${BRAND_DOMAIN}` : null);
const PAY_URL = process.env.NEXT_PUBLIC_PAY_SITE_URL || (BRAND_DOMAIN ? `https://pay.${BRAND_DOMAIN}` : null);

const TICKET_ONLY = ["/admin", "/cast", "/reception", "/e", "/my", "/order", "/portal", "/merch", "/api/checkout", "/api/guest-reservation", "/api/pay", "/api/merch", "/api/stripe", "/api/cron/send-reminders"];
// スケジュールとシフトで共通の rh_ 基盤のパス
const RH_COMMON = ["/rehearsal", "/me", "/o", "/orgs", "/join", "/onboarding", "/platform", "/signup", "/auth/line", "/api/google", "/api/ical", "/api/line", "/api/push", "/api/me", "/api/cron/rehearsal-notify"];
// スケジュールだけの機能(空き状況の共有、公式サイト、セルフ公演の引き渡し)
const SCHEDULE_ONLY = ["/me/availability", "/me/site", "/a", "/handover"];
// ZAGUMI精算だけの機能(予算・収支、経費精算、座組精算)
const PAY_ONLY = ["/home", "/p", "/expenses", "/settlements"];
// ブランドのトップページでは提供しないログイン系(各サービス側でログインする)
const BRAND_FOREIGN = ["/login", "/auth"];

function hasPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  let target: string | null = null;
  let foreign = false;
  if (APP === "brand") {
    // トップ・規約・プライバシー以外は提供しない。スケジュールへ送る(チケットのパスはチケットへ)
    if (hasPrefix(pathname, TICKET_ONLY)) {
      foreign = true;
      target = TICKET_URL;
    } else if (hasPrefix(pathname, PAY_ONLY)) {
      foreign = true;
      target = PAY_URL;
    } else if (hasPrefix(pathname, RH_COMMON) || hasPrefix(pathname, SCHEDULE_ONLY) || hasPrefix(pathname, BRAND_FOREIGN)) {
      foreign = true;
      target = SCHEDULE_URL;
    }
  } else if (APP === "pay") {
    // 精算は /login /auth/callback と自分のパスだけ。座組・公演の作成や招待はスケジュール/シフト側で行う
    if (hasPrefix(pathname, TICKET_ONLY)) {
      foreign = true;
      target = TICKET_URL;
    } else if (hasPrefix(pathname, RH_COMMON) || hasPrefix(pathname, SCHEDULE_ONLY)) {
      foreign = true;
      target = SCHEDULE_URL;
    }
  } else if (hasPrefix(pathname, PAY_ONLY)) {
    foreign = true;
    target = PAY_URL;
  } else if (APP === "ticket") {
    foreign = hasPrefix(pathname, RH_COMMON) || hasPrefix(pathname, SCHEDULE_ONLY);
    target = SCHEDULE_URL;
  } else if (APP === "rehearsal") {
    foreign = hasPrefix(pathname, TICKET_ONLY);
    target = TICKET_URL;
  } else {
    if (hasPrefix(pathname, TICKET_ONLY)) {
      foreign = true;
      target = TICKET_URL;
    } else if (hasPrefix(pathname, SCHEDULE_ONLY)) {
      foreign = true;
      target = SCHEDULE_URL;
    }
  }
  if (!foreign) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "not_found", message: "このサービスでは提供していないエンドポイントです" }, { status: 404 });
  }
  if (target) return NextResponse.redirect(`${target.replace(/\/$/, "")}${pathname}${search}`);
  return NextResponse.redirect(new URL("/", req.url));
}

// matcher は静的である必要があるため全サービス分を列挙する
export const config = {
  matcher: [
    "/admin/:path*", "/cast/:path*", "/reception/:path*", "/e/:path*", "/my/:path*", "/order/:path*", "/portal/:path*", "/merch/:path*",
    "/api/checkout/:path*", "/api/guest-reservation/:path*", "/api/pay/:path*", "/api/merch/:path*", "/api/stripe/:path*", "/api/cron/send-reminders/:path*",
    "/rehearsal/:path*", "/me/:path*", "/o/:path*", "/orgs/:path*", "/join/:path*", "/onboarding/:path*", "/platform/:path*", "/signup/:path*", "/auth/:path*", "/login", "/a/:path*", "/handover/:path*",
    "/api/google/:path*", "/api/ical/:path*", "/api/line/:path*", "/api/push/:path*", "/api/me/:path*", "/api/cron/rehearsal-notify/:path*",
    "/home/:path*", "/p/:path*", "/expenses/:path*", "/settlements/:path*",
  ],
};
