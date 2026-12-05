// E2E用の最小 Supabase(PostgREST)スタブ。外部依存なし・メモリ上で動作する。
// 本物の Supabase や秘密情報なしで購入フロー(公演ページ表示→注文作成→モック決済確定)を通すためのもの。
// 対応範囲は購入フローが使うクエリのみ(eq/neq/in/lt/lte/gt/gte/is/not.is/cs、to-one の埋め込み、rpc 1種)。
//
// 認証(/auth/v1)はパスワードログイン・TOTPの2段階認証・管理者APIのみ再現する。
// アクセストークンは署名なしのJWT風文字列で、正当性はスタブ側のセッション表で判定する(本物では Auth サーバーが検証)。
//
// テスト用エンドポイント:
//   GET  /__test/state  … 全テーブルの中身(+ 認証要素 __auth_factors)
//   POST /__test/reset  … フィクスチャに戻す
import http from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
import { FIXTURE, AUTH_USERS, STAFF_PASSWORD } from "./fixture.mjs";
import { base32Encode, verifyTotp } from "./totp.mjs";

const PORT = Number(process.env.SUPABASE_STUB_PORT ?? 54329);

let db;
let factors; // { id, user_id, factor_type, status, secret, created_at, updated_at }
let sessions; // access_token / refresh_token -> { userId, aal, sessionId }
function reset() {
  db = structuredClone(FIXTURE.tables);
  factors = [];
  sessions = new Map();
}
reset();

// 埋め込み名 → 親行の外部キー列(to-one のみ)
const FK = {
  tk_events: "event_id",
  tk_stages: "stage_id",
  tk_areas: "area_id",
  tk_seat_classes: "seat_class_id",
  tk_ticket_types: "ticket_type_id",
};

// one-to-many の埋め込み: 埋め込み名 → 子テーブル側の外部キー列(親の id を参照)
const REVERSE_FK = {
  tk_order_items: "order_id",
  tk_guest_reservations: "order_id",
};

const DEFAULTS = {
  tk_orders: () => ({
    status: "active",
    payment_status: "pending",
    settlement_method: null,
    manage_token: randomBytes(16).toString("hex"),
  }),
  tk_tickets: () => ({ checkin_status: "not_checked_in", qr_token: randomBytes(16).toString("hex"), seat_id: null }),
};

// 一意制約(座席の二重確保防止)
const UNIQUE = {
  tk_seat_holds: (a, b) => a.seat_id && a.stage_id === b.stage_id && a.seat_id === b.seat_id,
  tk_tickets: (a, b) =>
    a.seat_id && a.stage_id === b.stage_id && a.seat_id === b.seat_id && b.checkin_status !== "void",
};

function parseValue(raw) {
  if (raw === "null") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return raw.replace(/^"(.*)"$/, "$1");
}

