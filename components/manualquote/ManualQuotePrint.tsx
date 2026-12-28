"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { DocFacts, DocSection, DocShell, docAccent } from "@/components/print/DocShell";
import { lineAmount, manualTotals, textLines, won, type ManualQuote } from "@/lib/manualQuote";
import type { CompanyProfile } from "@/types";

/** 수기 견적서 본문 (인쇄·미리보기 같이 씀) */
export function ManualQuoteDoc({ q, company }: { q: ManualQuote; company: CompanyProfile }) {
  const { total, perPerson } = manualTotals(q);
  const accent = docAccent(company);
  const lines = q.lines.filter((l) => l.item.trim() || l.detail.trim() || lineAmount(l) !== 0);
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

      <div className="flex items-end justify-between rounded-lg border-2 px-4 py-3 break-inside-avoid" style={{ borderColor: accent }}>
        <div>
          <p className="text-[11px] text-slate-500">견적 합계 ({q.travelers}명)</p>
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
                <td className="px-1.5 py-1 text-right tabular-nums">{won(l.unitPrice)}</td>
                <td className="px-1.5 py-1 text-right tabular-nums">
                  {l.qty}
                  {l.unit}
                </td>
                <td className={`px-1.5 py-1 text-right tabular-nums ${lineAmount(l) < 0 ? "text-rose-700" : ""}`}>{won(lineAmount(l))}</td>
              </tr>
            ))}
            <tr className="border-t-2 font-bold" style={{ borderColor: accent }}>
              <td className="px-1.5 py-1.5" colSpan={5}>
                합계
              </td>
              <td className="px-1.5 py-1.5 text-right tabular-nums">{won(total)}</td>
            </tr>
          </tbody>
        </table>
      </DocSection>

      {(q.includes.trim() || q.excludes.trim()) && (
        <DocSection title={q.includes.trim() && q.excludes.trim() ? "포함·불포함" : q.includes.trim() ? "포함" : "불포함"} keep>
          <div className="grid grid-cols-2 gap-3">
            {q.includes.trim() && (
              <div>
                <p className="font-semibold text-emerald-800">포함</p>
                <ul className="list-disc pl-4">{textLines(q.includes).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            {q.excludes.trim() && (
              <div>
                <p className="font-semibold text-slate-600">불포함</p>
                <ul className="list-disc pl-4 text-slate-700">{textLines(q.excludes).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
          </div>
        </DocSection>
      )}

      {q.schedule.trim() && (
        <DocSection title="일정 요약">
          <ol className="space-y-0.5">{textLines(q.schedule).map((x, i) => <li key={`${i}-${x}`}>{x}</li>)}</ol>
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

/** 인쇄 영역에 그려 브라우저 인쇄(PDF 저장)로 넘긴다 */
export function ManualQuotePrint({ q, company, onDone }: { q: ManualQuote; company: CompanyProfile; onDone: () => void }) {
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
    <div className="print-root" data-doc="manual-quote">
      <ManualQuoteDoc q={q} company={company} />
    </div>,
    document.body,
  );
}
