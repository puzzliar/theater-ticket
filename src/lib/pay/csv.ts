import { NextResponse } from "next/server";

// CSV 出力の共通部品。Excel で開けるよう BOM 付き UTF-8。
// 先頭が = + - @ の値は数式として解釈されないよう ' を前置する(CSV インジェクション対策。数値はそのまま)
export function csvRow(cols: unknown[]): string {
  return cols
    .map((v) => {
      let s = String(v ?? "");
      if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    })
    .join(",");
}

export function csvResponse(lines: string[], filename: string): NextResponse {
  return new NextResponse("﻿" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
