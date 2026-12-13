import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_SITE_URL } from "@/lib/app";
import { TERMS_VERSION } from "@/lib/core/types";

// ZAGUMI 利用規約(ドラフト。公開前に法務レビューを受けること)。
// ZAGUMIアカウントと全サービス(スケジュール・シフト・チケット)に共通の 1 本の規約。
// 正本はブランドのトップ(zagumi.app/terms)。各サービスのデプロイでも同じ内容を配信し、canonical で正本を示す。
// 条番号は配列の順に自動で振るため、本文中では条番号で他の条を参照せず、条の見出しで参照する。

export const metadata: Metadata = {
  title: "利用規約",
  description: "ZAGUMIアカウントおよび ZAGUMIスケジュール・ZAGUMIシフト・ZAGUMIチケットの利用規約",
  ...(BRAND_SITE_URL ? { alternates: { canonical: `${BRAND_SITE_URL}/terms` } } : {}),
};

const CONTACT_EMAIL = "support@puzzliar.jp";

type Article = { title: string; body: ReactNode };
type Chapter = { title: string; articles: Article[] };

function Items({ children }: { children: ReactNode }) {
  return <ol className="list-decimal space-y-1.5 pl-5 marker:text-dim">{children}</ol>;
}

const CHAPTERS: Chapter[] = [
  {
    title: "総則",
    articles: [
      {
        title: "適用",
        body: (
          <Items>
            <li>本規約は、PUZZLIAR（以下「当社」）が提供する ZAGUMI の各サービスおよび ZAGUMIアカウント（以下、総称して「本サービス」）の利用条件を定めるものです。</li>
            <li>本規約は、本サービスを利用するすべての方（以下「利用者」）に適用されます。ZAGUMIアカウントを持たずにチケットを購入する方にも、ZAGUMIチケットに関する定めと共通の定めが適用されます。</li>
            <li>当社が本サービス上で掲示するプライバシーポリシー、料金表、各サービスの案内その他の個別の定めは、本規約の一部を構成します。本規約と個別の定めが異なる場合は、個別の定めが優先します。</li>
          </Items>
        ),
      },
      {
        title: "定義",
        body: (
          <>
            <p>本規約で使う用語の意味は次のとおりです。</p>
            <dl className="mt-2 space-y-2">
              {[
                ["各サービス", "ZAGUMIスケジュール（稽古から本番までの予定管理）、ZAGUMIシフト（公演の回ごとのシフト管理）、ZAGUMIチケット（公演チケットの販売・受付）、および当社が今後 ZAGUMI の名称で提供するサービス"],
                ["ZAGUMIアカウント", "各サービスに共通してログインするために、利用者が登録するアカウント"],
                ["座組（団体）", "劇団、制作団体、公演ごとの座組など、本サービス上で作成される利用者の集まり。利用者が自分の予定を管理するために自動で作られる個人座組を含みます"],
                ["オーナー・管理者", "座組を作成した利用者（オーナー）と、オーナーから管理権限を与えられた利用者（管理者）"],
                ["主催者", "ZAGUMIチケットで公演のチケットを販売する座組または個人"],
                ["購入者", "ZAGUMIチケットでチケットを購入する方、および購入者からチケットの分配を受けた同伴者"],
                ["利用者コンテンツ", "利用者が本サービスに登録・入力・送信した予定、空き時間、出欠、文章、画像その他の情報"],
              ].map(([term, desc]) => (
                <div key={term} className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-fg-2">{desc}</dd>
                </div>
              ))}
            </dl>
          </>
        ),
      },
      {
        title: "規約への同意と変更",
        body: (
          <Items>
            <li>利用者は、本規約に同意したうえで本サービスを利用するものとします。ZAGUMIアカウントの登録時またはチケットの購入時に同意の手続をした時点で、本規約に同意したものとみなします。</li>
            <li>利用者が未成年の場合は、親権者などの法定代理人の同意を得たうえで本サービスを利用してください。</li>
            <li>当社は、民法の定型約款の変更に関する規定に従い、本規約を変更することがあります。変更する場合は、変更後の内容と効力が生じる日を、その日より前に本サービス上で告知します。利用者に不利益となる重要な変更では、改めて同意をお願いすることがあります。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "ZAGUMIアカウント",
    articles: [
      {
        title: "登録",
        body: (
          <Items>
            <li>ZAGUMIアカウントは、メールアドレス、Google アカウントまたは LINE アカウントで登録できます。登録した 1 つのアカウントで、すべての各サービスにログインできます。</li>
            <li>アカウントは 1 人につき 1 つとし、本人の正確な情報で登録してください。1 つのアカウントで複数の座組に所属できます。</li>
            <li>当社は、過去に本規約に違反したことがある方など、登録を認めることが適切でないと判断した場合、登録をお断りすることがあります。</li>
          </Items>
        ),
      },
      {
        title: "認証情報の管理",
        body: (
          <Items>
            <li>利用者は、パスワードやログインに使う外部サービスのアカウントを自己の責任で管理し、第三者に使わせてはなりません。</li>
            <li>アカウントが第三者に使われているおそれがある場合は、ただちに当社へご連絡ください。利用者の管理不十分によって生じた損害について、当社は責任を負いません。</li>
          </Items>
        ),
      },
      {
        title: "外部サービスとの連携",
        body: (
          <Items>
            <li>利用者は、Google カレンダー、LINE などの外部サービスを本サービスと連携できます。連携した外部サービスの利用には、その提供者の規約が適用されます。</li>
            <li>連携はいつでも解除できます。外部サービスの仕様変更や障害によって連携が使えなくなった場合でも、当社は責任を負いません。</li>
          </Items>
        ),
      },
      {
        title: "退会",
        body: (
          <Items>
            <li>利用者は、設定画面からいつでも退会できます。</li>
            <li>退会すると、利用者の個人データは削除され、座組の記録（出欠、シフト、操作の履歴など）では「退会済みユーザー」として匿名化されます。座組のデータは、その座組が削除されるまで保持されます。</li>
            <li>ほかにオーナーのいない座組のオーナーが退会した場合、その座組の管理者の 1 人にオーナーを引き継ぎます。管理者がいない場合、その座組は利用停止の状態になります。退会の前に、オーナーを引き継ぐ相手を決めておくことをおすすめします。</li>
            <li>退会しても、退会前に購入したチケットや、退会前に成立した取引に関する権利義務は消滅しません。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "座組と利用者コンテンツ",
    articles: [
      {
        title: "座組の運営",
        body: (
          <Items>
            <li>座組のオーナーは、座組内のデータ、参加者の招待と権限、座組で行う連絡について責任を負います。</li>
            <li>座組に参加者を招待する場合、オーナー・管理者は、招待する方に本サービスを使う旨を事前に伝えてください。</li>
            <li>座組のデータは、その座組の参加者だけが閲覧できます。座組の間でデータは共有されません（「空き時間の共有」の条に定める判定結果を除きます）。</li>
          </Items>
        ),
      },
      {
        title: "利用者コンテンツの扱い",
        body: (
          <Items>
            <li>利用者コンテンツの権利は、利用者または正当な権利者に帰属します。</li>
            <li>利用者は、本サービスの提供、表示、バックアップ、不具合の調査に必要な範囲で、当社が利用者コンテンツを複製、加工、送信することを無償で許諾します。当社はこれ以外の目的で利用者コンテンツを利用しません。</li>
            <li>キャスト公式サイトなど、本サービス上で一般に公開する機能を使う場合、公開する内容は利用者の責任で選び、第三者の権利を侵害しないものにしてください。</li>
          </Items>
        ),
      },
      {
        title: "利用の上限と休眠座組",
        body: (
          <Items>
            <li>乱用を防ぐため、当社は座組の作成数、参加者数、公演数、通知の送信数などに上限を設けることがあります。上限を超える利用を希望する場合はご相談ください。</li>
            <li>長期間（目安として 18 か月）利用のない座組は、オーナーへ事前に通知したうえでアーカイブすることがあります。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "ZAGUMIスケジュール・ZAGUMIシフト",
    articles: [
      {
        title: "空き時間の共有",
        body: (
          <Items>
            <li>利用者が登録した空き時間と、外部カレンダーから取り込んだ「予定あり」の時間帯は、利用者が所属するすべての座組の管理者に対し、予定ごとの「参加可／不可／他現場／未回答」という判定結果としてのみ示されます。</li>
            <li>予定の内容、他の座組の名称、他の座組での役割は示されません。</li>
            <li>空き時間の共有には、登録時に規約とは別に同意をいただきます。</li>
          </Items>
        ),
      },
      {
        title: "通知",
        body: (
          <Items>
            <li>当社は、稽古の召集、予定の変更・中止、シフトの確定、代役の募集などを、メール、Web プッシュ通知、LINE で送ります。通知の方法は利用者が設定できます。</li>
            <li>通知の到達や到達時刻は保証されません。本番に関わる重要な連絡は、座組の中で別の方法でも確認してください。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "ZAGUMIチケット",
    articles: [
      {
        title: "ZAGUMIチケットの位置づけ",
        body: (
          <Items>
            <li>この章は、ZAGUMIチケットでチケットを販売する主催者と、チケットを購入する購入者に適用されます。</li>
            <li>当社は、主催者がチケットを販売し、購入者が購入するための場と仕組みを提供します。チケットの売買契約は主催者と購入者の間で成立し、当社は売買契約の当事者にはなりません。</li>
            <li>公演の内容、開催、会場での運営、出演者などの公演に関するお問い合わせは、主催者が対応します。</li>
          </Items>
        ),
      },
      {
        title: "購入と支払い",
        body: (
          <Items>
            <li>購入者は、公演ページに表示された席種、価格、キャンセル期限などの条件を確認したうえで購入を申し込みます。支払いが完了した時点で購入が確定します。</li>
            <li>支払いは、当社が指定する決済代行事業者（Stripe）を通じて、本サービスが案内する方法で行います。クレジットカードの情報は当社のサーバーに保存されません。</li>
            <li>キャストを通じたゲスト予約で、支払期限までに支払いが完了しない場合、その予約は自動で取り消されます。</li>
          </Items>
        ),
      },
      {
        title: "チケットの利用",
        body: (
          <Items>
            <li>購入したチケットは、購入時に案内する専用ページに表示される QR コードを会場の受付で提示して使います。専用ページの URL は第三者に知られないように管理してください。</li>
            <li>購入者は、同じ公演に同行する方へチケットを分配できます。分配を受けた方にも本規約が適用されます。</li>
            <li>当日の入場、座席、会場での注意事項は、主催者と会場の案内に従ってください。</li>
          </Items>
        ),
      },
      {
        title: "購入者都合のキャンセル",
        body: (
          <Items>
            <li>購入者は、主催者が公演・席種ごとに定めたキャンセル期限までであれば、購入を取り消せます。期限を過ぎた後の取消はできません。</li>
            <li>購入者都合で取り消す場合、支払額から、販売額の 5% のキャンセル手数料と決済手数料の実費を差し引いた額を返金します。</li>
            <li>返金は、購入時と同じ支払方法で行います。返金がお手元に反映される時期は、カード会社などによって異なります。</li>
          </Items>
        ),
      },
      {
        title: "公演の中止・変更",
        body: (
          <Items>
            <li>公演が中止になった場合、主催者は購入者にチケット代金の全額を返金します。返金の手続は本サービスを通じて行い、購入者に手数料は発生しません。</li>
            <li>公演の延期、出演者・内容・座席の変更などがあった場合の扱いは、主催者が定めて購入者に案内します。</li>
            <li>交通費、宿泊費など、チケット代金以外の費用は返金の対象になりません。</li>
          </Items>
        ),
      },
      {
        title: "転売の禁止",
        body: (
          <p>購入者は、購入したチケットを、主催者の同意なく有償で譲渡すること（転売、転売を目的とした購入、転売サイトへの出品を含みます）をしてはなりません。行けなくなった場合は、キャンセル期限までに取り消してください。転売が判明したチケットは、主催者の判断で無効になることがあります。</p>
        ),
      },
      {
        title: "主催者の責任",
        body: (
          <Items>
            <li>主催者は、販売する公演の情報（日時、会場、価格、キャンセル期限など）を正確に表示し、表示どおりに公演を行う責任を負います。</li>
            <li>主催者は、チケットの販売に関わる法令（特定商取引法、景品表示法、特定興行入場券の不正転売の禁止等に関する法律など）を守るものとします。</li>
            <li>主催者が当社に支払う手数料その他の取引条件は、当社が別途示す料金表と、主催者と当社との合意によります。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "料金",
    articles: [
      {
        title: "料金",
        body: (
          <Items>
            <li>ZAGUMIアカウント、ZAGUMIスケジュール、ZAGUMIシフトの基本機能は無料です。</li>
            <li>ZAGUMIチケットなど有料のサービスや機能の料金は、各サービスの案内または料金表に示します。</li>
            <li>当社が新たに有料の機能を設ける場合や料金を変える場合は、事前に本サービス上で告知します。無料の基本機能を、告知なく有料に切り替えることはありません。</li>
          </Items>
        ),
      },
    ],
  },
  {
    title: "一般条項",
    articles: [
      {
        title: "禁止事項",
        body: (
          <>
            <p>利用者は、本サービスの利用にあたり次の行為をしてはなりません。</p>
            <ol className="mt-2 list-[lower-roman] space-y-1 pl-6 marker:text-dim">
              <li>法令または公序良俗に反する行為、犯罪に関わる行為</li>
              <li>他者へのなりすまし、虚偽の情報の登録</li>
              <li>本人の同意のない招待の乱用、迷惑な連絡、他の利用者への嫌がらせ</li>
              <li>他者の著作権、肖像権、プライバシーその他の権利を侵害する行為</li>
              <li>他の座組や他の利用者の情報を、権限なく取得しようとする行為</li>
              <li>本サービスのサーバーやネットワークに過度な負荷をかける行為、不正アクセス、リバースエンジニアリング</li>
              <li>自動化された手段による大量の登録、購入、アクセス</li>
              <li>チケットの不正な転売、転売を目的とした購入</li>
              <li>本サービスを、当社の許可なく営利目的で第三者に再提供する行為</li>
              <li>その他、当社が本サービスの運営上不適切と合理的に判断する行為</li>
            </ol>
          </>
        ),
      },
      {
        title: "利用の停止",
        body: (
          <Items>
            <li>利用者が本規約に違反した場合、またはそのおそれがある場合、当社は事前の通知なく、該当する利用者のアカウント、座組または取引について、利用の停止、データの非公開、登録の抹消などの措置をとることがあります。</li>
            <li>当社は、この措置によって利用者に生じた損害について、当社に故意または重大な過失がある場合を除き責任を負いません。</li>
          </Items>
        ),
      },
      {
        title: "サービスの変更・中断・終了",
        body: (
          <Items>
            <li>当社は、本サービスの内容を変更し、または新しい機能を追加することがあります。</li>
            <li>当社は、設備の保守、障害、天災その他やむを得ない理由がある場合、事前の通知なく本サービスの全部または一部を一時的に中断することがあります。</li>
            <li>当社が本サービスの全部または一部を終了する場合は、相当の期間を置いて事前に告知し、利用者がデータを書き出せる期間を設けます。</li>
          </Items>
        ),
      },
      {
        title: "保証の否認と免責",
        body: (
          <Items>
            <li>当社は、本サービスが利用者の特定の目的に適合すること、常に利用できること、不具合がないことを保証しません。</li>
            <li>当社は、本サービスの利用または利用できなかったことによって利用者に生じた損害について、当社に故意または重大な過失がある場合を除き、責任を負いません。</li>
            <li>当社が責任を負う場合でも、当社に故意または重大な過失がない限り、賠償の範囲は利用者に現実に生じた通常の損害に限り、その額は、損害が生じた月に利用者が当社に支払った料金の額（無料で利用している場合は 1 万円）を上限とします。</li>
            <li>前項までの定めは、消費者契約法その他の法令により当社の責任を制限できない場合には適用しません。</li>
            <li>利用者同士、または利用者と第三者（主催者と購入者を含みます）の間で生じた紛争は、当事者の間で解決するものとします。</li>
          </Items>
        ),
      },
      {
        title: "個人情報",
        body: (
          <p>
            当社は、利用者の個人情報を
            <Link href="/privacy" className="text-accent-text underline-offset-2 hover:underline">プライバシーポリシー</Link>
            に従って取り扱います。
          </p>
        ),
      },
      {
        title: "連絡",
        body: (
          <Items>
            <li>当社から利用者への連絡は、本サービス上での掲示、または登録されたメールアドレスなどへの送信によって行います。</li>
            <li>利用者から当社への連絡は、末尾の「お問い合わせ先」あてに行ってください。</li>
          </Items>
        ),
      },
      {
        title: "権利義務の譲渡",
        body: (
          <p>利用者は、当社の書面による承諾なく、本規約に基づく地位や権利義務を第三者に譲渡し、または担保に入れることはできません。当社が本サービスに関する事業を第三者に譲渡する場合、当社は本規約に基づく地位、権利義務および利用者の情報をその第三者に譲渡できるものとします。</p>
        ),
      },
      {
        title: "分離可能性",
        body: (
          <p>本規約のいずれかの定めが法令により無効または執行不能と判断された場合でも、その他の定めは引き続き効力を持ちます。</p>
        ),
      },
      {
        title: "準拠法・管轄",
        body: (
          <p>本規約は日本法に準拠します。本サービスに関して当社と利用者の間で紛争が生じた場合、当社の所在地を管轄する地方裁判所または簡易裁判所を第一審の専属的合意管轄裁判所とします。</p>
        ),
      },
    ],
  },
];

// 章をまたいで条番号を通しで振る
const NUMBERED = (() => {
  let n = 0;
  return CHAPTERS.map((c, ci) => ({
    ...c,
    no: ci + 1,
    articles: c.articles.map((a) => ({ ...a, no: ++n })),
  }));
})();

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl text-sm leading-relaxed text-fg">
      <header className="space-y-3 border-b border-line pb-6">
        <p className="text-xs font-semibold tracking-widest text-accent-text">ZAGUMI</p>
        <h1 className="text-2xl font-bold sm:text-3xl">利用規約</h1>
        <p className="text-xs text-dim">版: {TERMS_VERSION}（ドラフト）</p>
        <p className="text-fg-2">
          この規約は、ZAGUMIアカウントと、ZAGUMIスケジュール・ZAGUMIシフト・ZAGUMIチケットをはじめとする ZAGUMI のすべてのサービスに共通の利用条件です。各サービスに固有の条件は、それぞれの章にまとめています。
        </p>
      </header>

      <nav aria-label="目次" className="my-8 rounded-xl border border-line bg-surface p-5 shadow-card">
        <p className="mb-3 text-xs font-semibold text-muted">目次</p>
        <ol className="space-y-3">
          {NUMBERED.map((c) => (
            <li key={c.no}>
              <a href={`#chapter-${c.no}`} className="font-semibold hover:text-accent-text">第{c.no}章 {c.title}</a>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {c.articles.map((a) => (
                  <li key={a.no}>
                    <a href={`#article-${a.no}`} className="hover:text-accent-text">第{a.no}条 {a.title}</a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-12">
        {NUMBERED.map((c) => (
          <section key={c.no} id={`chapter-${c.no}`} aria-labelledby={`chapter-${c.no}-title`} className="scroll-mt-20 space-y-6">
            <h2 id={`chapter-${c.no}-title`} className="border-l-4 border-accent pl-3 text-lg font-bold">
              第{c.no}章 {c.title}
            </h2>
            {c.articles.map((a) => (
              <section key={a.no} id={`article-${a.no}`} className="scroll-mt-20 space-y-2">
                <h3 className="font-semibold">
                  第{a.no}条（{a.title}）
                </h3>
                <div className="text-fg-2">{a.body}</div>
              </section>
            ))}
          </section>
        ))}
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
        <p className="text-xs text-dim">公演の内容やチケットの購入条件に関するお問い合わせは、各公演の主催者にお願いします。</p>
      </section>

      <footer className="mt-8 text-xs text-dim">
        <p>附則: 本規約は {TERMS_VERSION} から適用します。</p>
      </footer>
    </article>
  );
}
