import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { listMyOrgs, requireSessionUser } from "@/lib/core/session";
import { listProfileSessions, type MemberSession } from "@/lib/rehearsal/schedule";
import { openSubstitutionsFor } from "@/lib/rehearsal/core";
import { addDays, fmtDateLabel, fmtRange, fmtTime, jstDateString, jstDayRange } from "@/lib/rehearsal/time";
import { RESPONSE_LABEL, SESSION_KIND_LABEL, type AvailabilityRow } from "@/lib/rehearsal/types";
import { isAdminRole } from "@/lib/core/types";
import { listPersonalProductions } from "@/lib/rehearsal/personal";
import { PRODUCTION_STATUS_LABEL } from "@/lib/rehearsal/types";
import { overlaps } from "@/lib/rehearsal/time";
import { respond, apply, addAvailability, deleteAvailability, createSelfProduction } from "./actions";
import { IS_SHIFT } from "@/lib/app";
import { getSettings } from "@/lib/rehearsal/profile";
import { googleConfigured } from "@/lib/google-calendar";
import { lineConfigured } from "@/lib/line";
import { lineLoginConfigured } from "@/lib/line-login";
import ConnectNudge, { type NudgeState } from "./ConnectNudge";

export const dynamic = "force-dynamic";

// 個人ビュー(要件 5.6): 全組織横断の「今日どこへ行くか」。シフト(ZAGUMIシフト)では確定した回とシフト希望の受付だけを扱う
export default async function MePage() {
  const me = await requireSessionUser("/me");
  const today = jstDateString();
  const { start: todayStart } = jstDayRange(today);
  const { end: rangeEnd } = jstDayRange(addDays(today, 13));
  const { end: farEnd } = jstDayRange(addDays(today, 90));
  const [orgs, sessions, openRequests, { data: availability }, personal, farSessions, settings, { data: identities }] = await Promise.all([
    listMyOrgs(me.id),
    listProfileSessions(me.id, todayStart, rangeEnd),
    openSubstitutionsFor(me.id),
    supabaseAdmin().from("rh_availability").select("*").eq("profile_id", me.id).gte("ends_at", todayStart).order("starts_at").limit(60),
    listPersonalProductions(me.id),
    listProfileSessions(me.id, todayStart, farEnd),
    getSettings(me.id),
    supabaseAdmin().from("core_identities").select("provider, mode").eq("profile_id", me.id),
  ]);
  // シフト希望の受付中(シフト制の公演で「入れる回」を聞かれているもの)。公演ごとにまとめる
  const candidates = (await listProfileSessions(me.id, todayStart, farEnd, false, true)).filter((s) => s.assignment === "candidate");
  const candidateGroups = new Map<string, typeof candidates>();
  for (const c of candidates) candidateGroups.set(c.productionId, [...(candidateGroups.get(c.productionId) ?? []), c]);
  const unansweredShifts = candidates.filter((c) => c.response === "pending").length;
  // 仮押さえの重複: 90 日先までで、仮押さえを含む予定同士が時間帯で重なるもの
  const active = farSessions.filter((s) => s.response !== "no" && s.status === "scheduled");
  const tentatives = active.filter((s) => s.tentative);
  const holdConflicts = tentatives
    .map((t) => ({ t, others: active.filter((o) => o.id !== t.id && overlaps(t.startsAt, t.endsAt, o.startsAt, o.endsAt)) }))
    .filter((x) => x.others.length > 0);
  const realOrgs = orgs.filter((o) => o.org.kind !== "personal");

  // 連携のおすすめ: 未連携で「連携しない」を選んでいない限り出し続ける。この環境で使えない連携は出さない
  const idents = (identities ?? []) as { provider: string; mode: string | null }[];
  const nudgeState = (connected: boolean, dismissedAt: string | null | undefined): NudgeState => (connected ? "connected" : dismissedAt ? "dismissed" : "pending");
  const nudgeItems = [
    ...(googleConfigured()
      ? [{
          key: "google" as const,
          title: "Google カレンダーと連携する",
          reason: IS_SHIFT
            ? "決まったシフトが、自分の Google カレンダーに自動で入ります。"
            : "召集された稽古や本番が自分の Google カレンダーに自動で入り、カレンダーで予定がある時間は空き状況に「不可」として反映されます。",
          href: "/api/google/connect?mode=cast",
          cta: "Google カレンダーと連携",
          ctaClass: "border border-line-strong bg-white text-fg hover:bg-surface-2",
          state: nudgeState(idents.some((i) => i.provider === "google_calendar" && i.mode === "cast"), settings.google_calendar_nudge_dismissed_at),
        }]
      : []),
    ...(lineConfigured() || lineLoginConfigured()
      ? [{
          key: "line" as const,
          title: "LINE と連携する",
          reason: IS_SHIFT
            ? "LINE で「希望」と送るだけでシフト希望を出せます。シフトの連絡も LINE で受け取れます。"
            : "召集や代役募集の連絡を LINE で受け取れ、LINE から予定の確認や出欠の回答ができます。",
          href: lineLoginConfigured() ? "/auth/line?mode=link" : "/me/settings#line",
          cta: lineLoginConfigured() ? "LINE と連携" : "連携のしかたを見る",
          ctaClass: "bg-[#06C755] text-white hover:opacity-90",
          state: nudgeState(idents.some((i) => i.provider === "line"), settings.line_nudge_dismissed_at),
        }]
      : []),
  ];

  const pending = sessions.filter((s) => s.response === "pending");
  const byDay = new Map<string, MemberSession[]>();
  for (const s of sessions) {
    const d = jstDateString(new Date(s.startsAt));
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const weekCount = sessions.filter((s) => jstDateString(new Date(s.startsAt)) < addDays(today, 7)).length;
  const btn = "rounded-lg px-3 py-1.5 text-xs font-semibold";
  const inputCls = "rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm";

  const todayList = byDay.get(today) ?? [];
  const tile = "rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-dim">{fmtDateLabel(today)}</p>
          <h1 className="text-2xl font-bold tracking-tight">こんにちは、{me.profile.display_name} さん</h1>
        </div>
        {!IS_SHIFT && <Link href="/me/availability" className="rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover">空き状況を伝える</Link>}
      </div>

      <ConnectNudge items={nudgeItems} />

      {/* 今日と数字 */}
      <section className="grid gap-3 sm:grid-cols-4">
        <div className={`${tile} sm:col-span-2`}>
          <p className="text-xs text-dim">今日</p>
          {todayList.length === 0 ? (
            <p className="mt-1 text-lg font-semibold text-fg-2">予定はありません</p>
          ) : (
            <div className="mt-1 space-y-1">
              {todayList.map((s) => (
                <p key={s.id} className="text-sm"><span className="font-mono text-fg">{fmtTime(s.startsAt)}</span> <span className="font-semibold">{s.productionName}</span><span className="text-muted">{s.title && ` ${s.title}`}{s.location && ` 📍${s.location}`}</span></p>
              ))}
            </div>
          )}
        </div>
        <div className={tile}><p className="text-xs text-dim">{IS_SHIFT ? "今週のシフト" : "今週の予定"}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{weekCount}<span className="ml-1 text-sm font-normal text-muted">件</span></p></div>
        <div className={tile}><p className="text-xs text-dim">{IS_SHIFT ? "未回答のシフト希望" : "未回答の召集"}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${(IS_SHIFT ? unansweredShifts : pending.length) ? "text-accent-text" : ""}`}>{IS_SHIFT ? unansweredShifts : pending.length}<span className="ml-1 text-sm font-normal text-muted">件</span></p></div>
      </section>

      {/* 所属 */}
      <section className="flex flex-wrap items-center gap-2 text-sm">
        {realOrgs.length === 0 && <span className="text-muted">{IS_SHIFT ? "まだどの座組にも参加していません。主催者から招待リンクを受け取ってください。" : "まだどの座組にも参加していません。主催者から招待リンクを受け取るか、下の「セルフ公演」で自分の予定を管理できます。"}</span>}
        {realOrgs.map((o) => (
          <Link key={o.org.id} href={`/o/${o.org.slug}`} className="rounded-full border border-line bg-surface px-3 py-1 hover:border-accent/50">
            {o.org.name} {isAdminRole(o.role) && <span className="text-xs text-accent-text">管理</span>}
          </Link>
        ))}
        <Link href="/orgs/new" className="rounded-full border border-dashed border-line-strong px-3 py-1 text-muted hover:text-fg">＋ 座組を作る</Link>
      </section>

      {!IS_SHIFT && holdConflicts.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-orange-500/40 bg-orange-500/5 p-4 text-sm">
          <h2 className="font-semibold text-orange-700">仮押さえが重なっています</h2>
          {holdConflicts.map(({ t, others }) => (
            <div key={t.id} className="rounded-xl border border-line bg-surface p-3">
              <p><span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-xs text-orange-700">仮</span> {fmtRange(t.startsAt, t.endsAt)} {t.orgName}／{t.productionName}{t.title && ` ${t.title}`}{t.respondBy && <span className="ml-2 text-xs text-muted">返答期限 {fmtDateLabel(t.respondBy)}</span>}</p>
              <p className="mt-1 text-xs text-muted">重なる予定: {others.map((o) => `${fmtRange(o.startsAt, o.endsAt)} ${o.orgName}／${o.productionName}${o.tentative ? "(仮)" : "(確定)"}`).join(" ／ ")}</p>
            </div>
          ))}
          <p className="text-xs text-dim">どちらかの主催者に早めに返答してください。確定した予定と重なる仮押さえは、主催者側の参加可否確認でも「重複」と表示されます。</p>
        </section>
      )}

      {candidates.length > 0 && (
        <section id="shifts" className="space-y-3 rounded-2xl border border-sky-500/40 bg-sky-500/5 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-sky-700">シフト希望の受付中</h2>
            <span className="text-xs text-muted">未回答 {unansweredShifts} 回。入れる回に「入れる」と答えてください。主催者が確定すると予定に載ります</span>
          </div>
          {[...candidateGroups.entries()].map(([pid, list]) => (
            <div key={pid} className="rounded-xl border border-line bg-surface p-3 text-sm">
              <p className="mb-2 font-medium">{list[0].orgName}／{list[0].productionName}</p>
              <div className="grid gap-1">
                {list.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line px-2 py-1.5">
                    <span><span className="font-mono">{fmtRange(s.startsAt, s.endsAt)}</span>{s.title && <span className="text-muted"> {s.title}</span>}{s.respondBy && <span className="ml-2 text-xs text-muted">期限 {fmtDateLabel(s.respondBy)}</span>}</span>
                    <span className="flex gap-1">
                      {(["yes", "maybe", "no"] as const).map((r) => (
                        <form key={r} action={respond.bind(null, s.id, r)}>
                          <button className={`rounded px-2 py-0.5 text-xs ${s.response === r ? (r === "yes" ? "bg-emerald-600 text-white" : r === "no" ? "bg-red-600 text-white" : "bg-fg text-surface") : "bg-surface-3 hover:bg-line-strong"}`}>{r === "yes" ? "入れる" : r === "maybe" ? "未定" : "入れない"}</button>
                        </form>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {(pending.length > 0 || openRequests.length > 0) && (
        <section className="space-y-3 rounded-2xl border border-accent/40 bg-accent/5 p-4">
          <h2 className="font-semibold text-accent-text">要対応</h2>
          {openRequests.map((r) => (
            <div key={r.requestId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
              <div>
                <p className="font-medium">代役募集: {r.absentName} さんの代わり</p>
                {r.session && (
                  <p className="text-fg-2">
                    {fmtRange(r.session.starts_at, r.session.ends_at)} {r.session.org_name}／{r.session.production_name}({SESSION_KIND_LABEL[r.session.kind]}){r.session.location && ` @${r.session.location}`}
                  </p>
                )}
                {r.reason && <p className="text-xs text-dim">{r.reason}</p>}
              </div>
              <form action={apply.bind(null, r.requestId)}><button className={`${btn} bg-accent text-accent-ink hover:bg-accent-hover`}>入れます</button></form>
            </div>
          ))}
          {pending.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
              <div>
                <p className="font-medium">{s.tentative && <span className="mr-1 rounded bg-orange-500/20 px-1.5 py-0.5 text-xs text-orange-700">仮</span>}{fmtRange(s.startsAt, s.endsAt)} {s.orgName}／{s.productionName}({SESSION_KIND_LABEL[s.kind]}){s.title && ` ${s.title}`}{s.respondBy && <span className="ml-2 text-xs text-muted">返答期限 {fmtDateLabel(s.respondBy)}</span>}</p>
                <p className="text-xs text-muted">{s.location && `@${s.location} `}{s.scenes.length > 0 && `シーン: ${s.scenes.map((x) => x.code).join(", ")}`}</p>
              </div>
              <div className="flex gap-2">
                <form action={respond.bind(null, s.id, "yes")}><button className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>参加</button></form>
                <form action={respond.bind(null, s.id, "maybe")}><button className={`${btn} bg-surface-3 hover:bg-line-strong`}>未定</button></form>
                <form action={respond.bind(null, s.id, "no")}><button className={`${btn} bg-surface-3 text-red-700 hover:bg-line-strong`}>不参加</button></form>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{IS_SHIFT ? "今日からのシフト(2週間・確定分)" : "今日からの予定(2週間)"}</h2>
        {sessions.length === 0 && <p className="text-muted">{IS_SHIFT ? "確定したシフトはありません。" : "予定はありません。"}</p>}
        {days.map((d) => {
          const list = byDay.get(d);
          if (!list) return null;
          return (
            <div key={d} className="rounded-xl border border-line bg-surface/60 p-3">
              <p className={`mb-2 text-sm font-semibold ${d === today ? "text-accent-text" : "text-fg-2"}`}>{d === today ? "今日 " : d === addDays(today, 1) ? "明日 " : ""}{fmtDateLabel(d)}</p>
              <div className="space-y-2">
                {list.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-start justify-between gap-2 text-sm">
                    <div>
                      <p>
                        <span className="font-mono text-fg">{fmtTime(s.startsAt)}〜{fmtTime(s.endsAt)}</span>{" "}
                        <span className={`rounded px-1.5 py-0.5 text-xs ${s.kind === "performance" ? "bg-rose-500/20 text-rose-700" : "bg-sky-500/20 text-sky-700"}`}>{SESSION_KIND_LABEL[s.kind]}</span>{" "}
                        {s.tentative && <span className="mr-1 rounded bg-orange-500/20 px-1.5 py-0.5 text-xs text-orange-700">仮</span>}
                        <span className="text-muted">{s.orgName}／</span><span className="font-medium">{s.productionName}</span>
                        {s.title && <span className="text-fg-2"> {s.title}</span>}
                        {s.shiftRole && <span className="ml-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-xs text-sky-700">{s.shiftRole}</span>}
                      </p>
                      <p className="text-xs text-muted">{s.location ? `📍 ${s.location}` : "📍 場所未定"}{s.scenes.length > 0 && ` ／ シーン: ${s.scenes.map((x) => `${x.code} ${x.name}`).join(", ")}`}</p>
                      {s.note && <p className="text-xs text-dim">{s.note}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs ${s.response === "yes" ? "text-emerald-600" : s.response === "no" ? "text-red-600" : "text-amber-600"}`}>{RESPONSE_LABEL[s.response]}</span>
                      {s.response !== "pending" && s.status === "scheduled" && (
                        <form action={respond.bind(null, s.id, s.response === "yes" ? "no" : "yes")}>
                          <button className="text-xs text-dim hover:text-fg hover:underline">{s.response === "yes" ? "不参加にする" : "参加にする"}</button>
                        </form>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {!IS_SHIFT && (
      <section id="self" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">セルフ公演</h2>
          {personal && <Link href={`/o/${personal.org.slug}`} className="text-xs text-muted hover:text-fg">一覧・共演者の招待 →</Link>}
        </div>
        <p className="text-sm text-muted">主催者が ZAGUMI を使っていない公演でも、届いた日程を自分で登録して予定に載せられます。日程表の貼り付けで一括登録でき、共演者を招待して一緒に管理したり、主催者が登録したら公演ごと引き渡したりできます。</p>
        {personal && personal.productions.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {personal.productions.map((p) => (
              <Link key={p.id} href={`/o/${personal.org.slug}/p/${p.id}`} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm hover:border-accent/50">
                <span className="font-medium">{p.name}</span>
                <span className="ml-2 text-xs text-dim">{PRODUCTION_STATUS_LABEL[p.status]}{p.opens_on && ` ／ 初日 ${p.opens_on}`} ／ {p.member_count}名</span>
              </Link>
            ))}
          </div>
        )}
        <form action={createSelfProduction} className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line-strong p-3">
          <input name="name" required placeholder="公演名(例: 冬公演『○○』)" className={inputCls} />
          <input name="default_location" placeholder="主な稽古場所(任意)" className={inputCls} />
          <input name="opens_on" type="date" title="初日(任意)" className={inputCls} />
          <button className="rounded-lg bg-surface-3 px-4 py-2 text-sm hover:bg-line-strong">セルフ公演を作る</button>
        </form>
      </section>
      )}

      {!IS_SHIFT && (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">空き時間の登録</h2>
        <p className="text-sm text-muted">所属するすべての劇団の日程調整に使われます(主催者には「来られる／来られない」の判定だけが見えます)。Google カレンダーを連携すると「予定あり」が自動で不可になります。</p>
        <form action={addAvailability} className="grid gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-6">
          <input name="date" type="date" required defaultValue={today} className={inputCls} />
          <select name="status" className={inputCls}>
            <option value="available">参加できる</option>
            <option value="unavailable">参加できない</option>
          </select>
          <input name="from" type="time" defaultValue="13:00" className={inputCls} />
          <input name="to" type="time" defaultValue="22:00" className={inputCls} />
          <label className="flex items-center gap-2 text-sm text-fg-2"><input name="all_day" type="checkbox" /> 終日</label>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover">登録</button>
          <input name="note" placeholder="メモ(例: 別公演の本番)" className={`${inputCls} sm:col-span-6`} />
        </form>
        <div className="space-y-1 text-sm">
          {((availability ?? []) as AvailabilityRow[]).map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded border border-line px-3 py-1.5">
              <span>
                <span className={a.status === "available" ? "text-emerald-600" : "text-red-600"}>{a.status === "available" ? "可" : "不可"}</span> {fmtRange(a.starts_at, a.ends_at)}
                {a.note && <span className="text-dim"> ({a.note})</span>}
                {a.source === "calendar" && <span className="ml-1 text-xs text-dim/70">Google</span>}
              </span>
              <form action={deleteAvailability.bind(null, a.id)}><button className="text-xs text-dim hover:text-red-600">削除</button></form>
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  );
}
