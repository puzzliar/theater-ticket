// ZAGUMI ブランドトップの SNS 共有画像(1200x630)を生成する。
// ファーストビューと同じ写真(public/brand/lp/photo-hero.jpg)を全面に敷き、左の暗い客席に文字を重ねる。
// リポジトリ直下で `node docs/lp-og.mjs` を実行すると public/brand/lp/og.png を書き換える。Playwright(chromium)が必要。
// 日本語は Google Fonts の Noto Sans JP で描く(読み込めない環境ではシステムフォントになるので、生成後に目で確認する)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = process.cwd();
const dataUri = (p, type) => `data:${type};base64,${fs.readFileSync(path.join(root, "public", p)).toString("base64")}`;

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700&family=Noto+Sans+JP:wght@500;700&display=swap" rel="stylesheet">
<style>
  html,body{margin:0}
  body{width:1200px;height:630px;overflow:hidden;font-family:Inter,"Noto Sans JP",sans-serif;color:#fff;background:#14110d;position:relative;font-feature-settings:"palt" 1}
  .photo{position:absolute;left:190px;top:-30px;width:1200px;height:auto}
  .shade{position:absolute;inset:0;background:linear-gradient(90deg,#14110d 0%,#14110d 14%,rgba(14,12,9,.74) 42%,rgba(14,12,9,.08) 66%)}
  .l{position:absolute;left:72px;top:96px;width:640px}
  .logo{height:54px}
  .pill{display:inline-flex;align-items:center;gap:10px;margin-top:40px;padding:8px 18px;border:1px solid rgba(255,255,255,.22);border-radius:999px;background:rgba(255,255,255,.1);font-size:21px;color:rgba(255,255,255,.92);font-weight:500}
  .pill i{width:10px;height:10px;border-radius:50%;background:#F5A524}
  h1{margin:28px 0 0;font-size:58px;line-height:1.25;letter-spacing:-.01em;font-weight:700;text-shadow:0 2px 18px rgba(0,0,0,.35)}
  h1 b{position:relative;font-weight:700;z-index:0}
  h1 b::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:16px;border-radius:8px;background:rgba(245,165,36,.75);z-index:-1}
  p{margin:24px 0 0;font-size:24px;color:rgba(255,255,255,.86);font-weight:500}
</style></head><body>
<img class="photo" src="${dataUri("brand/lp/photo-hero.jpg", "image/jpeg")}">
<div class="shade"></div>
<div class="l">
  <img class="logo" src="${dataUri("brand/zagumi-logo-white.svg", "image/svg+xml")}">
  <div class="pill"><i></i>小劇場・イマーシブ公演をつくる座組へ</div>
  <h1><b>芝居</b>に集中したい。<br>でも、調整は減らない。</h1>
  <p>稽古の召集・シフト・チケット・精算を、1 つのアカウントで</p>
</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const out = path.join(root, "public/brand/lp/og.png");
await page.screenshot({ path: out, type: "png" });
await browser.close();
console.log(`wrote ${path.relative(root, out)}`);
