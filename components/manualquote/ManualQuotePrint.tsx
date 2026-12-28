"use client";

import { Fragment, useEffect } from "react";
import { createPortal } from "react-dom";
import { DocFacts, DocSection, DocShell, docAccent } from "@/components/print/DocShell";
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

function StopCell({ place, desc, kind }: { place: string; desc: string; kind: string }) {
  return (
    <>
      <span className={kind === "관광" ? "font-semibold" : "font-medium"}>{place}</span>
      {desc && <span className="block text-slate-600">{desc}</span>}
    </>
  );
}

/** 일정표 — 일자 | 지역 | 교통편 | 시간 | 일정 | 식사 (여행사 일정표 형식) */
function ItineraryTable({ q, accent }: { q: ManualQuote; accent: string }) {
  const days = filledDays(q);
  if (days.length === 0) return null;
  return (
    <DocSection title="여행 일정">
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className={`${th} w-14`}>일자</th>
            <th className={`${th} w-20`}>지역</th>
            <th className={`${th} w-16`}>교통편</th>
            <th className={`${th} w-12`}>시간</th>
            <th className={th}>일정</th>
            <th className={`${th} w-28`}>식사</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const n = q.days.indexOf(d) + 1;
            const date = dayDateLabel(q.startDate, n - 1);
            const stops = filledStops(d);
            const rows = Math.max(1, stops.length) + (d.hotel ? 1 : 0);
            const first = stops[0];
            return (
              <Fragment key={d.id}>
                <tr className="break-inside-avoid">
                  <td rowSpan={rows} className={`${td} text-center font-bold`} style={{ color: accent }}>
                    제{n}일
                    {date && <span className="block font-normal text-slate-600">{date}</span>}
                  </td>
                  <td rowSpan={rows} className={`${td} font-semibold`}>
                    {d.title}
                  </td>
                  <td className={td}>{first?.transport ?? ""}</td>
                  <td className={`${td} tabular-nums`}>{first?.time ?? ""}</td>
                  <td className={td}>{first ? <StopCell place={first.place} desc={first.desc} kind={STOP_KIND_LABEL[first.kind]} /> : null}</td>
                  <td rowSpan={rows} className={`${td} whitespace-pre-line`}>
                    {[d.breakfast && `조: ${d.breakfast}`, d.lunch && `중: ${d.lunch}`, d.dinner && `석: ${d.dinner}`].filter(Boolean).join("\n")}
                  </td>
                </tr>
                {stops.slice(1).map((x) => (
                  <tr key={x.id} className="break-inside-avoid">
                    <td className={td}>{x.transport}</td>
                    <td className={`${td} tabular-nums`}>{x.time}</td>
                    <td className={td}>
                      <StopCell place={x.place} desc={x.desc} kind={STOP_KIND_LABEL[x.kind]} />
                    </td>
                  </tr>
                ))}
                {d.hotel && (
                  <tr className="break-inside-avoid">
                    <td className={td} />
                    <td className={td} />
                    <td className={`${td} font-medium text-slate-700`}>HOTEL: {d.hotel}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[9.5px] text-slate-500">상기 일정은 항공 및 현지 사정에 의하여 변경될 수 있습니다.</p>
    </DocSection>
  );
}

/** 수기 견적서 본문 (고객용) */
export function ManualQuoteDoc({ q, company }: { q: ManualQuote; company: CompanyProfile }) {
  const { total, perPerson } = manualTotals(q);
  const accent = docAccent(company);
  const itemized = q.priceMode !== "total";
  const lines = q.lines.filter((l) => l.item.trim() || l.detail.trim() || lineAmount(l, q.rates) !== 0);
  const hotels = q.hotels.filter((h) => h.name.trim() || h.detail.trim() || hotelAmount(h, q.rates) !== 0);
  const tiers = tierPrices(q);
  const extra = extraPriceText(q);
  const facts = [
    { label: "받는 분", value: q.customer ? `${q.customer} 귀하` : "" },
    { label: "여행지", value: q.destination },
    { label: "여행 기간", value: q.period },
    { label: "인원", value: `${q.travelers}명` },
    { label: "견적 유효기간", value: q.validUntil ? `${q.validUntil}까지` : "" },
    { label: "담당", value: q.staff || [company.phone, company.email].filter(Boolean).join(" · ") },
  ].filter((r) => r.value);
  return (
    <DocShell title="견적서" subtitle={q.title || [q.destination, q.period].filter(Boolean).join(" · ") || "여행 견적"} company={company}>
      <DocFacts rows={facts} />

      <div className="rounded-lg border-2 px-4 py-3 break-inside-avoid" style={{ borderColor: accent }}>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] text-slate-500">
              {itemized ? "견적 합계" : "총 금액"} ({q.travelers}명)
            </p>
            <p className="text-xl font-bold tabular-nums" style={{ color: accent }}>
              {won(total)}
            </p>
          </div>
          {q.showPerPerson && (
            <div className="text-right">
              <p className="text-[11px] text-slate-500">1인 요금</p>
              <p className="text-lg font-bold tabular-nums text-slate-900">{won(perPerson)}</p>
            </div>
          )}
        </div>
        {extra && <p className="mt-1 border-t border-slate-100 pt-1 text-[10.5px] text-slate-600">{extra}</p>}
      </div>

      {tiers.length > 0 && (
        <DocSection title="인원별 1인 요금" keep>
          <table className="w-full border-collapse text-[10.5px]">
            <tbody>
              <tr>
                <th className={th}>인원</th>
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

      <ItineraryTable q={q} accent={accent} />

      {itemized && hotels.length > 0 && (
        <DocSection title="호텔" keep>
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="border-b border-emerald-200 bg-emerald-50 text-left">
                <th className="px-1.5 py-1">호텔</th>
                <th className="px-1.5 py-1">지역·등급·객실</th>
                <th className="w-14 px-1.5 py-1 text-right">박수</th>
                <th className="w-14 px-1.5 py-1 text-right">객실</th>
                <th className="w-24 px-1.5 py-1 text-right">1실 1박</th>
                <th className="w-28 px-1.5 py-1 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {hotels.map((h) => (
                <tr key={h.id} className="border-b border-slate-100 align-top">
                  <td className="px-1.5 py-1 font-medium">{h.name}</td>
                  <td className="px-1.5 py-1 text-slate-700">{h.detail}</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{h.nights}박</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{h.rooms}실</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{money(h.rate, h.currency)}</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{won(hotelAmount(h, q.rates))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </DocSection>
      )}

      {itemized && lines.length > 0 && (
        <DocSection title="견적 내역">
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="border-b border-emerald-200 bg-emerald-50 text-left">
                <th className="w-8 px-1.5 py-1 text-center">No</th>
                <th className="w-24 px-1.5 py-1">항목</th>
                <th className="px-1.5 py-1">내용</th>
                <th className="w-24 px-1.5 py-1 text-right">단가</th>
                <th className="w-16 px-1.5 py-1 text-right">수량</th>
                <th className="w-28 px-1.5 py-1 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.id} className="border-b border-slate-100 align-top">
                  <td className="px-1.5 py-1 text-center tabular-nums text-slate-500">{i + 1}</td>
                  <td className="px-1.5 py-1 font-medium">{l.item}</td>
                  <td className="px-1.5 py-1 text-slate-700">{l.detail}</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{money(l.unitPrice, l.currency)}</td>
                  <td className="px-1.5 py-1 text-right tabular-nums">
                    {l.qty}
                    {l.unit}
                  </td>
                  <td className={`px-1.5 py-1 text-right tabular-nums ${lineAmount(l, q.rates) < 0 ? "text-rose-700" : ""}`}>{won(lineAmount(l, q.rates))}</td>
                </tr>
              ))}
              <tr className="border-t-2 font-bold" style={{ borderColor: accent }}>
                <td className="px-1.5 py-1.5" colSpan={5}>
                  {hotels.length > 0 ? `합계 (호텔 ${won(hotels.reduce((a, h) => a + hotelAmount(h, q.rates), 0))} 포함)` : "합계"}
                </td>
                <td className="px-1.5 py-1.5 text-right tabular-nums">{won(total)}</td>
              </tr>
            </tbody>
          </table>
          {Object.keys(q.rates).length > 0 && (
            <p className="mt-1 text-[9.5px] text-slate-500">
              적용 환율:{" "}
              {Object.entries(q.rates)
                .map(([c, r]) => `1 ${c} = ${r.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}원`)
                .join(" · ")}
            </p>
          )}
        </DocSection>
      )}

      {(q.includes.trim() || q.excludes.trim()) && (
        <DocSection title={q.includes.trim() && q.excludes.trim() ? "포함·불포함" : q.includes.trim() ? "포함" : "불포함"} keep>
          <div className="grid grid-cols-2 gap-3">
            {q.includes.trim() && (
              <div>
                {q.excludes.trim() && <p className="font-semibold text-emerald-800">포함</p>}
                <ul className="list-disc pl-4">{textLines(q.includes).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            {q.excludes.trim() && (
              <div>
                {q.includes.trim() && <p className="font-semibold text-slate-600">불포함</p>}
                <ul className="list-disc pl-4 text-slate-700">{textLines(q.excludes).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
          </div>
        </DocSection>
      )}

      {q.notes.trim() && (
        <DocSection title="안내" keep>
          <ul className="list-disc pl-4 text-slate-700">{textLines(q.notes).map((x, i) => <li key={`${i}-${x}`}>{x}</li>)}</ul>
        </DocSection>
      )}

      {company.bankAccount && <p className="text-[10.5px] text-slate-600">입금 계좌: {company.bankAccount}</p>}
      <p className="text-[10px] text-slate-500">항공·호텔 요금은 예약 시점의 좌석·객실 상황과 환율에 따라 달라질 수 있으며, 예약 확정 시 최종 금액을 안내드립니다.</p>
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
