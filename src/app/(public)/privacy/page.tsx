import type { Metadata } from "next";
import { PRIVACY_VERSION } from "@/lib/core/types";
import { BRAND_SITE_URL } from "@/lib/app";

// ZAGUMI 全サービス共通のプライバシーポリシー。正本は https://zagumi.app/privacy。
// 各サービス(schedule./shift./ticket.)の /privacy も同じ内容を表示する(Google・LINE の審査に各ドメインの URL を登録しているため)。
// 改定したら src/lib/core/types.ts の PRIVACY_VERSION を改定日に上げる。

// 運営者情報。所在地・代表者は個人情報保護法 32 条 1 項により「本人の求めに応じて遅滞なく回答」する形をとっている。
// 掲載する場合は address / representative に文字列を入れる
const OPERATOR = {
  name: "PUZZLIAR",
  address: null as string | null,
  representative: null as string | null,
  email: "support@puzzliar.jp",
};

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description: "ZAGUMI(ZAGUMIアカウント・スケジュール・シフト・チケットほか)における個人情報の取り扱いについて",
  alternates: BRAND_SITE_URL ? { canonical: `${BRAND_SITE_URL}/privacy` } : undefined,
};

function jaDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`s${n}`} className="scroll-mt-20 space-y-3">
      <h2 className="text-lg font-semibold">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-1 font-semibold text-fg-2">{children}</h3>;
}

function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

const PROCESSORS: { name: string; purpose: string; country: string }[] = [
  { name: "Supabase, Inc.", purpose: "データベース・認証・ファイルの保管(保管場所は日本・東京リージョン)", country: "米国" },
  { name: "Vercel Inc.", purpose: "本サービスの配信・サーバー処理", country: "米国" },
  { name: "Stripe, Inc.", purpose: "チケット代金のオンライン決済", country: "米国" },
  { name: "Resend, Inc.", purpose: "メールの送信", country: "米国" },
  { name: "Google LLC", purpose: "Google アカウントでのログイン、Google カレンダー連携", country: "米国" },
  { name: "LINEヤフー株式会社", purpose: "LINE でのログイン、LINE による通知と応答", country: "日本" },
  { name: "各ブラウザのプッシュ通知配信事業者(Google、Apple、Mozilla など)", purpose: "プッシュ通知の配信", country: "米国ほか" },
];

