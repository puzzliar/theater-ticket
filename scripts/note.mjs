#!/usr/bin/env node
// note.puzzliar.jp (セルフホスト Note) の API クライアント
//
// 使い方:
//   node scripts/note.mjs tree                        ページ一覧(ID・タイトル)
//   node scripts/note.mjs search <キーワード>          検索
//   node scripts/note.mjs read <ページID>              Markdown で読む
//   node scripts/note.mjs create <file.md|-> [--parent <ID>] [--private]
//                                                      ページ作成(先頭の「# 見出し」がタイトル)
//   node scripts/note.mjs append <ページID> <file.md|->  末尾に追記
//   node scripts/note.mjs replace <ページID> <file.md|-> 本文を置き換え
//
// 認証: 環境変数 NOTE_API_TOKEN (Note の 設定 → API トークン で発行)。
// Claude Code クラウド環境ではプロキシが Authorization ヘッダーを注入するため未設定でも動作する。
// 接続先は NOTE_BASE_URL で変更可(既定: https://note.puzzliar.jp)。

import { readFileSync } from "node:fs";

const BASE = (process.env.NOTE_BASE_URL ?? "https://note.puzzliar.jp").replace(/\/$/, "");
const TOKEN = process.env.NOTE_API_TOKEN ?? "proxy-injected";

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  const type = res.headers.get("content-type") ?? "";
  return type.includes("application/json") ? JSON.parse(text) : text;
}

function readInput(src) {
  if (!src) throw new Error("Markdown ファイル(または - で標準入力)を指定してください");
  return readFileSync(src === "-" ? 0 : src, "utf8");
}

function option(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

const [cmd, ...args] = process.argv.slice(2);

const commands = {
  async tree() {
    const { pages } = await api("GET", "/api/pages/tree");
    for (const p of pages) {
      console.log(`${p.id}\t${p.parentId ?? "-"}\t${p.type}\t${p.section}\t${p.icon ?? ""}${p.title || "無題"}`);
    }
  },
  async search() {
    const q = args.join(" ");
    console.log(JSON.stringify(await api("GET", `/api/search?q=${encodeURIComponent(q)}`), null, 2));
  },
  async read() {
    process.stdout.write(await api("GET", `/api/pages/${args[0]}/markdown`));
  },
  async create() {
    const body = { markdown: readInput(args[0]), parentId: option(args, "--parent") ?? null };
    if (args.includes("--private")) body.section = "private";
    const { page } = await api("POST", "/api/pages", body);
    console.log(`作成しました: ${page.title} (${page.id})\n${BASE}/p/${page.id}`);
  },
  async append() {
    await api("PATCH", `/api/pages/${args[0]}`, { appendMarkdown: readInput(args[1]) });
    console.log(`追記しました: ${BASE}/p/${args[0]}`);
  },
  async replace() {
    await api("PATCH", `/api/pages/${args[0]}`, { markdown: readInput(args[1]) });
    console.log(`置き換えました: ${BASE}/p/${args[0]}`);
  },
};

if (!commands[cmd]) {
  console.error("usage: node scripts/note.mjs <tree|search|read|create|append|replace> ...");
  process.exit(1);
}
commands[cmd]().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