function cmp(a, b) {
  const na = Number(a);
  const nb = Number(b);
  if (a !== null && b !== null && a !== "" && b !== "" && !Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

function matches(row, col, expr) {
  let negate = false;
  if (expr.startsWith("not.")) {
    negate = true;
    expr = expr.slice(4);
  }
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  const v = row[col];
  let ok;
  switch (op) {
    case "eq":
      ok = String(v) === String(parseValue(raw));
      break;
    case "neq":
      ok = String(v) !== String(parseValue(raw));
      break;
    case "is":
      ok = parseValue(raw) === null ? v === null || v === undefined : v === parseValue(raw);
      break;
    case "in": {
      const list = raw.replace(/^\(|\)$/g, "").split(",").filter(Boolean).map(parseValue);
      ok = list.map(String).includes(String(v));
      break;
    }
    case "lt":
      ok = v != null && cmp(v, parseValue(raw)) < 0;
      break;
    case "lte":
      ok = v != null && cmp(v, parseValue(raw)) <= 0;
      break;
    case "gt":
      ok = v != null && cmp(v, parseValue(raw)) > 0;
      break;
    case "gte":
      ok = v != null && cmp(v, parseValue(raw)) >= 0;
      break;
    case "cs": {
      const list = raw.replace(/^\{|\}$/g, "").split(",").filter(Boolean).map(parseValue);
      ok = Array.isArray(v) && list.every((x) => v.includes(x));
      break;
    }
    default:
      throw new Error(`unsupported filter operator: ${op}`);
  }
  return negate ? !ok : ok;
}

const RESERVED_PARAMS = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);

function filterRows(table, params) {
  let rows = db[table];
  if (!rows) throw new Error(`unknown table: ${table}`);
  for (const [col, expr] of params) {
    if (RESERVED_PARAMS.has(col)) continue;
    rows = rows.filter((r) => matches(r, col, expr));
  }
  return rows;
}

// select 文字列から埋め込み(name!inner(...) / name(...))を取り出す
function parseEmbeds(select) {
  const embeds = [];
  let depth = 0;
  let start = 0;
  const parts = [];
  for (let i = 0; i < select.length; i++) {
    const c = select[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      parts.push(select.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(select.slice(start));
  for (const p of parts.map((x) => x.trim())) {
    const m = p.match(/^([a-z_]+)(!inner)?\((.*)\)$/s);
    if (m) embeds.push({ name: m[1], inner: Boolean(m[2]), select: m[3] });
  }
  return embeds;
}

function embed(rows, select) {
  const embeds = parseEmbeds(select ?? "*");
  if (embeds.length === 0) return rows.map((r) => ({ ...r }));
  const out = [];
  for (const row of rows) {
    const copy = { ...row };
    let keep = true;
    for (const e of embeds) {
      const fk = FK[e.name];
      const reverse = REVERSE_FK[e.name];
      if (fk && fk in row) {
        const target = (db[e.name] ?? []).find((t) => t.id === row[fk]);
        const nested = target ? embed([target], e.select)[0] : null;
        if (!nested && e.inner) keep = false;
        copy[e.name] = nested;
      } else if (reverse) {
        const children = (db[e.name] ?? []).filter((t) => t[reverse] === row.id);
        if (children.length === 0 && e.inner) keep = false;
        copy[e.name] = embed(children, e.select);
      } else {
        throw new Error(`unsupported embed: ${e.name}`);
      }
    }
    if (keep) out.push(copy);
  }
  return out;
}

function applyOrderLimit(rows, params) {
  let out = [...rows];
  const order = params.get("order");
  if (order) {
    const [col, dir] = order.split(".");
    out.sort((a, b) => cmp(a[col], b[col]) * (dir === "desc" ? -1 : 1));
  }
  const limit = params.get("limit");
  if (limit) out = out.slice(0, Number(limit));
  return out;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...CORS, ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

function respondRows(req, res, rows, status = 200) {
  const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object+json");
  if (wantsObject) {
    if (rows.length !== 1) {
      return send(res, 406, {
        code: "PGRST116",
        message: "JSON object requested, multiple (or no) rows returned",
        details: `The result contains ${rows.length} rows`,
        hint: null,
      });
    }
    return send(res, status, rows[0]);
  }
  return send(res, status, rows, { "Content-Range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
}

function rpc(name, args) {
  if (name === "tk_consume_free_stock") {
    const stock = db.tk_stage_area_stock.find((s) => s.stage_id === args.p_stage && s.area_id === args.p_area);
    if (!stock || stock.remaining < args.p_qty) return null;
    const start = stock.next_entry_number;
    stock.remaining -= args.p_qty;
    stock.next_entry_number += args.p_qty;
    return start;
  }
  throw new Error(`unsupported rpc: ${name}`);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : undefined;
}

// ---------- 認証(GoTrue)の最小再現 ----------
function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function userJson(id) {
  const u = AUTH_USERS.find((x) => x.id === id);
  return {
    id: u.id,
    aud: "authenticated",
    role: "authenticated",
    email: u.email,
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
    factors: factors
      .filter((f) => f.user_id === id)
      .map(({ id: fid, factor_type, status, created_at, updated_at }) => ({
        id: fid,
        factor_type,
        status,
        friendly_name: "",
        created_at,
        updated_at,
      })),
  };
}

function issueSession(userId, aal, sessionId = randomUUID()) {
  const now = Math.floor(Date.now() / 1000);
  const access = [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({ sub: userId, aal, amr: [{ method: aal === "aal2" ? "totp" : "password", timestamp: now }], role: "authenticated", session_id: sessionId, iat: now, exp: now + 3600 }),
    randomBytes(16).toString("base64url"),
  ].join(".");
  const refresh = randomBytes(16).toString("hex");
  const info = { userId, aal, sessionId };
  sessions.set(access, info);
  sessions.set(refresh, info);
  return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: userJson(userId) };
}

function bearer(req) {
  const h = req.headers.authorization ?? "";
  return sessions.get(h.replace(/^Bearer\s+/i, "")) ?? null;
}

function authError(res, status, code, message) {
  return send(res, status, { code: status, error_code: code, msg: message, message });
}

async function handleAuth(req, res, url) {
  const p = url.pathname.replace(/^\/auth\/v1/, "");
  const isServiceRole = (req.headers.apikey ?? "") === process.env.STUB_SERVICE_ROLE_KEY;

  if (p === "/token" && req.method === "POST") {
    const body = (await readBody(req)) ?? {};
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = AUTH_USERS.find((x) => x.email === body.email);
      if (!u || body.password !== STAFF_PASSWORD) return authError(res, 400, "invalid_credentials", "Invalid login credentials");
      return send(res, 200, issueSession(u.id, "aal1"));
    }
    if (grant === "refresh_token") {
      const s = sessions.get(body.refresh_token);
      if (!s) return authError(res, 400, "refresh_token_not_found", "Invalid Refresh Token");
      return send(res, 200, issueSession(s.userId, s.aal, s.sessionId));
    }
    return authError(res, 400, "unsupported_grant_type", "unsupported grant");
  }

  if (p === "/logout" && req.method === "POST") {
    const s = bearer(req);
    if (s) for (const [k, v] of sessions) if (v.sessionId === s.sessionId) sessions.delete(k);
    res.writeHead(204, CORS);
    return res.end();
  }

  if (p === "/user" && req.method === "GET") {
    const s = bearer(req);
    if (!s) return authError(res, 401, "bad_jwt", "invalid JWT");
    return send(res, 200, userJson(s.userId));
  }

  // 管理者API(service role キー)
  const adminMatch = p.match(/^\/admin\/users\/([^/]+)\/factors(?:\/([^/]+))?$/);
  if (adminMatch) {
    if (!isServiceRole) return authError(res, 403, "not_admin", "User not allowed");
    const [, userId, factorId] = adminMatch;
    if (req.method === "GET") return send(res, 200, userJson(userId).factors);
    if (req.method === "DELETE") {
      const f = factors.find((x) => x.id === factorId && x.user_id === userId);
      factors = factors.filter((x) => x !== f);
      return send(res, 200, { id: factorId });
    }
  }

  // 本人による2段階認証の操作
  const s = bearer(req);
  if (p.startsWith("/factors") && !s) return authError(res, 401, "bad_jwt", "invalid JWT");
  if (p === "/factors" && req.method === "POST") {
    const secret = base32Encode(randomBytes(20));
    const f = { id: randomUUID(), user_id: s.userId, factor_type: "totp", status: "unverified", secret, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    factors.push(f);
    const uri = `otpauth://totp/PUZZLIAR:${encodeURIComponent(userJson(s.userId).email)}?secret=${secret}&issuer=PUZZLIAR`;
    const qr = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>`;
    return send(res, 200, { id: f.id, type: "totp", friendly_name: "", totp: { qr_code: qr, secret, uri } });
  }
  const fm = p.match(/^\/factors\/([^/]+)(\/challenge|\/verify)?$/);
  if (fm) {
    const f = factors.find((x) => x.id === fm[1] && x.user_id === s.userId);
    if (!f) return authError(res, 404, "mfa_factor_not_found", "Factor not found");
    if (fm[2] === "/challenge") {
      return send(res, 200, { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (fm[2] === "/verify") {
      const body = (await readBody(req)) ?? {};
      if (!verifyTotp(f.secret, String(body.code ?? ""))) return authError(res, 422, "mfa_verification_failed", "Invalid TOTP code entered");
      f.status = "verified";
      f.updated_at = new Date().toISOString();
      return send(res, 200, issueSession(s.userId, "aal2", s.sessionId));
    }
    if (req.method === "DELETE") {
      if (f.status === "verified" && s.aal !== "aal2") return authError(res, 422, "insufficient_aal", "AAL2 required");
      factors = factors.filter((x) => x !== f);
      return send(res, 200, { id: f.id });
    }
  }
  return authError(res, 404, "not_found", `auth stub: unsupported ${req.method} ${p}`);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const params = url.searchParams;

    if (req.method === "OPTIONS") {
      res.writeHead(204, CORS);
      return res.end();
    }
    if (url.pathname.startsWith("/auth/v1/")) return await handleAuth(req, res, url);

    if (url.pathname === "/__test/state") return send(res, 200, { ...db, __auth_factors: factors });
    if (url.pathname === "/__test/reset" && req.method === "POST") {
      reset();
      return send(res, 200, { ok: true });
    }

    const rpcMatch = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
    if (rpcMatch) return send(res, 200, rpc(rpcMatch[1], (await readBody(req)) ?? {}));

    const m = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
    if (!m) return send(res, 404, { message: `not found: ${url.pathname}` });
    const table = m[1];
    if (!db[table]) db[table] = [];
    const prefer = req.headers.prefer ?? "";
    const wantsRepresentation = prefer.includes("return=representation");

    switch (req.method) {
      case "HEAD":
      case "GET": {
        const rows = applyOrderLimit(embed(filterRows(table, params), params.get("select")), params);
        if (req.method === "HEAD") {
          res.writeHead(200, { "Content-Range": `*/${rows.length}` });
          return res.end();
        }
        return respondRows(req, res, rows);
      }
      case "POST": {
        const body = await readBody(req);
        const now = new Date().toISOString();
        const inserted = (Array.isArray(body) ? body : [body]).map((r) => ({
          id: randomUUID(),
          created_at: now,
          ...(DEFAULTS[table]?.() ?? {}),
          ...r,
        }));
        const unique = UNIQUE[table];
        if (unique) {
          for (const [i, row] of inserted.entries()) {
            const clash =
              db[table].some((existing) => unique(row, existing)) ||
              inserted.slice(0, i).some((other) => unique(row, other));
            if (clash) {
              return send(res, 409, { code: "23505", message: `duplicate key value violates unique constraint (${table})` });
            }
          }
        }
        db[table].push(...inserted);
        return wantsRepresentation ? respondRows(req, res, embed(inserted, params.get("select")), 201) : send(res, 201);
      }
      case "PATCH": {
        const patch = await readBody(req);
        const rows = filterRows(table, params);
        for (const r of rows) Object.assign(r, patch);
        return wantsRepresentation ? respondRows(req, res, rows) : send(res, 204);
      }
      case "DELETE": {
        const rows = filterRows(table, params);
        db[table] = db[table].filter((r) => !rows.includes(r));
        return wantsRepresentation ? respondRows(req, res, rows) : send(res, 204);
      }
      default:
        return send(res, 405, { message: "method not allowed" });
    }
  } catch (e) {
    console.error("[supabase-stub]", e);
    return send(res, 500, { message: String(e?.message ?? e) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[supabase-stub] listening on http://127.0.0.1:${PORT}`);
});
