// ZAGUMI ブランドトップ(zagumi.app)の LP 用イラスト生成。
// リポジトリ直下で `node docs/lp-gen.mjs` を実行すると public/brand/lp/ を書き換える。
// ロゴと同じく座標から生成しているので、色や配置を変えるときはこのスクリプトの数値を変えて作り直す。
// 色は docs/brand.md の 3 色(墨・琥珀・紙)と、アプリ UI のトークン(globals.css の @theme)だけを使う。
// 文字は入れない(<img> で読み込むと Web フォントが効かないため)。見出し・ラベルはページ側の HTML に置く。
import fs from "node:fs";

const INK = "#23221F";
const AMBER = "#F5A524";
const AMBER_TEXT = "#A35F00";
const AMBER_SOFT = "#FFF1D6";
const PAPER = "#FFFFFF";
const BG = "#F7F6F3";
const SURFACE2 = "#F3F2EE";
const SURFACE3 = "#E9E7E1";
const LINE = "#E6E4DE";
const LINE_STRONG = "#CFCCC4";
const MUTED = "#6F6C66";
const DIM = "#9C9890";

const OUT = "public/brand/lp";
fs.mkdirSync(OUT, { recursive: true });

const f = (n) => Number(n.toFixed(2));

const defs = `<defs>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="6" stdDeviation="9" flood-color="${INK}" flood-opacity="0.09"/>
    </filter>
  </defs>`;

