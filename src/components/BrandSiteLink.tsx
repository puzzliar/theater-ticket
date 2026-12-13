import { BRAND_HOME_URL } from "@/lib/app";

// 各サービスのトップページの末尾に置く、ブランドのトップ(zagumi.app)への入口。
// サービス同士は相互リンクしないが、ブランドのトップへは全サービスからリンクする
export default function BrandSiteLink({ className = "" }: { className?: string }) {
  const host = BRAND_HOME_URL.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return (
    <p className={`text-center text-xs text-dim ${className}`}>
      ZAGUMI は小劇場・イマーシブ公演のための座組の道具箱です。ほかのサービスは{" "}
      <a href={BRAND_HOME_URL} className="font-medium text-fg-2 underline underline-offset-2 hover:text-fg">
        {host}
      </a>
      {" "}から
    </p>
  );
}
