"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { DocSection, DocShell, docAccent } from "@/components/print/DocShell";
import {
  STOP_KIND_LABEL,
  dayDateLabel,
  extraPriceText,
  filledDays,
  filledStops,
  hotelAmount,
  hotelCost,
  lineAmount,
  lineCost,
  manualTotals,
  money,
  textLines,
  tierPrices,
  won,
  type ManualQuote,
} from "@/lib/manualQuote";
import type { CompanyProfile } from "@/types";

export type ManualPrintKind = "customer" | "review";

const th = "border border-slate-300 bg-emerald-50 px-1.5 py-1 text-left font-semibold";
const td = "border border-slate-200 px-1.5 py-1 align-top";

/** 일정표 — 하루 한 줄: 일자 | 지역 | 세부 일정(시간·장소·설명·교통편, 숙박) | 식사. 빈 칸이 생기지 않게 코스를 한 칸에 촘촘히 적는다 */
function ItineraryTable({ q, accent }: { q: ManualQuote; accent: string }) {
  const days = filledDays(q);
  if (days.length === 0) return null;
  return (
    <DocSection title="여행 일정">
      <table className="w-full border-collapse text-[10px] leading-[1.45]">
        <thead>
          <tr>
            <th className={`${th} w-[13mm] text-center`}>일자</th>
            <th className={`${th} w-[24mm]`}>지역</th>
            <th className={th}>
              세부 일정 <span className="font-normal text-slate-500">(시간 · 장소 · 교통편)</span>
            </th>
            <th className={`${th} w-[30mm]`}>식사</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const n = q.days.indexOf(d) + 1;
            const date = dayDateLabel(q.startDate, n - 1);
            const stops = filledStops(d);
            const meals = [
              ["조", d.breakfast],
              ["중", d.lunch],
              ["석", d.dinner],
            ].filter(([, v]) => v);
            return (
              <tr key={d.id}>
                <td className={`${td} text-center font-bold`} style={{ color: accent }}>
                  제{n}일
                  {date && <span className="block text-[9px] font-normal text-slate-500">{date}</span>}
                </td>
                <td className={`${td} font-semibold`}>{d.title}</td>
                <td className={`${td} py-1`}>
                  <ul className="space-y-0.5">
                    {stops.map((x) => (
                      <li key={x.id} className="flex gap-1.5">
                        <span className="w-[8mm] shrink-0 tabular-nums text-slate-500">{x.time}</span>
                        <span className="min-w-0 flex-1">
                          <span className={STOP_KIND_LABEL[x.kind] === "관광" ? "font-semibold" : "font-medium"}>{x.place}</span>
                          {x.desc && <span className="text-slate-600"> — {x.desc}</span>}
                        </span>
                        {x.transport && <span className="shrink-0 text-[9px] text-slate-500">{x.transport}</span>}
                      </li>
                    ))}
                  </ul>
                  {d.hotel && (
                    <p className={`${stops.length ? "mt-1 border-t border-dashed border-slate-200 pt-0.5" : ""} font-medium text-slate-700`}>
                      HOTEL: {d.hotel}
                    </p>
                  )}
                </td>
                <td className={td}>
                  {meals.map(([k, v]) => (
                    <span key={k} className="block">
                      {k}: {v}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-0.5 text-[9px] text-slate-500">상기 일정은 항공 및 현지 사정에 의하여 변경될 수 있습니다.</p>
    </DocSection>
  );
}

/** 수기 견적서 본문 (고객용) */
export function ManualQuoteDoc({ q, company }: { q: ManualQuote; company: CompanyProfile }) {
  const { total, perPerson } = manualTotals(q);
  const accent = docAccent(company);
  const itemized = q.priceMode !== "total";
  const lines = q.lines.filter((l) => l.item.trim() || l.detail.trim() || lineAmount(l, q.rates) !== 0);
  // 요금을 안 적은 호텔은 금액표에 0원으로 넣지 않는다 (일정의 HOTEL 줄에는 나온다)
  const hotels = q.hotels.filter((h) => hotelAmount(h, q.rates) !== 0);
  const tiers = tierPrices(q);
  const extra = extraPriceText(q);
  const facts = [
    { label: "받는 분", value: q.customer ? `${q.customer} 귀하` : "" },
    { label: "여행지", value: q.destination },
    { label: "여행 기간", value: q.period },
    { label: "인원", value: `${q.travelers}명` },
    { label: "유효기간", value: q.validUntil ? `${q.validUntil}까지` : "" },
    { label: "담당", value: q.staff || [company.phone, company.email].filter(Boolean).join(" · ") },
  ].filter((r) => r.value);
  const rows = [
    ...hotels.map((h) => ({
      id: h.id,
      item: "호텔",
      detail: [h.name, h.detail].filter((x) => x.trim()).join(" · "),
      unit: money(h.rate, h.currency),
      qty: `${h.rooms}실 × ${h.nights}박`,
      amount: hotelAmount(h, q.rates),
    })),
    ...lines.map((l) => ({ id: l.id, item: l.item, detail: l.detail, unit: money(l.unitPrice, l.currency), qty: `${l.qty}${l.unit}`, amount: lineAmount(l, q.rates) })),
  ];
  const hasIn = q.includes.trim() !== "";
  const hasEx = q.excludes.trim() !== "";
  return (
    <DocShell title="견적서" subtitle={q.title || [q.destination, q.period].filter(Boolean).join(" · ") || "여행 견적"} company={company} compact>
      <div className="grid grid-cols-[1fr_58mm] overflow-hidden rounded-lg border break-inside-avoid" style={{ borderColor: accent }}>
        <dl className="grid grid-cols-2 content-center gap-x-4 gap-y-1 px-3 py-2.5">
          {facts.map((r) => (
            <div key={r.label} className="flex min-w-0 gap-2">
              <dt className="w-[15mm] shrink-0 text-slate-500">{r.label}</dt>
              <dd className="min-w-0 font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col justify-center px-3 py-2.5 text-right" style={{ background: `${accent}12` }}>
          <p className="text-[10px] text-slate-500">
            {itemized ? "견적 합계" : "총 금액"} ({q.travelers}명)
          </p>
          <p className="text-xl font-bold leading-tight tabular-nums" style={{ color: accent }}>
            {won(total)}
          </p>
          {q.showPerPerson && (
            <p className="mt-0.5 text-[11px] text-slate-700">
              1인 <b className="text-[13px] tabular-nums text-slate-900">{won(perPerson)}</b>
            </p>
          )}
        </div>
        {extra && <p className="col-span-2 border-t border-slate-100 px-3 py-1 text-[10px] text-slate-600">{extra}</p>}
      </div>

      <ItineraryTable q={q} accent={accent} />

      {itemized && rows.length > 0 && (
        <DocSection title="견적 내역">
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr>
                <th className={`${th} w-7 text-center`}>No</th>
                <th className={`${th} w-[22mm]`}>항목</th>
                <th className={th}>내용</th>
                <th className={`${th} w-[24mm] text-right`}>단가</th>
                <th className={`${th} w-[22mm] text-right`}>수량</th>
                <th className={`${th} w-[26mm] text-right`}>금액</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td className={`${td} text-center tabular-nums text-slate-500`}>{i + 1}</td>
                  <td className={`${td} font-medium`}>{r.item}</td>
                  <td className={`${td} text-slate-700`}>{r.detail}</td>
                  <td className={`${td} text-right tabular-nums`}>{r.unit}</td>
                  <td className={`${td} text-right tabular-nums`}>{r.qty}</td>
                  <td className={`${td} text-right tabular-nums ${r.amount < 0 ? "text-rose-700" : ""}`}>{won(r.amount)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className={`${td} border-t-2`} style={{ borderTopColor: accent }} colSpan={5}>
                  합계 ({q.travelers}명){q.showPerPerson ? ` · 1인 ${won(perPerson)}` : ""}
                </td>
                <td className={`${td} border-t-2 text-right tabular-nums`} style={{ borderTopColor: accent, color: accent }}>
                  {won(total)}
                </td>
              </tr>
            </tbody>
          </table>
          {Object.keys(q.rates).length > 0 && (
            <p className="mt-0.5 text-[9px] text-slate-500">
              적용 환율:{" "}
              {Object.entries(q.rates)
                .map(([c, r]) => `1 ${c} = ${r.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}원`)
                .join(" · ")}
            </p>
          )}
        </DocSection>
      )}

      {tiers.length > 0 && (
        <DocSection title="인원별 1인 요금" keep>
          <table className="w-full border-collapse text-[10px]">
            <tbody>
              <tr>
                <th className={`${th} w-[22mm]`}>인원</th>
                {tiers.map((t) => (
                  <td key={t.pax} className={`${td} text-center tabular-nums`}>
                    {t.pax}명
                  </td>
                ))}
              </tr>
              <tr>
                <th className={th}>1인 요금</th>
                {tiers.map((t) => (
                  <td key={t.pax} className={`${td} text-center font-semibold tabular-nums`}>
                    {won(t.perPerson)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </DocSection>
      )}

      {(hasIn || hasEx) && (
        <div className={`grid gap-3 break-inside-avoid ${hasIn && hasEx ? "grid-cols-2" : ""}`}>
          {hasIn && (
            <DocSection title="포함 사항">
              <ul className="list-disc pl-4 text-[10.5px]">{textLines(q.includes).map((x) => <li key={x}>{x}</li>)}</ul>
            </DocSection>
          )}
          {hasEx && (
            <DocSection title="불포함 사항">
              <ul className="list-disc pl-4 text-[10.5px] text-slate-700">{textLines(q.excludes).map((x) => <li key={x}>{x}</li>)}</ul>
            </DocSection>
          )}
        </div>
      )}

      {q.notes.trim() && (
        <DocSection title="안내" keep>
          <ul className="list-disc pl-4 text-[10.5px] text-slate-700">{textLines(q.notes).map((x, i) => <li key={`${i}-${x}`}>{x}</li>)}</ul>
        </DocSection>
      )}

      <div className="rounded-md bg-slate-50 px-3 py-1.5 text-[9.5px] leading-4 text-slate-600 break-inside-avoid">
        {company.bankAccount && <p className="font-medium text-slate-700">입금 계좌: {company.bankAccount}</p>}
        <p>항공·호텔 요금은 예약 시점의 좌석·객실 상황과 환율에 따라 달라질 수 있으며, 예약 확정 시 최종 금액을 안내드립니다.</p>
      </div>
    </DocShell>
  );
}

/** 내부 검토서 — 줄마다 원가·판매가·마진 (고객에게 보내지 않는다) */
export function ManualQuoteReviewDoc({ q, company }: { q: ManualQuote; company: CompanyProfile }) {
  const t = manualTotals(q);
  const rows = [
    ...q.hotels.filter((h) => h.name.trim() || hotelAmount(h, q.rates)).map((h) => ({ id: h.id, item: `호텔 ${h.name}`, detail: `${h.rooms}실 × ${h.nights}박${h.currency ? ` (${h.currency})` : ""}`, sell: hotelAmount(h, q.rates), cost: hotelCost(h, q.rates) })),
    ...q.lines.filter((l) => l.item.trim() || lineAmount(l, q.rates)).map((l) => ({ id: l.id, item: l.item, detail: `${l.detail ? `${l.detail} · ` : ""}${l.qty}${l.unit}${l.currency ? ` (${l.currency})` : ""}`, sell: lineAmount(l, q.rates), cost: lineCost(l, q.rates) })),
  ];
  const rate = (m: number, s: number) => (s > 0 ? `${Math.round((m / s) * 1000) / 10}%` : "-");
  return (
    <DocShell title="내부 검토서 (원가·마진)" subtitle={[q.title || q.destination || "수기 견적", q.customer, `${q.travelers}명`].filter(Boolean).join(" · ")} company={company}>
      <p className="rounded-md bg-rose-50 px-2 py-1 text-[10.5px] font-semibold text-rose-800">사내용 — 고객에게 보내지 마세요.</p>
      {t.uncosted > 0 && <p className="text-[10.5px] font-semibold text-amber-800">원가를 안 적은 줄 {t.uncosted}개 — 그 줄은 판매가 전부가 마진으로 잡혀 실제보다 크게 보입니다.</p>}
      <DocSection title="원가·판매가·마진">
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr>
              <th className={th}>항목</th>
              <th className={th}>내용</th>
              <th className={`${th} text-right`}>원가</th>
              <th className={`${th} text-right`}>판매가</th>
              <th className={`${th} text-right`}>마진</th>
              <th className={`${th} text-right`}>마진율</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{r.item}</td>
                <td className={td}>{r.detail}</td>
                <td className={`${td} text-right tabular-nums`}>{r.cost ? won(r.cost) : "-"}</td>
                <td className={`${td} text-right tabular-nums`}>{won(r.sell)}</td>
                <td className={`${td} text-right tabular-nums ${r.cost && r.sell - r.cost < 0 ? "text-rose-700" : ""}`}>{r.cost ? won(r.sell - r.cost) : "-"}</td>
                <td className={`${td} text-right tabular-nums`}>{r.cost ? rate(r.sell - r.cost, r.sell) : "-"}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={td} colSpan={2}>
                {q.priceMode === "total" ? "합계 (고객에게는 전체 금액만)" : "합계"}
              </td>
              <td className={`${td} text-right tabular-nums`}>{won(t.cost)}</td>
              <td className={`${td} text-right tabular-nums`}>{won(t.total)}</td>
              <td className={`${td} text-right tabular-nums ${t.margin < 0 ? "text-rose-700" : ""}`}>{t.cost ? won(t.margin) : "-"}</td>
              <td className={`${td} text-right tabular-nums`}>{t.cost ? rate(t.margin, t.total) : "-"}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-1 text-[10px] text-slate-500">
          1인 판매가 {won(t.perPerson)} · 1인 원가 {won(Math.round(t.cost / Math.max(1, q.travelers)))}
          {Object.keys(q.rates).length > 0 &&
            ` · 환율 ${Object.entries(q.rates)
              .map(([c, r]) => `${c} ${r}`)
              .join(", ")}`}
        </p>
      </DocSection>
    </DocShell>
  );
}

/** 인쇄 영역에 그려 브라우저 인쇄(PDF 저장)로 넘긴다 */
export function ManualQuotePrint({ q, company, kind, onDone }: { q: ManualQuote; company: CompanyProfile; kind: ManualPrintKind; onDone: () => void }) {
  useEffect(() => {
    const done = () => onDone();
    window.addEventListener("afterprint", done);
    const timer = window.setTimeout(() => window.print(), 80);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [onDone]);
  return createPortal(
    <div className="print-root" data-doc={kind === "review" ? "manual-quote-review" : "manual-quote"}>
      {kind === "review" ? <ManualQuoteReviewDoc q={q} company={company} /> : <ManualQuoteDoc q={q} company={company} />}
    </div>,
    document.body,
  );
}
