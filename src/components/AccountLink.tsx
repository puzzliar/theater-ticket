import Link from "next/link";

// 関係者画面の右上に置く、アカウント設定(2段階認証・ログアウト)への導線
export default function AccountLink() {
  return (
    <Link href="/account/security" className="text-sm text-muted underline hover:text-fg">
      アカウント設定(2段階認証・ログアウト)
    </Link>
  );
}
