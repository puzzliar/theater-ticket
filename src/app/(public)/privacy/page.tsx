import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_SITE_URL } from "@/lib/app";
import { PRIVACY_VERSION } from "@/lib/core/types";

// プライバシーポリシー(ドラフト。公開前に法務レビューを受けること)。
// ZAGUMIアカウントと全サービス共通。Google API サービスのユーザーデータポリシー(限定的使用)への言及を含む(Google の審査で必須)。
// 正本はブランドのトップ(zagumi.app/privacy)。各サービスのデプロイでも同じ内容を配信し、canonical で正本を示す。

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description: "ZAGUMIアカウントおよび ZAGUMIスケジュール・ZAGUMIシフト・ZAGUMIチケットにおける個人情報の取り扱い",
  ...(BRAND_SITE_URL ? { alternates: { canonical: `${BRAND_SITE_URL}/privacy` } } : {}),
};

const CONTACT_EMAIL = "support@puzzliar.jp";

function Section({ no, title, children }: { no: number; title: string; children: ReactNode }) {
  return (
    <section id={`section-${no}`} className="scroll-mt-20 space-y-3">
      <h2 className="border-l-4 border-accent pl-3 text-lg font-bold">
        {no}. {title}
      </h2>
      <div className="space-y-3 text-fg-2">{children}</div>
    </section>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h3 className="font-semibold text-fg">{title}</h3>
      {children}
    </div>
  );
}

function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1 pl-5 marker:text-dim">{children}</ul>;
}

