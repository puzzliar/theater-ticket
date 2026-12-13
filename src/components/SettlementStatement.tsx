import { yen } from "@/lib/format";
import { LINE_KIND_LABEL, netLabel, type LineKind, type SettlementLine, type SettlementTotals } from "@/lib/zagumi";
export { totalsFromRow } from "@/lib/zagumi";

// 精算書の明細表(主催の画面・本人の精算書・印刷で共通)
export default function SettlementStatement({
  lines,
  totals,
  withholding,
}: {
  lines: SettlementLine[];
  totals: SettlementTotals;
  withholding: boolean;
}) {
  const kinds: LineKind[] = ["fee", "reimbursement", "deduction"];
  return (
    <table className="w-full text-sm">
      <tbody>
        {kinds.map((k) => {
          const ls = lines.filter((l) => l.kind === k);
          return [
            <tr key={`${k}-h`} className="border-b border-neutral-800 print:border-neutral-400">
              <th colSpan={2} className="pt-3 pb-1 text-left text-xs font-semibold text-neutral-400 print:text-neutral-700">
                {LINE_KIND_LABEL[k]}
              </th>
            </tr>,
            ...(ls.length === 0
              ? [
                  <tr key={`${k}-none`}>
                    <td className="py-1 pl-2 text-neutral-600">なし</td>
                    <td />
                  </tr>,
                ]
              : ls.map((l, i) => (
                  <tr key={`${k}-${i}`}>
                    <td className="py-1 pl-2">
                      {l.label}
                      {l.detail && <span className="ml-2 text-xs text-neutral-500 print:text-neutral-600">{l.detail}</span>}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {k === "deduction" ? "−" : ""}
                      {yen(l.amount)}
                    </td>
                  </tr>
                ))),
          ];
        })}
        <tr className="border-t border-neutral-700 print:border-neutral-500">
          <td className="pt-3">報酬合計</td>
          <td className="pt-3 text-right tabular-nums">{yen(totals.grossFee)}</td>
        </tr>
        <tr>
          <td>
            源泉徴収税額
            <span className="ml-2 text-xs text-neutral-500 print:text-neutral-600">
              {withholding ? "報酬合計 × 10.21%(100万円超の部分は20.42%)" : "対象外"}
            </span>
          </td>
          <td className="text-right tabular-nums">−{yen(totals.withholdingTax)}</td>
        </tr>
        <tr>
          <td>立替・実費</td>
          <td className="text-right tabular-nums">{yen(totals.reimbursement)}</td>
        </tr>
        <tr>
          <td>控除</td>
          <td className="text-right tabular-nums">−{yen(totals.deduction)}</td>
        </tr>
        <tr className="border-t-2 border-neutral-600 text-base font-bold print:border-neutral-800">
          <td className="pt-2">{netLabel(totals.net)}</td>
          <td className={`pt-2 text-right tabular-nums ${totals.net < 0 ? "text-red-400 print:text-black" : "text-amber-400 print:text-black"}`}>
            {yen(Math.abs(totals.net))}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
