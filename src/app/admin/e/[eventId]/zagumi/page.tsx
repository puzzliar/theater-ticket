import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadZagumi, type MemberView } from "@/lib/zagumi-server";
import { yen, fmtDateTime } from "@/lib/format";
import {
  ADJUSTMENT_KIND_HINT,
  LINE_KIND_LABEL,
  SETTLEMENT_STATUS_CLS,
  SETTLEMENT_STATUS_LABEL,
  type LineKind,
} from "@/lib/zagumi";
import SettlementStatement, { totalsFromRow } from "@/components/SettlementStatement";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import {
  addAdjustment,
  addClaimantAsMember,
  addStaffMember,
  confirmSettlement,
  deleteAdjustment,
  deleteMember,
  markSettlementPaid,
  syncCastMembers,
  unconfirmSettlement,
  updateMember,
} from "../../../zagumi-actions";

export const dynamic = "force-dynamic";

const inputCls = "rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm";

// 座組精算(主催): 座組メンバーごとに報酬・源泉・立替・控除を差し引きし、精算書を確定 → 精算完了まで管理する
export default async function ZagumiPage({ params }: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") redirect("/login");
  const { eventId } = await params;

  const [data, { data: accounts }] = await Promise.all([
    loadZagumi(eventId),
    supabaseAdmin().from("tk_app_users").select("user_id, display_name, role").in("role", ["staff", "admin"]).order("display_name"),
  ]);
  if (!data) notFound();
  const { event, members, totals } = data;
  const linkedUsers = new Set(members.map((m) => m.member.user_id).filter(Boolean));
  const confirmedCount = members.filter((m) => m.status !== "draft").length;
  const paidCount = members.filter((m) => m.status === "paid").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500">
            <Link href={`/admin/e/${eventId}`} className="hover:text-neutral-300">← {event.name}</Link>
          </p>
          <h1 className="text-2xl font-bold">座組精算</h1>
          <p className="mt-1 text-sm text-neutral-400">
            キャスト・スタッフごとに「報酬(固定ギャラ+チケットバック+物販バック+調整) − 源泉徴収 + 立替経費 − 控除(キャスト代払い等)」を差し引きして精算書を作ります。物販バックは<Link href={`/admin/e/${eventId}/merch`} className="text-amber-400 hover:underline">座組物販</Link>の確定売上から自動計算されます。
          </p>
        </div>
        <a href={`/admin/e/${eventId}/zagumi/export`} className="text-sm text-amber-400 hover:underline">
          CSVエクスポート
        </a>
      </div>

      {data.upcomingStages > 0 && (
        <p className="rounded-md border border-yellow-800 bg-yellow-950/40 px-3 py-2 text-sm text-yellow-300">
          まだ開演前のステージが{data.upcomingStages}件あります。チケットバックや立替経費は今後も変動するため、確定は全ステージ終了後をおすすめします。
        </p>
      )}

      {/* サマリ */}
      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label="支払総額" value={yen(totals.payout)} strong />
        <Stat label="徴収総額" value={yen(totals.collect)} />
        <Stat label="源泉徴収税額(納付額)" value={yen(totals.withholdingTax)} sub={`報酬合計 ${yen(totals.grossFee)}`} />
        <Stat label="進捗" value={`${paidCount} / ${members.length}名 完了`} sub={`確定 ${confirmedCount}名`} />
      </section>

      {/* 取り込み・追加 */}
      {(data.unsyncedCasts.length > 0 || data.unregisteredClaimants.length > 0) && (
        <section className="space-y-2 rounded-lg border border-sky-900 bg-sky-950/30 p-4 text-sm">
          {data.unsyncedCasts.length > 0 && (
            <form action={syncCastMembers.bind(null, eventId)} className="flex flex-wrap items-center gap-3">
              <span>
                座組に未登録のキャスト: {data.unsyncedCasts.map((c) => c.name).join("、")}
              </span>
              <button className="rounded-md bg-sky-500 px-3 py-1 font-semibold text-black hover:bg-sky-400">
                キャストを座組に取り込む
              </button>
            </form>
          )}
          {data.unregisteredClaimants.map((c) => (
            <form key={c.userId} action={addClaimantAsMember.bind(null, eventId, c.userId, c.name)} className="flex flex-wrap items-center gap-3">
              <span>
                座組外の立替経費: {c.name}({c.count}件 {yen(c.amount)})
              </span>
              <button className="rounded-md border border-sky-700 px-3 py-1 text-sky-300 hover:bg-sky-950">
                スタッフとして座組に追加
              </button>
            </form>
          ))}
        </section>
      )}

      {/* 一覧 */}
      <section className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-neutral-400">
            <tr className="border-b border-neutral-800">
              <th className="py-2">メンバー</th>
              <th className="py-2 text-right">報酬</th>
              <th className="py-2 text-right">源泉</th>
              <th className="py-2 text-right">立替</th>
              <th className="py-2 text-right">控除</th>
              <th className="py-2 text-right">差引</th>
              <th className="py-2 text-right">状態</th>
            </tr>
          </thead>
          <tbody>
            {members.map((v) => {
              const t = v.settlement ? totalsFromRow(v.settlement) : v.draft.totals;
              return (
                <tr key={v.member.id} className="border-b border-neutral-900">
                  <td className="py-2">
                    <a href={`#m-${v.member.id}`} className="hover:underline">{v.member.name}</a>
                    <span className="ml-2 text-xs text-neutral-500">{v.member.role_label}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{yen(t.grossFee)}</td>
                  <td className="py-2 text-right tabular-nums text-neutral-400">−{yen(t.withholdingTax)}</td>
                  <td className="py-2 text-right tabular-nums">{yen(t.reimbursement)}</td>
                  <td className="py-2 text-right tabular-nums text-neutral-400">−{yen(t.deduction)}</td>
                  <td className={`py-2 text-right font-semibold tabular-nums ${t.net < 0 ? "text-red-400" : ""}`}>
                    {t.net < 0 ? `徴収 ${yen(-t.net)}` : yen(t.net)}
                  </td>
                  <td className="py-2 text-right">
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${SETTLEMENT_STATUS_CLS[v.status]}`}>
                      {SETTLEMENT_STATUS_LABEL[v.status]}
                    </span>
                    {v.outdated && <span className="ml-1 text-xs text-yellow-400">要再確定</span>}
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-neutral-500">座組メンバーがまだいません。キャストを取り込むか、スタッフを追加してください。</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* メンバー別 */}
      <section className="space-y-4">
        {members.map((v) => (
          <MemberCard key={v.member.id} eventId={eventId} v={v} accounts={accounts ?? []} linkedUsers={linkedUsers} />
        ))}
      </section>

      {/* スタッフ追加 */}
      <section className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="mb-2 font-semibold">スタッフ・外部メンバーを追加</h2>
        <form action={addStaffMember.bind(null, eventId)} className="grid gap-2 sm:grid-cols-2">
          <input name="name" required placeholder="名前" className={inputCls} />
          <input name="role_label" placeholder="役割(演出・照明・制作など)" className={inputCls} />
          <input name="base_fee" inputMode="numeric" placeholder="固定ギャラ(円)" className={inputCls} />
          <AccountSelect accounts={accounts ?? []} linkedUsers={linkedUsers} />
          <input name="note" placeholder="メモ(振込先など・任意)" className={`${inputCls} sm:col-span-2`} />
          <label className="flex items-center gap-2 text-sm text-neutral-300 sm:col-span-2">
            <input type="checkbox" name="withholding" defaultChecked /> 報酬から源泉徴収する(個人への報酬)
          </label>
          <div className="sm:col-span-2">
            <button className="rounded-md bg-amber-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-amber-400">追加</button>
          </div>
        </form>
        <p className="mt-2 text-xs text-neutral-500">
          アカウントを紐づけると、その人の立替経費(承認済み)が自動で精算に含まれ、本人が自分の精算書を閲覧できます。
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
      <p className="text-sm text-neutral-400">{label}</p>
      <p className={`text-xl font-bold ${strong ? "text-amber-400" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}

function AccountSelect({
  accounts,
  linkedUsers,
  current,
}: {
  accounts: { user_id: string; display_name: string; role: string }[];
  linkedUsers: Set<string | null>;
  current?: string | null;
}) {
  return (
    <select name="user_id" defaultValue={current ?? ""} className={inputCls}>
      <option value="">アカウントを紐づけない</option>
      {accounts
        .filter((a) => a.user_id === current || !linkedUsers.has(a.user_id))
        .map((a) => (
          <option key={a.user_id} value={a.user_id}>
            {a.display_name || "(名前未設定)"}({a.role === "admin" ? "主催" : "スタッフ"})
          </option>
        ))}
    </select>
  );
}

function MemberCard({
  eventId,
  v,
  accounts,
  linkedUsers,
}: {
  eventId: string;
  v: MemberView;
  accounts: { user_id: string; display_name: string; role: string }[];
  linkedUsers: Set<string | null>;
}) {
  const m = v.member;
  const s = v.settlement;
  const paid = s?.status === "paid";
  const adjKinds: LineKind[] = ["fee", "reimbursement", "deduction"];

  return (
    <div id={`m-${m.id}`} className="scroll-mt-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">
            {m.name} <span className="text-sm font-normal text-neutral-400">{m.role_label}</span>
          </h3>
          <p className="text-xs text-neutral-500">
            {v.isCast ? "キャスト" : "スタッフ"}
            {s && ` ／ 確定 ${fmtDateTime(s.confirmed_at)}`}
            {s?.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
            {s?.payment_note && ` ／ ${s.payment_note}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {s && (
            <Link href={`/settlements/${s.id}`} target="_blank" className="text-sm text-amber-400 hover:underline">
              精算書を表示・印刷
            </Link>
          )}
          <span className={`rounded-full border px-2 py-0.5 text-xs ${SETTLEMENT_STATUS_CLS[v.status]}`}>
            {SETTLEMENT_STATUS_LABEL[v.status]}
          </span>
        </div>
      </div>

      {v.warnings.length > 0 && !paid && (
        <ul className="mt-2 space-y-1 text-xs text-yellow-400">
          {v.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      {v.outdated && (
        <p className="mt-2 rounded border border-yellow-800 bg-yellow-950/40 px-2 py-1 text-xs text-yellow-300">
          確定後に内容が変わりました(確定時 {yen(s!.net_amount)} → 現在 {yen(v.draft.totals.net)})。再確定してください。
        </p>
      )}

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {/* 明細: 完了済みは確定スナップショット、それ以外は現在の計算 */}
        <div>
          <p className="text-xs text-neutral-500">{paid ? "精算書(確定内容)" : "現在の計算"}</p>
          {paid ? (
            <SettlementStatement lines={s!.lines} totals={totalsFromRow(s!)} withholding={s!.withholding_tax > 0} />
          ) : (
            <SettlementStatement lines={v.draft.lines} totals={v.draft.totals} withholding={m.withholding} />
          )}
        </div>

        {!paid && (
          <div className="space-y-4">
            {/* 基本設定 */}
            <form action={updateMember.bind(null, eventId, m.id)} className="space-y-2 rounded-lg border border-neutral-800 p-3">
              <p className="text-sm font-medium">基本設定</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {!v.isCast && <input name="name" defaultValue={m.name} required placeholder="名前" className={inputCls} />}
                <input name="role_label" defaultValue={m.role_label} placeholder="役割" className={inputCls} />
                <label className="flex items-center gap-2 text-sm">
                  <span className="shrink-0 text-neutral-400">固定ギャラ</span>
                  <input name="base_fee" inputMode="numeric" defaultValue={m.base_fee || ""} placeholder="0" className={`${inputCls} w-full`} />
                </label>
                {!v.isCast && <AccountSelect accounts={accounts} linkedUsers={linkedUsers} current={m.user_id} />}
                <input name="note" defaultValue={m.note} placeholder="メモ(振込先など)" className={`${inputCls} sm:col-span-2`} />
              </div>
              <label className="flex items-center gap-2 text-sm text-neutral-300">
                <input type="checkbox" name="withholding" defaultChecked={m.withholding} /> 報酬から源泉徴収する
              </label>
              <div className="flex items-center justify-between">
                <button className="rounded-md border border-neutral-600 px-3 py-1 text-sm hover:border-neutral-400">保存</button>
              </div>
            </form>

            {/* 調整明細 */}
            <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
              <p className="text-sm font-medium">調整(手入力)</p>
              {v.adjustments.map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="text-xs text-neutral-500">[{LINE_KIND_LABEL[a.kind]}]</span> {a.label}{" "}
                    {a.kind === "deduction" ? "−" : ""}
                    {yen(a.amount)}
                    {a.note && <span className="ml-1 text-xs text-neutral-500">{a.note}</span>}
                  </span>
                  <form action={deleteAdjustment.bind(null, eventId, m.id, a.id)}>
                    <button className="text-xs text-red-400 hover:underline">削除</button>
                  </form>
                </div>
              ))}
              <form action={addAdjustment.bind(null, eventId, m.id)} className="grid gap-2 sm:grid-cols-2">
                <select name="kind" className={inputCls} defaultValue="fee">
                  {adjKinds.map((k) => (
                    <option key={k} value={k}>{ADJUSTMENT_KIND_HINT[k]}</option>
                  ))}
                </select>
                <input name="label" required placeholder="項目名(例: 稽古手当)" className={inputCls} />
                <input name="amount" required inputMode="numeric" placeholder="金額(円)" className={inputCls} />
                <input name="note" placeholder="メモ(任意)" className={inputCls} />
                <div className="sm:col-span-2">
                  <button className="rounded-md border border-neutral-600 px-3 py-1 text-sm hover:border-neutral-400">追加</button>
                </div>
              </form>
            </div>

            {/* 確定・完了 */}
            <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-3">
              {!s && (
                <form action={confirmSettlement.bind(null, eventId, m.id)}>
                  <button className="rounded-md bg-sky-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-sky-400">
                    精算書を確定
                  </button>
                </form>
              )}
              {s?.status === "confirmed" && (
                <>
                  {v.outdated ? (
                    <form action={confirmSettlement.bind(null, eventId, m.id)}>
                      <button className="rounded-md bg-yellow-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-yellow-400">
                        最新の内容で再確定
                      </button>
                    </form>
                  ) : (
                    <form action={markSettlementPaid.bind(null, eventId, m.id)} className="flex flex-wrap items-center gap-2">
                      <input name="payment_note" placeholder="支払メモ(振込日など・任意)" className={inputCls} />
                      <ConfirmSubmit
                        message={`${m.name}さんの精算を完了にします。含まれる立替経費は「精算済み」、キャスト代払いの注文は「支払済み」になります。この操作は取り消せません。`}
                        className="rounded-md bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-emerald-400"
                      >
                        精算完了にする
                      </ConfirmSubmit>
                    </form>
                  )}
                  <form action={unconfirmSettlement.bind(null, eventId, m.id)}>
                    <button className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300 hover:border-neutral-500">
                      確定を取り消す
                    </button>
                  </form>
                </>
              )}
              {!s && (
                <form action={deleteMember.bind(null, eventId, m.id)} className="ml-auto">
                  <ConfirmSubmit message={`${m.name}さんを座組から外しますか?(調整明細も削除されます)`} className="text-xs text-red-400 hover:underline">
                    座組から外す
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