function svg(w, h, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">
  ${defs}
  ${body}
</svg>
`;
}

// ---- 部品 ----
const card = (x, y, w, h, r = 14, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${PAPER}" stroke="${LINE}" filter="url(#sh)" ${extra}/>`;
const bar = (x, y, w, h = 6, fill = SURFACE3, r = h / 2) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${h}" rx="${r}" fill="${fill}"/>`;
const dot = (x, y, r, fill) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}"/>`;
// 人のアイコン(頭と肩)
function person(x, y, s, fill) {
  const hr = 7 * s, bw = 13 * s, bh = 10 * s;
  return `<g fill="${fill}"><circle cx="${f(x)}" cy="${f(y - 7 * s)}" r="${f(hr)}"/><path d="M${f(x - bw)} ${f(y + 13 * s)} a${f(bw)} ${f(bh + 2 * s)} 0 0 1 ${f(bw * 2)} 0 Z"/></g>`;
}
// ○ × △(空き状況)
const maru = (x, y, r = 6) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="none" stroke="${AMBER}" stroke-width="2.6"/>`;
const batsu = (x, y, r = 5) => `<path d="M${f(x - r)} ${f(y - r)} L${f(x + r)} ${f(y + r)} M${f(x + r)} ${f(y - r)} L${f(x - r)} ${f(y + r)}" stroke="${DIM}" stroke-width="2.6" stroke-linecap="round"/>`;
const sankaku = (x, y, r = 6) => `<path d="M${f(x)} ${f(y - r)} L${f(x + r * 0.95)} ${f(y + r * 0.7)} L${f(x - r * 0.95)} ${f(y + r * 0.7)} Z" fill="none" stroke="${MUTED}" stroke-width="2.4" stroke-linejoin="round"/>`;
const mark3 = (k, x, y, r) => (k === "o" ? maru(x, y, r) : k === "x" ? batsu(x, y, r - 1) : sankaku(x, y, r));
// QR 風のブロック(固定パターン)
function qr(x, y, s) {
  const pat = ["1110101", "1010010", "1110111", "0001010", "1011101", "0100110", "1101011"];
  let out = "";
  pat.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === "1") out += `<rect x="${f(x + i * s)}" y="${f(y + j * s)}" width="${s}" height="${s}" fill="${INK}"/>`;
  }));
  return out;
}

// ---- ヒーロー: 円になって座る座組(8 人)と、それを支える 4 つの道具 ----
function hero() {
  const W = 640, H = 540, cx = 320, cy = 272, R = 118;
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = ((-90 + i * 45) * Math.PI) / 180;
    pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  const z = [pts[7], pts[1], pts[5], pts[3]];
  let b = "";
  // 床(舞台を上から見た円)
  b += `<circle cx="${cx}" cy="${cy}" r="196" fill="${AMBER_SOFT}" opacity="0.55"/>`;
  b += `<circle cx="${cx}" cy="${cy}" r="158" fill="${PAPER}" opacity="0.7"/>`;
  b += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${AMBER}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="3 9" stroke-linecap="round"/>`;
  // 道具へのつながり(点線)
  const links = [[pts[7], [150, 150]], [pts[1], [470, 120]], [pts[5], [170, 410]], [pts[3], [470, 400]]];
  for (const [p, q] of links) b += `<path d="M${f(p[0])} ${f(p[1])} L${q[0]} ${q[1]}" stroke="${LINE_STRONG}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  // Z(人と人をつなぐ線)
  b += `<path d="M${z.map((p) => `${f(p[0])} ${f(p[1])}`).join(" L")}" fill="none" stroke="${INK}" stroke-opacity="0.1" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`;
  // 中央のスポットライト
  b += `<circle cx="${cx}" cy="${cy}" r="30" fill="${AMBER}" opacity="0.16"/>`;
  b += `<circle cx="${cx}" cy="${cy}" r="9" fill="${AMBER}"/>`;
  // 8 人。真上(あなた)だけ琥珀
  pts.forEach((p, i) => {
    b += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="25" fill="${PAPER}" stroke="${i === 0 ? AMBER : LINE}" stroke-width="${i === 0 ? 3 : 1.5}" filter="url(#sh)"/>`;
    b += person(p[0], p[1] - 1, 0.95, i === 0 ? AMBER : INK);
  });

  // 左上: 予定表(○×△)
  {
    const x = 28, y = 52, w = 196, h = 132;
    b += card(x, y, w, h);
    b += bar(x + 16, y + 16, 64, 8, INK, 4) + bar(x + 86, y + 16, 34, 8, SURFACE3, 4);
    const rows = [["o", "o", "x", "o", "t"], ["o", "t", "o", "o", "o"], ["x", "o", "o", "t", "o"]];
    rows.forEach((r, j) => {
      const ry = y + 50 + j * 27;
      b += dot(x + 26, ry, 9, j === 0 ? AMBER : SURFACE3);
      r.forEach((k, i) => (b += mark3(k, x + 58 + i * 28, ry, 6.5)));
    });
  }
  // 右上: チケット(QR つき)
  {
    const x = 446, y = 36, w = 170, h = 100;
    const notch = 9;
    b += `<path d="M${x + 14} ${y} H${x + 112 - notch} a${notch} ${notch} 0 0 0 ${notch * 2} 0 H${x + w - 14} a14 14 0 0 1 14 14 V${y + h - 14} a14 14 0 0 1 -14 14 H${x + 112 + notch} a${notch} ${notch} 0 0 0 ${-notch * 2} 0 H${x + 14} a14 14 0 0 1 -14 -14 V${y + 14} a14 14 0 0 1 14 -14 Z" fill="${PAPER}" stroke="${LINE}" filter="url(#sh)"/>`;
    b += `<path d="M${x + 112} ${y + 16} V${y + h - 16}" stroke="${LINE_STRONG}" stroke-width="2" stroke-dasharray="3 5"/>`;
    b += bar(x + 16, y + 20, 34, 8, AMBER, 4) + bar(x + 16, y + 40, 78, 7) + bar(x + 16, y + 56, 60, 7) + bar(x + 16, y + 74, 44, 7);
    b += qr(x + 124, y + 29, 5.6);
  }
  // 左下: シフト表(回 × 役割)
  {
    const x = 22, y = 376, w = 214, h = 136;
    b += card(x, y, w, h);
    b += bar(x + 16, y + 16, 54, 8, INK, 4);
    const grid = [["a", "i", "i"], ["i", "a", "i"], ["i", "i", "e"], ["a", "i", "i"]];
    grid.forEach((r, j) => {
      const ry = y + 38 + j * 23;
      b += bar(x + 16, ry + 6, 30, 7);
      r.forEach((k, i) => {
        const cx2 = x + 60 + i * 48;
        if (k === "e") b += `<rect x="${cx2}" y="${ry}" width="40" height="19" rx="6" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-dasharray="3 3"/>`;
        else b += `<rect x="${cx2}" y="${ry}" width="40" height="19" rx="6" fill="${k === "a" ? AMBER_SOFT : SURFACE2}"/>` + dot(cx2 + 11, ry + 9.5, 5.5, k === "a" ? AMBER : INK) + bar(cx2 + 20, ry + 7, 14, 5, k === "a" ? "#F3D7A4" : SURFACE3);
      });
    });
  }
  // 右下: 精算書
  {
    const x = 432, y = 344, w = 184, h = 164;
    b += card(x, y, w, h);
    b += bar(x + 18, y + 18, 70, 8, INK, 4);
    [0, 1, 2, 3].forEach((j) => {
      const ry = y + 44 + j * 20;
      b += bar(x + 18, ry, 62 - (j % 2) * 14, 6) + bar(x + w - 18 - 40, ry, 40, 6, j === 2 ? "#F3C9C0" : SURFACE3);
    });
    b += `<path d="M${x + 18} ${y + 126} H${x + w - 18}" stroke="${LINE}" stroke-width="1.5"/>`;
    b += bar(x + 18, y + 138, 44, 8, MUTED, 4);
    b += `<rect x="${x + w - 18 - 66}" y="${y + 132}" width="66" height="20" rx="6" fill="${AMBER}"/>`;
    b += bar(x + w - 18 - 56, y + 139, 46, 6, PAPER);
  }
  // 小さな光
  for (const [x, y, r] of [[262, 40, 4], [580, 190, 3], [60, 300, 3.5], [300, 512, 3], [380, 30, 2.5]]) b += dot(x, y, r, AMBER);
  return svg(W, H, b, "円になって座る座組と、予定表・チケット・シフト表・精算書のイラスト");
}