export default function PrivacyPage() {
  const date = jaDate(PRIVACY_VERSION);
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed text-fg">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold">プライバシーポリシー</h1>
        <p className="text-xs text-dim">最終改定日: {date}</p>
        <p>
          {OPERATOR.name}(以下「運営者」といいます)は、「ZAGUMI」の名称で提供するサービス(以下「本サービス」といいます)における利用者の個人情報を、個人情報の保護に関する法律(以下「個人情報保護法」といいます)その他の関係法令に従い、以下のとおり取り扱います。
        </p>
        <p>本サービスには、次のものを含みます。</p>
        <List
          items={[
            <>ZAGUMIアカウント(各サービス共通のアカウント)</>,
            <>ZAGUMIスケジュール(schedule.zagumi.app)</>,
            <>ZAGUMIシフト(shift.zagumi.app)</>,
            <>ZAGUMIチケット(ticket.zagumi.app。予算・経費精算の機能を含みます)</>,
            <>ZAGUMI の Web サイト(zagumi.app)、および今後 ZAGUMI の名称で提供するサービス</>,
          ]}
        />
      </header>

      <Section n={1} title="運営者">
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4">
          <dt className="text-muted">名称</dt>
          <dd>{OPERATOR.name}</dd>
          <dt className="text-muted">所在地</dt>
          <dd>{OPERATOR.address ?? "ご請求があれば遅滞なくお知らせします"}</dd>
          <dt className="text-muted">代表者</dt>
          <dd>{OPERATOR.representative ?? "ご請求があれば遅滞なくお知らせします"}</dd>
          <dt className="text-muted">お問い合わせ</dt>
          <dd>
            <a href={`mailto:${OPERATOR.email}`} className="text-accent-text hover:underline">
              {OPERATOR.email}
            </a>
          </dd>
        </dl>
      </Section>

      <Section n={2} title="取得する情報">
        <p>運営者は、本サービスの提供にあたり、次の情報を取得します。</p>

        <H3>(1) ZAGUMIアカウント</H3>
        <List
          items={[
            "メールアドレス、表示名、主な関わり方(出演・スタッフ・演出・主催など)",
            "ログインに使用した外部サービス(Google、LINE)のアカウント識別子",
            "利用規約・本ポリシーへの同意、および ZAGUMI の他のサービスのご案内への同意の記録",
          ]}
        />

        <H3>(2) ZAGUMIスケジュール・ZAGUMIシフト</H3>
        <List
          items={[
            "所属する団体(座組)と役割、参加する公演",
            "稽古・本番などの予定、召集やシフト希望への回答、出欠の記録、代役の募集と応募",
            "登録した空き時間、空き状況の共有リンクの設定",
            "公式サイト機能を使う場合: ハンドル名、肩書き、自己紹介、写真、外部リンク、出演予定",
          ]}
        />

        <H3>(3) 外部サービスとの連携(利用者が連携を設定した場合)</H3>
        <List
          items={[
            "LINE: LINE のユーザー ID、および本サービスの LINE アカウントに送信されたメッセージ(問い合わせへの応答に使用します)",
            "Google カレンダー: Google アカウントのメールアドレス、カレンダーへのアクセストークン(暗号化して保存します)、空き時間の判定に必要な「予定あり」の時間帯(予定の件名・場所・参加者などの内容は取得しません)",
            "カレンダー購読(iCal): 購読用 URL の識別子",
          ]}
        />

        <H3>(4) ZAGUMIチケット</H3>
        <List
          items={[
            "購入者の氏名、メールアドレス",
            "購入内容(公演・ステージ・席種・座席・枚数・「扱い」として選択したキャスト)、決済の状況、キャンセル・返金の記録",
            "チケットの分配を受けた方の氏名、来場(チェックイン)の記録",
            "キャストが起票するゲスト予約の、来場者の氏名・支払方法・メモ",
          ]}
        />
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-fg-2">
          クレジットカード番号などの決済情報は、決済代行会社の Stripe が直接取得・管理します。運営者はカード番号を取得・保存しません。
        </p>

        <H3>(5) 予算・経費精算(主催者・キャスト・スタッフ向けの機能)</H3>
        <List
          items={["経費を申請した方の氏名、経費の内容・金額・支払先・支出日", "添付された領収書の画像・ファイル", "承認・却下・精算の記録"]}
        />

        <H3>(6) 自動的に取得する情報</H3>
        <List
          items={[
            "アクセスログ(IP アドレス、ブラウザの種類、アクセス日時、閲覧したページなど)",
            "Cookie(ログイン状態の維持、表示モードの記憶などに使用します)",
            "プッシュ通知を許可した場合: 端末ごとの通知の宛先情報とブラウザの種類",
          ]}
        />
        <p>本サービスは、広告配信のためのトラッキングや、第三者の行動解析ツールを使用していません。</p>
      </Section>

      <Section n={3} title="利用目的">
        <p>取得した情報は、次の目的の範囲内で利用します。</p>
        <List
          items={[
            "本サービスの提供(アカウントの認証、予定・シフトの表示と共有、召集・出欠の管理、通知の送信、カレンダーとの同期)",
            "チケットの販売・予約・決済、電子チケットの発行と送付、開演前のご案内、受付での照合、キャンセル・返金の処理",
            "キャストごとの「扱い」売上の集計、およびギャランティ(出演料)の算定",
            "公演の予算管理、経費の申請・承認・精算",
            "お問い合わせへの対応、重要なお知らせ(規約の改定、障害など)の連絡",
            "不正利用の防止、セキュリティの確保",
            "本サービスの維持・改善(個人を特定しない形での利用状況の分析を含みます)",
            "ご同意をいただいた場合に限り、ZAGUMI の他のサービスのご案内",
          ]}
        />
      </Section>

      <Section n={4} title="サービス内での共有">
        <p>本サービスは、団体や公演の関係者で情報を共有して使う仕組みです。各機能では、次の範囲で情報が表示されます。</p>
        <List
          items={[
            <>
              <strong>団体の管理者・メンバー</strong>: 所属する団体内で、表示名、召集への回答、出欠、シフト、代役の募集・応募が共有されます。団体の間でデータは共有されません。
            </>,
            <>
              <strong>空き時間</strong>: 所属するすべての団体の管理者に対して、予定ごとの「参加可/不可/他現場/未回答」という判定結果のみが表示されます。予定の内容や他の団体の名称は表示されません。
            </>,
            <>
              <strong>チケットの購入者情報</strong>: 購入者の氏名・購入内容・決済状況・来場状況は、その公演の主催者に提供されます。また、「扱い」として選択したキャストには購入者の氏名・購入額・決済状況が、受付スタッフには当日の照合に必要な氏名・来場状況が表示されます。
            </>,
            <>
              <strong>経費精算</strong>: 申請の内容と領収書は、その公演の主催者(管理者)に表示されます。
            </>,
            <>
              <strong>利用者が公開したもの</strong>: 空き状況の共有リンクはリンクを知っている人に、公開設定にした公式サイトは誰にでも閲覧できる状態になります。いずれも利用者がいつでも停止できます。
            </>,
          ]}
        />
        <p>
          公演の主催者は、提供を受けた購入者情報を、公演の運営と購入者への連絡のために利用します。主催者が本サービスの外で独自に取得・利用する情報の取り扱いは、各主催者の方針によります。
        </p>
      </Section>

      <Section n={5} title="Google ユーザーデータの取り扱い">
        <p>
          本サービスによる Google API から取得した情報の使用および他のアプリへの転送は、限定的使用の要件を含む{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-text hover:underline"
          >
            Google API サービスのユーザーデータに関するポリシー
          </a>
          に準拠します。
        </p>
        <List
          items={[
            "Google カレンダーへのアクセスは、稽古・本番の予定の登録・更新・削除と、空き時間の判定のための「予定あり」の時間帯の取得にのみ使用します。",
            "取得した情報を広告に使用したり、第三者に販売・提供したりしません。運営者の担当者が内容を閲覧するのは、利用者の同意がある場合、セキュリティ上必要な場合、または法令に基づく場合に限ります。",
            "連携はいつでも解除できます。解除すると、本サービスが登録した予定を削除し、アクセストークンを失効させて削除します。",
          ]}
        />
      </Section>

      <Section n={6} title="第三者への提供">
        <p>運営者は、次の場合を除き、あらかじめ本人の同意を得ることなく個人情報を第三者に提供しません。</p>
        <List
          items={[
            "第 4 項に定める範囲で、公演の主催者・関係者に提供する場合(チケットの購入・予約、団体への参加、経費の申請にあたって、利用者はこの提供に同意したものとします)",
            "法令に基づく場合",
            "人の生命、身体または財産の保護のために必要がある場合であって、本人の同意を得ることが困難である場合",
            "国の機関もしくは地方公共団体またはその委託を受けた者が法令の定める事務を遂行することに協力する必要がある場合",
            "合併、事業譲渡その他の事由による事業の承継に伴って提供する場合",
          ]}
        />
      </Section>

      <Section n={7} title="業務の委託と外国にある事業者">
        <p>運営者は、利用目的の達成に必要な範囲で、個人情報の取り扱いを次の事業者に委託しています。委託先に対しては、契約等により必要かつ適切な監督を行います。</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong text-xs text-muted">
                <th className="py-2 pr-3 font-medium">委託先</th>
                <th className="py-2 pr-3 font-medium">委託する業務</th>
                <th className="py-2 font-medium">所在国</th>
              </tr>
            </thead>
            <tbody>
              {PROCESSORS.map((p) => (
                <tr key={p.name} className="border-b border-line align-top">
                  <td className="py-2 pr-3">{p.name}</td>
                  <td className="py-2 pr-3">{p.purpose}</td>
                  <td className="py-2 whitespace-nowrap">{p.country}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          外国にある委託先は、個人情報保護委員会規則で定める基準に適合する体制を整備しており、運営者は当該委託先による個人情報の取り扱いについて必要かつ適切な措置を講じます。米国の個人情報保護制度については、
          <a
            href="https://www.ppc.go.jp/personalinfo/legal/kaiseihogohou/#gaikoku"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-text hover:underline"
          >
            個人情報保護委員会が公表する外国の制度に関する情報
          </a>
          をご確認ください。措置の内容についてはお問い合わせ窓口にご請求いただければ、遅滞なくお知らせします。
        </p>
      </Section>

      <Section n={8} title="安全管理のための措置">
        <List
          items={[
            "通信はすべて TLS で暗号化します。",
            "データベースの行レベルのアクセス制御により、権限のない利用者が他の団体・他のキャストの情報にアクセスできないようにしています。",
            "外部サービスのアクセストークンは暗号化して保存します。",
            "管理用の権限は必要な担当者に限定し、重要な操作は記録します。",
            "委託先の選定にあたり、セキュリティ体制を確認します。",
          ]}
        />
      </Section>

      <Section n={9} title="保存期間と削除">
        <List
          items={[
            "アカウントの情報: 退会の手続き(設定画面の「アカウントを削除」)を行うと、空き時間・連携情報などの個人データを削除します。参加していた団体の出欠などの記録は、団体の記録として「退会済みユーザー」の表示で匿名化して残ります。",
            "外部サービスとの連携情報: 連携を解除した時点で削除します。",
            "チケットの購入・予約の情報、経費精算の情報: 公演の精算、返金への対応、および法令(税法など)で定められた保存のために必要な期間保存し、その後削除します。",
            "団体のデータ: 団体が削除するまで保存します。",
            "アクセスログ: 不正利用の防止と障害の調査に必要な期間保存します。",
          ]}
        />
      </Section>

      <Section n={10} title="開示等のご請求">
        <p>
          ご本人から、保有個人データの利用目的の通知、開示(第三者提供の記録の開示を含みます)、訂正・追加・削除、利用の停止・消去、第三者への提供の停止のご請求があった場合は、ご本人であることを確認したうえで、法令に従い遅滞なく対応します。ご請求はお問い合わせ窓口までメールでご連絡ください。
        </p>
        <p>
          表示名の変更、外部サービスとの連携の解除、自分の予定・出欠・空き時間のダウンロード、退会は、各サービスの設定画面からいつでも行えます。ZAGUMI の他のサービスのご案内の受け取りを停止したい場合も、お問い合わせ窓口までご連絡ください。
        </p>
      </Section>

      <Section n={11} title="Cookie 等の利用">
        <p>
          本サービスは、ログイン状態の維持と画面表示の設定のために Cookie およびブラウザのストレージを使用します。ブラウザの設定で Cookie を無効にできますが、その場合はログインが必要な機能を利用できません。
        </p>
      </Section>

      <Section n={12} title="未成年の利用者">
        <p>未成年の方は、保護者の同意を得たうえで本サービスを利用してください。</p>
      </Section>

      <Section n={13} title="本ポリシーの改定">
        <p>
          運営者は、法令の改正やサービス内容の変更に応じて本ポリシーを改定することがあります。重要な変更を行う場合は、本サービス上でお知らせし、必要に応じて改めて同意をお願いします。改定後の内容は、本ページに掲載した時点から効力を生じます。
        </p>
      </Section>

      <Section n={14} title="お問い合わせ窓口">
        <p>本ポリシーおよび個人情報の取り扱いに関するお問い合わせは、次の窓口までご連絡ください。</p>
        <p className="rounded-xl border border-line bg-surface p-4">
          {OPERATOR.name} ZAGUMI 個人情報お問い合わせ窓口
          <br />
          メール:{" "}
          <a href={`mailto:${OPERATOR.email}`} className="text-accent-text hover:underline">
            {OPERATOR.email}
          </a>
        </p>
        <p className="text-xs text-dim">
          制定日: 2026年9月13日 ／ 最終改定日: {date}
        </p>
      </Section>
    </article>
  );
}
