import Link from "next/link";
import { requireProductionAdmin } from "@/lib/pay/access";
import { loadSettlementBoard, type MemberView, type SettlementBoard } from "@/lib/pay/settlement-server";
import { yen, fmtDateTime } from "@/lib/format";
import {
  ADJUSTMENT_KIND_HINT,
  LINE_KIND_LABEL,
  SETTLEMENT_STATUS_CLS,
  SETTLEMENT_STATUS_LABEL,
  totalsFromRow,
  type LineKind,
} from "@/lib/pay/settlement";
import SettlementStatement from "@/components/SettlementStatement";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import ProductionHeader from "@/components/ProductionHeader";
import {
  addAdjustment,
  addClaimantAsMember,
  addMember,
  confirmSettlement,
  deleteAdjustment,
  deleteMember,
  markSettlementPaid,
  syncMembers,
  unconfirmSettlement,
  updateMember,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "座組精算" };

const inputCls = "rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm";
const primaryBtn = "rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover";
const subBtn = "rounded-lg border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-2";

// 座組精算(主催): メンバーごとに報酬・源泉・立替・控除を差し引きし、精算書を確定 → 精算完了まで管理する
export default async function SettlementPage({ params }: { params: Promise<{ productionId: string }> }) {
  const { productionId } = await params;
  const { production } = await requireProductionAdmin(productionId, `/p/${productionId}/settlement`);
  const board = await loadSettlementBoard(production);
  const { members, totals } = board;
  const confirmedCount = members.filter((m) => m.status !== "draft").length;
  const paidCount = members.filter((m) => m.status === "paid").length;
  const linkedProfiles = new Set(members.map((m) => m.member.profile_id).filter(Boolean) as string[]);
  const linkedCasts = new Set(members.map((m) => m.member.tk_cast_id).filter(Boolean) as string[]);

  return (
    <div className="space-y-8">
      <ProductionHeader
        production={production}
        active="settlement"
        actions={
          <a href={`/p/${productionId}/settlement/export`} className="text-accent-text hover:underline">
            CSVをダウンロード
          </a>
        }
      />

      <p className="text-sm text-muted">
        メンバーごとに「報酬(固定ギャラ+チケットバック+物販バック+調整) − 源泉徴収 + 立替経費 − 控除(キャスト代払いなど)」を差し引きして精算書を作ります。
        確定した精算書は、本人が ZAGUMI精算にログインして確認・印刷できます。
      </p>

      {!production.tk_event_id && (
        <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg-2">
          ZAGUMIチケットの公演が紐づいていないため、チケットバック・物販バックとキャスト代払いは計算に入りません。
          <Link href={`/p/${productionId}`} className="ml-1 text-accent-text hover:underline">予算・収支のページ</Link>で紐づけられます。
        </p>
      )}
      {board.upcomingStages > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          まだ開演前のステージが{board.upcomingStages}件あります。チケットバックや立替経費は今後も変わるため、確定は全ステージ終了後をおすすめします。
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label="支払総額" value={yen(totals.payout)} strong />
        <Stat label="徴収総額" value={yen(totals.collect)} />
        <Stat label="源泉徴収税額(納付額)" value={yen(totals.withholdingTax)} sub={`報酬合計 ${yen(totals.grossFee)}`} />
        <Stat label="進捗" value={`${paidCount} / ${members.length}名 完了`} sub={`確定 ${confirmedCount}名`} />
      </section>

      {(board.unsyncedParticipants.length > 0 || board.unregisteredClaimants.length > 0 || board.unmappedCasts.length > 0) && (
        <section className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          {board.unsyncedParticipants.length > 0 && (
            <form action={syncMembers.bind(null, productionId)} className="flex flex-wrap items-center gap-3">
              <span>精算に未登録の参加者: {board.unsyncedParticipants.map((p) => p.name).join("、")}</span>
              <button className={primaryBtn}>参加者を取り込む</button>
            </form>
          )}
          {board.unregisteredClaimants.map((c) => (
            <form key={c.profileId} action={addClaimantAsMember.bind(null, productionId, c.profileId)} className="flex flex-wrap items-center gap-3">
              <span>
                メンバー外の経費申請: {c.name}({c.count}件 {yen(c.amount)})
              </span>
              <button className={subBtn}>メンバーに追加</button>
            </form>
          ))}
          {board.unmappedCasts.length > 0 && (
            <p>
              どのメンバーにも割り当てられていないチケットのキャスト: {board.unmappedCasts.map((c) => c.name).join("、")}
              <span className="block text-xs text-sky-800">
                メンバーの基本設定で「チケットのキャスト」を選ぶと、チケットバック・物販バックとキャスト代払いが精算に入ります。
              </span>
            </p>
          )}
        </section>
      )}

      <section className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-2">メンバー</th>
              <th className="px-3 py-2 text-right">報酬</th>
              <th className="px-3 py-2 text-right">源泉</th>
              <th className="px-3 py-2 text-right">立替</th>
              <th className="px-3 py-2 text-right">控除</th>
              <th className="px-3 py-2 text-right">差引</th>
              <th className="px-3 py-2 text-right">状態</th>
            </tr>
          </thead>
          <tbody>
            {members.map((v) => {
              const t = v.settlement ? totalsFromRow(v.settlement) : v.draft.totals;
              return (
                <tr key={v.member.id} className="border-t border-line">
                  <td className="px-3 py-2">
                    <a href={`#m-${v.member.id}`} className="hover:underline">{v.member.name}</a>
                    <span className="ml-2 text-xs text-muted">{v.member.role_label}</span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{yen(t.grossFee)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">−{yen(t.withholdingTax)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{yen(t.reimbursement)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">−{yen(t.deduction)}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${t.net < 0 ? "text-red-700" : ""}`}>
                    {t.net < 0 ? `徴収 ${yen(-t.net)}` : yen(t.net)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${SETTLEMENT_STATUS_CLS[v.status]}`}>
                      {SETTLEMENT_STATUS_LABEL[v.status]}
                    </span>
                    {v.outdated && <span className="ml-1 text-xs text-amber-700">要再確定</span>}
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-muted">
                  メンバーがまだいません。公演の参加者を取り込むか、下のフォームから追加してください。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="space-y-4">
        {members.map((v) => (
          <MemberCard
            key={v.member.id}
            productionId={productionId}
            v={v}
            board={board}
            linkedProfiles={linkedProfiles}
            linkedCasts={linkedCasts}
          />
        ))}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">参加者以外のメンバーを追加</h2>
        <p className="mb-3 text-xs text-muted">外部スタッフ・客演・業者など、公演の参加者として登録していない人に支払うときに使います。</p>
        <form action={addMember.bind(null, productionId)} className="grid gap-2 sm:grid-cols-2">
          <input name="name" required placeholder="名前" className={inputCls} />
          <input name="role_label" placeholder="役割(照明・音響・制作など)" className={inputCls} />
          <input name="base_fee" inputMode="numeric" placeholder="固定ギャラ(円)" className={inputCls} />
          <ProfileSelect people={board.orgPeople} linked={linkedProfiles} />
          {board.ticketCasts.length > 0 && <CastSelect casts={board.ticketCasts} linked={linkedCasts} />}
          <input name="note" placeholder="メモ(振込先など・任意)" className={`${inputCls} sm:col-span-2`} />
          <label className="flex items-center gap-2 text-sm text-fg-2 sm:col-span-2">
            <input type="checkbox" name="withholding" defaultChecked /> 報酬から源泉徴収する(個人への報酬)
          </label>
          <div className="sm:col-span-2">
            <button className={primaryBtn}>追加</button>
          </div>
        </form>
        <p className="mt-2 text-xs text-dim">
          ZAGUMIアカウントを紐づけると、その人の立替経費(承認済み)が自動で精算に入り、本人が自分の精算書を見られます。
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`text-xl font-bold ${strong ? "text-accent-text" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-dim">{sub}</p>}
    </div>
  );
}

function ProfileSelect({
  people,
  linked,
  current,
}: {
  people: SettlementBoard["orgPeople"];
  linked: Set<string>;
  current?: string | null;
}) {
  return (
    <select name="profile_id" defaultValue={current ?? ""} className={inputCls}>
      <option value="">ZAGUMIアカウントを紐づけない</option>
      {people
        .filter((p) => p.profileId === current || !linked.has(p.profileId))
        .map((p) => (
          <option key={p.profileId} value={p.profileId}>
            {p.name}
          </option>
        ))}
    </select>
  );
}

function CastSelect({
  casts,
  linked,
  current,
}: {
  casts: SettlementBoard["ticketCasts"];
  linked: Set<string>;
  current?: string | null;
}) {
  return (
    <select name="tk_cast_id" defaultValue={current ?? ""} className={inputCls}>
      <option value="">チケットのキャストに割り当てない</option>
      {casts
        .filter((c) => c.id === current || !linked.has(c.id))
        .map((c) => (
          <option key={c.id} value={c.id}>
            キャスト: {c.name}
          </option>
        ))}
    </select>
  );
}

function MemberCard({
  productionId,
  v,
  board,
  linkedProfiles,
  linkedCasts,
}: {
  productionId: string;
  v: MemberView;
  board: SettlementBoard;
  linkedProfiles: Set<string>;
  linkedCasts: Set<string>;
}) {
  const m = v.member;
  const s = v.settlement;
  const paid = s?.status === "paid";
  const adjKinds: LineKind[] = ["fee", "reimbursement", "deduction"];

  return (
    <div id={`m-${m.id}`} className="scroll-mt-20 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">
            {m.name} <span className="text-sm font-normal text-muted">{m.role_label}</span>
          </h3>
          <p className="text-xs text-dim">
            {v.isParticipant ? "公演の参加者" : "参加者以外"}
            {v.tkCastName && ` ／ チケットのキャスト: ${v.tkCastName}`}
            {s && ` ／ 確定 ${fmtDateTime(s.confirmed_at)}`}
            {s?.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
            {s?.payment_note && ` ／ ${s.payment_note}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {s && (
            <Link href={`/settlements/${s.id}`} target="_blank" className="text-sm text-accent-text hover:underline">
              精算書を表示・印刷
            </Link>
          )}
          <span className={`rounded-full border px-2 py-0.5 text-xs ${SETTLEMENT_STATUS_CLS[v.status]}`}>
            {SETTLEMENT_STATUS_LABEL[v.status]}
          </span>
        </div>
      </div>

      {v.warnings.length > 0 && !paid && (
        <ul className="mt-2 space-y-1 text-xs text-amber-800">
          {v.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      {v.outdated && (
        <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">
          確定後に内容が変わりました(確定時 {yen(s!.net_amount)} → 現在 {yen(v.draft.totals.net)})。再確定してください。
        </p>
      )}

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="text-xs text-muted">{paid ? "精算書(確定内容)" : "現在の計算"}</p>
          {paid ? (
            <SettlementStatement lines={s!.lines} totals={totalsFromRow(s!)} withholding={s!.withholding_tax > 0} />
          ) : (
            <SettlementStatement lines={v.draft.lines} totals={v.draft.totals} withholding={m.withholding} />
          )}
        </div>

        {!paid && (
          <div className="space-y-4">
            <form action={updateMember.bind(null, productionId, m.id)} className="space-y-2 rounded-lg border border-line p-3">
              <p className="text-sm font-medium">基本設定</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {!v.isParticipant && <input name="name" defaultValue={m.name} required placeholder="名前" className={inputCls} />}
                <input name="role_label" defaultValue={m.role_label} placeholder="役割" className={inputCls} />
                <label className="flex items-center gap-2 text-sm">
                  <span className="shrink-0 text-muted">固定ギャラ</span>
                  <input name="base_fee" inputMode="numeric" defaultValue={m.base_fee || ""} placeholder="0" className={`${inputCls} w-full`} />
                </label>
                {!v.isParticipant && <ProfileSelect people={board.orgPeople} linked={linkedProfiles} current={m.profile_id} />}
                {/* チケットの公演が紐づいていないときは送らない(既存の割り当てを残す) */}
                {board.ticketCasts.length > 0 && <CastSelect casts={board.ticketCasts} linked={linkedCasts} current={m.tk_cast_id} />}
                <input name="note" defaultValue={m.note} placeholder="メモ(振込先など)" className={`${inputCls} sm:col-span-2`} />
              </div>
              <label className="flex items-center gap-2 text-sm text-fg-2">
                <input type="checkbox" name="withholding" defaultChecked={m.withholding} /> 報酬から源泉徴収する
              </label>
              <button className={subBtn}>保存</button>
            </form>

            <div className="space-y-2 rounded-lg border border-line p-3">
              <p className="text-sm font-medium">調整(手入力)</p>
              {v.adjustments.map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="text-xs text-muted">[{LINE_KIND_LABEL[a.kind]}]</span> {a.label}{" "}
                    {a.kind === "deduction" ? "−" : ""}
                    {yen(a.amount)}
                    {a.note && <span className="ml-1 text-xs text-muted">{a.note}</span>}
                  </span>
                  <form action={deleteAdjustment.bind(null, productionId, m.id, a.id)}>
                    <button className="text-xs text-red-700 hover:underline">削除</button>
                  </form>
                </div>
              ))}
              <form action={addAdjustment.bind(null, productionId, m.id)} className="grid gap-2 sm:grid-cols-2">
                <select name="kind" className={inputCls} defaultValue="fee">
                  {adjKinds.map((k) => (
                    <option key={k} value={k}>{ADJUSTMENT_KIND_HINT[k]}</option>
                  ))}
                </select>
                <input name="label" required placeholder="項目名(例: 稽古手当)" className={inputCls} />
                <input name="amount" required inputMode="numeric" placeholder="金額(円)" className={inputCls} />
                <input name="note" placeholder="メモ(任意)" className={inputCls} />
                <div className="sm:col-span-2">
                  <button className={subBtn}>追加</button>
                </div>
              </form>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              {!s && (
                <form action={confirmSettlement.bind(null, productionId, m.id)}>
                  <button className={primaryBtn}>精算書を確定</button>
                </form>
              )}
              {s?.status === "confirmed" && (
                <>
                  {v.outdated ? (
                    <form action={confirmSettlement.bind(null, productionId, m.id)}>
                      <button className={primaryBtn}>最新の内容で再確定</button>
                    </form>
                  ) : (
                    <form action={markSettlementPaid.bind(null, productionId, m.id)} className="flex flex-wrap items-center gap-2">
                      <input name="payment_note" placeholder="支払メモ(振込日など・任意)" className={inputCls} />
                      <ConfirmSubmit
                        message={`${m.name}さんの精算を完了にします。含まれる立替経費は「精算済み」、キャスト代払いの注文は「支払済み」になります。この操作は取り消せません。`}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        精算完了にする
                      </ConfirmSubmit>
                    </form>
                  )}
                  <form action={unconfirmSettlement.bind(null, productionId, m.id)}>
                    <button className={subBtn}>確定を取り消す</button>
                  </form>
                </>
              )}
              {!s && (
                <form action={deleteMember.bind(null, productionId, m.id)} className="ml-auto">
                  <ConfirmSubmit message={`${m.name}さんを精算から外しますか?(調整明細も削除されます)`} className="text-xs text-red-700 hover:underline">
                    精算から外す
                  </ConfirmSubmit>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