// ---- サービスごとの画面イメージ(400 x 240) ----
const VW = 400, VH = 240;
function frame(inner) {
  // 背景は外側の HTML のカードで敷くので、ここではウィンドウ風の白い画面だけを描く
  let b = `<rect x="28" y="22" width="${VW - 56}" height="${VH}" rx="16" fill="${PAPER}" stroke="${LINE}" filter="url(#sh)"/>`;
  b += dot(48, 42, 4, SURFACE3) + dot(62, 42, 4, SURFACE3) + dot(76, 42, 4, SURFACE3);
  b += `<path d="M28 58 H${VW - 28}" stroke="${LINE}"/>`;
  return b + inner;
}

function vSchedule() {
  let b = "";
  // 週カレンダー
  const days = 5, x0 = 48, y0 = 74, cw = 46;
  for (let i = 0; i < days; i++) {
    b += bar(x0 + i * cw + 8, y0, 22, 6, i === 2 ? AMBER : SURFACE3);
    b += `<rect x="${x0 + i * cw}" y="${y0 + 14}" width="${cw - 6}" height="118" rx="8" fill="${i === 2 ? AMBER_SOFT : BG}"/>`;
  }
  const chips = [[0, 26, 30, INK], [1, 50, 36, AMBER], [2, 20, 44, AMBER], [3, 60, 30, INK], [4, 34, 50, AMBER], [2, 74, 28, INK]];
  for (const [d, top, h, c] of chips) {
    b += `<rect x="${x0 + d * cw + 4}" y="${y0 + 14 + top}" width="${cw - 14}" height="${h}" rx="6" fill="${c}" opacity="${c === INK ? 0.85 : 1}"/>`;
    b += bar(x0 + d * cw + 9, y0 + 14 + top + 7, cw - 26, 4, c === INK ? "#55534E" : "#FBD38A");
  }
  // 出欠(○×△)
  const px = 290;
  b += `<rect x="${px - 8}" y="${y0 - 4}" width="82" height="140" rx="10" fill="${PAPER}" stroke="${LINE}"/>`;
  [["o", AMBER], ["o", INK], ["t", INK], ["x", INK], ["o", INK]].forEach(([k, c], j) => {
    const ry = y0 + 14 + j * 25;
    b += dot(px + 8, ry, 8, j === 0 ? AMBER : SURFACE3) + bar(px + 22, ry - 3, 22, 6) + mark3(k, px + 58, ry, 6);
    void c;
  });
  return svg(VW, VH, frame(b), "週の予定と出欠の ○×△ が並ぶ画面イメージ");
}

