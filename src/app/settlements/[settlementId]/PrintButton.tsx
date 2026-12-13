"use client";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-lg border border-line-strong px-3 py-1.5 text-sm hover:border-accent/50"
    >
      印刷・PDF保存
    </button>
  );
}