export default function PrivacyPage() {
  let n = 0;
  return (
    <article className="mx-auto max-w-3xl text-sm leading-relaxed text-fg">
      <header className="space-y-3 border-b border-line pb-6">
        <p className="text-xs font-semibold tracking-widest text-accent-text">ZAGUMI</p>
        <h1 className="text-2xl font-bold sm:text-3xl">プライバシーポリシー</h1>
        <p className="text-xs text-dim">版: {PRIVACY_VERSION}（ドラフト）</p>
        <p className="text-fg-2">
          PUZZLIAR（以下「当社」）は、ZAGUMIアカウントと、ZAGUMIスケジュール・ZAGUMIシフト・ZAGUMIチケットをはじめとする ZAGUMI の各サービス（以下「本サービス」）で取り扱う個人情報を、個人情報の保護に関する法律その他の法令とこのポリシーに従って取り扱います。用語の意味は
          <Link href="/terms" className="text-accent-text underline-offset-2 hover:underline">利用規約</Link>
          と同じです。
        </p>
      </header>

      <div className="mt-8 space-y-10">
        <Section no={++n} title="取得する情報">
          <Sub title="ZAGUMIアカウント・ZAGUMIスケジュール・ZAGUMIシフト">
            <Bullets>
              <li>アカウント情報: メールアドレス、表示名、ログインに使用した外部サービス（Google、LINE）の識別子</li>
              <li>利用情報: 所属する座組、召集・シフト希望への回答、出席記録、登録した空き時間</li>
              <li>LINE 連携時: LINE のユーザー ID（通知の送信と、LINE からの問い合わせへの応答に使用）</li>
              <li>Google カレンダー連携時: Google アカウントのメールアドレス、カレンダーへのアクセストークン（暗号化して保存）、および「予定あり」の時間帯（予定の内容は取得しません）</li>
              <li>プッシュ通知の購読情報</li>
            </Bullets>
          </Sub>
          <Sub title="ZAGUMIチケット（チケットの購入者）">
            <p>チケットの購入にアカウントは不要です。購入時に次の情報を取得します。</p>
            <Bullets>
              <li>購入者情報: 氏名、メールアドレス</li>
              <li>購入内容: 公演・ステージ、席種・座席・整理番号、枚数、金額、「ご案内キャスト」として選んだ出演者</li>
              <li>取引の記録: 支払いの状況、決済代行事業者が発行する決済の識別子、キャンセル・返金の記録、利用規約とプライバシーポリシーに同意した日時と版</li>
              <li>入場の記録: 会場の受付で QR コードを照合した日時</li>
            </Bullets>
            <p>出演者を通じたゲスト予約では、出演者が入力したゲストの氏名と、オンラインで支払う場合のメールアドレスを、その出演者から取得します。</p>
            <p>クレジットカード番号などの決済情報は、決済代行事業者（Stripe）が直接取得し、当社のサーバーには保存されません。</p>
          </Sub>
          <Sub title="すべてのサービス">
            <Bullets>
              <li>アクセスログ（IP アドレス、ブラウザの種類、アクセス日時など）</li>
              <li>お問い合わせの内容</li>
            </Bullets>
          </Sub>
        </Section>

        <Section no={++n} title="利用目的">
          <Sub title="ZAGUMIアカウント・ZAGUMIスケジュール・ZAGUMIシフト">
            <Bullets>
              <li>本サービスの提供（予定の表示、召集・出欠の管理、通知の送信）</li>
              <li>所属する座組の管理者への参加可否判定の提示（判定結果のみ。予定の内容や他の座組の名称は提示しません）</li>
              <li>同意をいただいた場合に限り、ZAGUMI の他のサービス（チケット・物販・精算など）のご案内</li>
            </Bullets>
          </Sub>
          <Sub title="ZAGUMIチケット">
            <Bullets>
              <li>チケットの販売、座席・整理番号の割り当て、決済、発券</li>
              <li>購入完了のお知らせ、チケット（QR コード）ページの URL と開演前のご案内のメール送信</li>
              <li>会場の受付での本人確認と入場の照合</li>
              <li>キャンセル・払い戻し、公演の中止や変更のご連絡</li>
              <li>主催者による公演の運営と、出演者ごとの販売実績の集計（出演者への報酬の計算を含みます）</li>
              <li>転売などの不正な購入の防止</li>
            </Bullets>
            <p>当社は、チケット購入者の情報を、ZAGUMI の他のサービスや他の公演の宣伝に使いません。</p>
          </Sub>
          <Sub title="すべてのサービス">
            <Bullets>
              <li>不正利用の防止、お問い合わせへの対応、障害の調査、サービスの改善</li>
            </Bullets>
          </Sub>
        </Section>

        <Section no={++n} title="チケット購入者の情報を見られる人">
          <p>チケット購入者の情報は、公演の運営に必要な範囲で、次の方が閲覧できます。他の公演の主催者や、購入と関係のない出演者には表示されません。</p>
          <dl className="divide-y divide-line border-y border-line">
            {[
              ["その公演の主催者", "氏名、メールアドレス、購入内容、取引と入場の記録（一覧表として書き出せます）"],
              ["「ご案内キャスト」に選ばれた出演者", "その出演者の扱いとなった購入者の氏名と購入内容（メールアドレスは表示しません）"],
              ["主催者が指定した受付スタッフ", "受付を担当するステージの購入者の氏名、支払いの状況、入場の状況"],
            ].map(([who, what]) => (
              <div key={who} className="grid gap-1 py-2.5 sm:grid-cols-[15rem_1fr] sm:gap-4">
                <dt className="font-medium text-fg">{who}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <p>主催者は、チケットの販売者として、受け取った購入者の情報を自らの責任で、公演の運営と購入者への連絡のために取り扱います。</p>
        </Section>

        <Section no={++n} title="Google ユーザーデータの取り扱い">
          <p>本サービスによる Google API から取得した情報の使用は、限定的使用の要件を含む Google API サービスのユーザーデータに関するポリシーに準拠します。カレンダーへのアクセスは、稽古・本番の予定の登録・更新・削除と、空き時間判定のための「予定あり」時間帯の取得にのみ使用し、それ以外の目的で使用したり第三者に提供したりしません。連携はいつでも解除でき、解除時に本サービスが登録した予定は削除され、トークンは失効させます。</p>
        </Section>

        <Section no={++n} title="第三者への提供・委託">
          <p>次の場合を除き、本人の同意なく個人情報を第三者に提供しません。</p>
          <Bullets>
            <li>法令に基づく場合</li>
            <li>チケットの購入時に同意をいただいたうえで、その公演の主催者に購入者の情報を提供する場合（「チケット購入者の情報を見られる人」に記載の範囲）</li>
          </Bullets>
          <p>本サービスの提供のため、次の事業者に個人情報の取り扱いを委託します。</p>
          <Bullets>
            <li>データの保管・配信: Supabase、Vercel</li>
            <li>決済・返金: Stripe</li>
            <li>メールの送信: Resend</li>
            <li>通知・ログイン連携: LINE、Google</li>
          </Bullets>
          <p>委託先には、米国など日本国外の事業者が含まれます。当社は、委託先が個人情報保護法の定める基準に適合する体制を整えていることを確認し、必要かつ適切な監督を行います。委託先の所在国の名称などの情報は、ご請求に応じてお知らせします。</p>
        </Section>

        <Section no={++n} title="保存期間と削除">
          <Bullets>
            <li>ZAGUMIアカウントの個人データは退会時に削除し、座組の記録上は「退会済みユーザー」として匿名化します。連携情報は連携の解除時に削除します。</li>
            <li>チケットの取引の記録（購入内容、決済・返金、入場）は、法令上の保存義務と主催者との精算に必要な期間保存し、その後削除または個人を識別できない形に加工します。</li>
            <li>アクセスログは、不正利用の調査に必要な期間保存した後に削除します。</li>
          </Bullets>
        </Section>

        <Section no={++n} title="安全管理">
          <p>通信の暗号化、データベースの行レベルアクセス制御（主催者・出演者・受付スタッフごとに閲覧できる範囲を制限）、外部サービスのトークンの暗号化保存、操作の記録などの措置を講じます。</p>
        </Section>

        <Section no={++n} title="開示・訂正・削除などのご請求">
          <p>ご本人から、保有個人データの開示、訂正、利用停止、削除などのご請求があった場合は、ご本人であることを確認したうえで、法令に従い遅滞なく対応します。ZAGUMIアカウントのデータは、設定画面から書き出し・削除することもできます。</p>
          <p>チケットの購入者の情報のうち、主催者に提供した情報については、主催者にもご請求いただけます。</p>
        </Section>

        <Section no={++n} title="ポリシーの変更">
          <p>当社はこのポリシーを変更することがあります。重要な変更は本サービス上で告知し、必要に応じて改めて同意をお願いします。</p>
        </Section>
      </div>

      <section className="mt-12 space-y-2 rounded-xl border border-line bg-surface p-5 shadow-card">
        <h2 className="font-semibold">運営者・お問い合わせ先</h2>
        <dl className="grid gap-x-4 gap-y-1 text-fg-2 sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted">運営者</dt>
          <dd>PUZZLIAR</dd>
          <dt className="text-muted">お問い合わせ</dt>
          <dd>
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-accent-text underline-offset-2 hover:underline">{CONTACT_EMAIL}</a>
          </dd>
        </dl>
      </section>
    </article>
  );
}