function vShift() {
  let b = "";
  const x0 = 48, y0 = 74, rows = 5, cols = 4, cw = 62, rh = 25;
  for (let i = 0; i < cols; i++) b += bar(x0 + 54 + i * cw + 10, y0, 34, 6, i === 1 ? AMBER : SURFACE3);
  const fill = [
    "aiie", "iaia", "iiai", "aiii", "iaie",
  ];
  for (let j = 0; j < rows; j++) {
    const ry = y0 + 14 + j * rh;
    b += bar(x0, ry + 8, 40, 6, j === 2 ? INK : SURFACE3);
    for (let i = 0; i < cols; i++) {
      const k = fill[j][i];
      const cx = x0 + 54 + i * cw;
      if (k === "e") {
        b += `<rect x="${cx}" y="${ry}" width="${cw - 8}" height="${rh - 5}" rx="6" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-dasharray="3 3"/>`;
        b += `<path d="M${cx + (cw - 8) / 2 - 5} ${ry + 10} h10 M${cx + (cw - 8) / 2} ${ry + 5} v10" stroke="${AMBER_TEXT}" stroke-width="2" stroke-linecap="round"/>`;
      } else {
        b += `<rect x="${cx}" y="${ry}" width="${cw - 8}" height="${rh - 5}" rx="6" fill="${k === "a" ? AMBER_SOFT : SURFACE2}"/>`;
        b += dot(cx + 11, ry + 10, 5.5, k === "a" ? AMBER : INK) + bar(cx + 21, ry + 7.5, 22, 5, k === "a" ? "#F3D7A4" : SURFACE3);
      }
    }
  }
  return svg(VW, VH, frame(b), "回と役割の表に担当者が割り当てられた画面イメージ");
}

function vTicket() {
  let b = "";
  // 舞台
  b += `<rect x="84" y="72" width="214" height="12" rx="6" fill="${INK}"/>`;
  // 指定席(前方)
  const sold = new Set(["0-2", "0-3", "0-6", "1-1", "1-4", "1-5", "1-8", "0-7"]);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 10; i++) {
      const x = 90 + i * 20 + (i >= 5 ? 6 : 0), y = 96 + j * 22;
      const s = sold.has(`${j}-${i}`);
      b += `<rect x="${x}" y="${y}" width="16" height="16" rx="4" fill="${s ? AMBER : PAPER}" stroke="${s ? AMBER : LINE_STRONG}" stroke-width="1.5"/>`;
    }
  }
  // 自由席(後方)
  b += `<rect x="84" y="150" width="204" height="54" rx="10" fill="${BG}" stroke="${LINE}" stroke-dasharray="4 4"/>`;
  b += bar(100, 166, 172, 10, SURFACE3, 5) + bar(100, 166, 112, 10, AMBER, 5);
  b += bar(100, 186, 54, 6) + bar(232, 186, 40, 6);
  // QR チケット
  b += `<rect x="300" y="112" width="72" height="98" rx="10" fill="${PAPER}" stroke="${LINE}" filter="url(#sh)"/>`;
  b += qr(312, 124, 6.8);
  b += bar(312, 182, 46, 6, AMBER) + bar(312, 194, 32, 5);
  return svg(VW, VH, frame(b), "前方の指定席と後方の自由席が並ぶ座席図と QR チケットの画面イメージ");
}

function vGoods() {
  let b = "";
  // トートバッグ
  b += `<path d="M70 108 a20 20 0 0 1 40 0" fill="none" stroke="${INK}" stroke-width="4"/>`;
  b += `<rect x="58" y="106" width="64" height="74" rx="8" fill="${AMBER_SOFT}" stroke="${AMBER}" stroke-width="2"/>`;
  b += `<circle cx="90" cy="142" r="11" fill="none" stroke="${AMBER}" stroke-width="3"/>`;
  // T シャツ
  b += `<path d="M146 96 l18 -10 h20 a10 8 0 0 0 20 0 h0 l18 10 l14 20 l-16 10 l-8 -8 v64 h-56 v-64 l-8 8 l-16 -10 Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
  b += bar(176, 126, 36, 6, AMBER);
  // 売上(キャストごとの棒)
  const vals = [70, 46, 92, 58];
  vals.forEach((v, i) => {
    const x = 270 + i * 22;
    b += `<rect x="${x}" y="${190 - v}" width="14" height="${v}" rx="4" fill="${i === 2 ? AMBER : SURFACE3}"/>`;
    b += dot(x + 7, 202, 5, i === 2 ? AMBER : INK);
  });
  b += `<path d="M262 190 H362" stroke="${LINE_STRONG}" stroke-width="1.5"/>`;
  return svg(VW, VH, frame(b), "公演グッズとキャストごとの売上の画面イメージ");
}

function vPay() {
  let b = "";
  b += `<rect x="96" y="70" width="208" height="150" rx="10" fill="${PAPER}" stroke="${LINE}" filter="url(#sh)"/>`;
  b += dot(122, 94, 10, AMBER) + bar(140, 88, 70, 7, INK) + bar(140, 100, 46, 5);
  const lines = [[70, 46, SURFACE3], [54, 40, SURFACE3], [64, 34, "#F3C9C0"], [48, 42, SURFACE3]];
  lines.forEach(([a, c, col], j) => {
    const y = 124 + j * 16;
    b += bar(114, y, a, 6) + bar(286 - c, y, c, 6, col);
  });
  b += `<path d="M114 192 H286" stroke="${LINE}" stroke-width="1.5"/>`;
  b += bar(114, 202, 40, 7, MUTED);
  b += `<rect x="214" y="197" width="72" height="17" rx="6" fill="${AMBER}"/>` + bar(224, 203, 52, 5, PAPER);
  // 完了スタンプ
  b += `<circle cx="300" cy="86" r="22" fill="${AMBER_SOFT}" stroke="${AMBER}" stroke-width="2"/>`;
  b += `<path d="M290 86 l7 7 l13 -14" fill="none" stroke="${AMBER_TEXT}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg(VW, VH, frame(b), "メンバーごとの精算書の画面イメージ");
}

