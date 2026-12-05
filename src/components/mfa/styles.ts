export const inputCls =
  "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-center text-lg tracking-[0.5em]";
export const primaryBtnCls =
  "w-full rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50";

// スマホで数字キーボード・ワンタイムコードの自動入力が効くようにする
export const codeInputProps = {
  type: "text",
  inputMode: "numeric",
  autoComplete: "one-time-code",
  pattern: "[0-9]{6}",
  maxLength: 6,
  placeholder: "123456",
  required: true,
} as const;
