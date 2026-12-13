"use client";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500"
    >
      印刷・PDF保存
    </button>
  );
}
