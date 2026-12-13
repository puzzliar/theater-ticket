"use client";

// チケット購入・支払い前の利用規約／プライバシーポリシーへの同意チェック。
// 規約は ZAGUMI 共通(/terms)。購入フローの入力を失わないようリンクは新しいタブで開く
export default function TermsConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm text-fg-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
      />
      <span>
        <a href="/terms" target="_blank" rel="noopener" className="text-accent-text underline-offset-2 hover:underline">利用規約</a>
        と
        <a href="/privacy" target="_blank" rel="noopener" className="text-accent-text underline-offset-2 hover:underline">プライバシーポリシー</a>
        に同意します(必須)
      </span>
    </label>
  );
}