// ---- 主催者モード / 出演者モード ----
function modes() {
  const W = 560, H = 380;
  let b = "";
  const phone = (x, y, inner, accent) => {
    let p = `<rect x="${x}" y="${y}" width="190" height="340" rx="28" fill="${PAPER}" stroke="${accent ? AMBER : LINE}" stroke-width="${accent ? 2.5 : 1.5}" filter="url(#sh)"/>`;
    p += bar(x + 75, y + 14, 40, 6, SURFACE3);
    return p + inner;
  };
  // 主催者: 公演の進み具合
  {
    const x = 40, y = 20;
    let i = bar(x + 20, y + 40, 80, 9, INK, 4) + bar(x + 20, y + 56, 52, 6);
    // ドーナツ
    const cx = x + 95, cy = y + 120, r = 34, c = 2 * Math.PI * r;
    i += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${SURFACE3}" stroke-width="12"/>`;
    i += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${AMBER}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${f(c * 0.68)} ${f(c)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    i += bar(cx - 16, cy - 4, 32, 8, INK, 4);
    [0.9, 0.62, 0.4, 0.75].forEach((v, j) => {
      const ry = y + 182 + j * 30;
      i += bar(x + 20, ry, 46, 6) + bar(x + 20, ry + 12, 150, 7, SURFACE2) + bar(x + 20, ry + 12, 150 * v, 7, j === 1 ? AMBER : INK);
    });
    b += phone(x, y, i, false);
  }
  // 出演者: 自分の予定
  {
    const x = 330, y = 20;
    let i = bar(x + 20, y + 40, 70, 9, INK, 4) + bar(x + 20, y + 56, 40, 6);
    [[AMBER, true], [INK, false], [INK, false], [DIM, false]].forEach(([c, hl], j) => {
      const ry = y + 80 + j * 58;
      i += `<rect x="${x + 16}" y="${ry}" width="158" height="48" rx="10" fill="${hl ? AMBER_SOFT : BG}"/>`;
      i += `<rect x="${x + 16}" y="${ry}" width="5" height="48" rx="2.5" fill="${c}"/>`;
      i += bar(x + 32, ry + 12, 30, 6, c === DIM ? SURFACE3 : c) + bar(x + 32, ry + 28, 90, 6);
      i += mark3(j === 3 ? "t" : "o", x + 156, ry + 24, 6);
    });
    b += phone(x, y, i, true);
  }
  // 切り替えスイッチ
  b += `<rect x="248" y="172" width="64" height="34" rx="17" fill="${INK}"/>`;
  b += dot(295, 189, 12, AMBER);
  b += `<path d="M236 160 C 250 130, 310 130, 324 160" fill="none" stroke="${LINE_STRONG}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>`;
  b += `<path d="M324 218 C 310 248, 250 248, 236 218" fill="none" stroke="${LINE_STRONG}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>`;
  return svg(W, H, b, "主催者モードの画面と出演者モードの画面を切り替えるイラスト");
}

const files = {
  "hero.svg": hero(),
  "service-schedule.svg": vSchedule(),
  "service-shift.svg": vShift(),
  "service-ticket.svg": vTicket(),
  "service-goods.svg": vGoods(),
  "service-pay.svg": vPay(),
  "modes.svg": modes(),
};
for (const [name, body] of Object.entries(files)) fs.writeFileSync(`${OUT}/${name}`, body);
console.log(`wrote ${Object.keys(files).length} files to ${OUT}/`);
