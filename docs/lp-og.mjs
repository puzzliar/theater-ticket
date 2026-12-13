// ZAGUMI ブランドトップの SNS 共有画像(1200x630)を生成する。
// 先に `node docs/lp-gen.mjs` でイラストを作ってから、リポジトリ直下で `node docs/lp-og.mjs` を実行すると
// public/brand/lp/og.png を書き換える。Playwright(chromium)が必要。
// 日本語は Google Fonts の Noto Sans JP で描く(読み込めない環境ではシステムフォントになるので、生成後に目で確認する)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = process.cwd();
const asset = (p) => `data:image/svg+xml;base64,${fs.readFileSync(path.join(root, "public", p)).toString("base64")}`;

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700&family=Noto+Sans+JP:wght@500;700&display=swap" rel="stylesheet">
<style>
  html,body{margin:0}
  body{width:1200px;height:630px;overflow:hidden;font-family:Inter,"Noto Sans JP",sans-serif;color:#23221F;
    background:radial-gradient(900px 420px at 85% -80px,rgba(245,165,36,.28),transparent 70%),#F7F6F3;position:relative;font-feature-settings:"palt" 1}
  .dots{position:absolute;inset:0;background-image:radial-gradient(circle,#CFCCC4 1.2px,transparent 1.5px);background-size:26px 26px;opacity:.55;
    -webkit-mask-image:linear-gradient(90deg,transparent,black 60%)}
  .l{position:absolute;left:84px;top:96px;width:560px}
  .logo{height:58px}
  .pill{display:inline-flex;align-items:center;gap:10px;margin-top:44px;padding:8px 18px;border:1px solid #E6E4DE;border-radius:999px;background:#fff;font-size:22px;color:#4A4845;font-weight:500}
  .pill i{width:10px;height:10px;border-radius:50%;background:#F5A524}
  h1{margin:28px 0 0;font-size:68px;line-height:1.22;letter-spacing:-.01em;font-weight:700}
  h1 b{position:relative;font-weight:700}
  h1 b::after{content:"";position:absolute;left:0;right:0;bottom:8px;height:18px;border-radius:9px;background:rgba(245,165,36,.45);z-index:-1}
  p{margin:26px 0 0;font-size:24px;color:#6F6C66;font-weight:500}
  .hero{position:absolute;right:-24px;top:62px;width:570px}
</style></head><body>
<div class="dots"></div>
<img class="hero" src="${asset("brand/lp/hero.svg")}">
<div class="l">
  <img class="logo" src="${asset("brand/zagumi-logo.svg")}">
  <div class="pill"><i></i>小劇場・イマーシブ公演のための座組の道具箱</div>
  <h1>座組のことは、<br><b>ZAGUMI</b> で。</h1>
  <p>スケジュール・シフト・チケットを 1 つのアカウントで</p>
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
