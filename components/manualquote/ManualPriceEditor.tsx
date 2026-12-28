"use client";

import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  MANUAL_CURRENCIES,
  QUICK_LINES,
  blankHotel,
  blankLine,
  foreignCurrencies,
  hotelAmount,
  lineAmount,
  manualTotals,
  missingRates,
  parseAmount,
  roomsFor,
  tierPrices,
  won,
  type ManualHotel,
  type ManualQuote,
  type ManualQuoteLine,
} from "@/lib/manualQuote";

export const field = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30";
const small = "text-[11px] text-slate-500";

/** 금액 칸 — "120만", "1,200,000", "-5만"으로 적어도 되고, 칸을 나가면 쉼표 숫자로 정리한다 */
export function AmountInput({ value, onChange, label, placeholder = "0" }: { value: number; onChange: (n: number) => void; label: string; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className={`${field} text-right tabular-nums`}
      value={draft ?? (value ? value.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "")}
      placeholder={placeholder}
      // 누르면 전체 선택 — 새로 치면 바로 바뀐다 (쉼표가 있어도 읽으므로 글자는 그대로 둔다)
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseAmount(e.target.value));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function NumberInput({ value, onChange, label, min = 0 }: { value: number; onChange: (n: number) => void; label: string; min?: number }) {
  return <input type="number" min={min} step="any" aria-label={label} className={`${field} text-right tabular-nums`} value={value} onChange={(e) => onChange(Math.max(min, Number(e.target.value) || 0))} />;
}

function CurrencySelect({ value, onChange, label }: { value?: string; onChange: (c: string | undefined) => void; label: string }) {
  return (
    <select aria-label={label} className={field} value={value ?? "KRW"} onChange={(e) => onChange(e.target.value === "KRW" ? undefined : e.target.value)}>
      {MANUAL_CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {c === "KRW" ? "원" : c}
        </option>
      ))}
    </select>
  );
}

/** 칸 너비 — 원가·통화 칸을 켤 때만 늘린다 */
function columns(base: string[], fx: boolean, cost: boolean, priceAt: number): string {
  const cols = [...base];
  if (cost) cols.splice(priceAt + 1, 0, "6.5rem");
  if (fx) cols.splice(priceAt, 0, "4.25rem");
  return cols.join(" ");
}

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : "-");

interface Props {
  q: ManualQuote;
  set: (patch: Partial<ManualQuote>) => void;
  notify: (text: string) => void;
}

/** 수기 견적서 — 호텔·비용 항목(원가·외화) / 전체 금액만, 인원별 요금표, 아동·싱글 차지, 합계 */
export function ManualPriceEditor({ q, set, notify }: Props) {
  const [fxOpen, setFxOpen] = useState(false);
  const fx = fxOpen || foreignCurrencies(q).length > 0;
  const cost = q.showCost;
  const totals = manualTotals(q);
  const itemized = q.priceMode === "items";
  const tiers = tierPrices(q);
  const missing = missingRates(q);

  const setLine = (id: string, patch: Partial<ManualQuoteLine>) => set({ lines: q.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const setHotel = (id: string, patch: Partial<ManualHotel>) => set({ hotels: q.hotels.map((h) => (h.id === id ? { ...h, ...patch } : h)) });

  /** 일정의 숙박 칸에 적은 호텔로 호텔 줄 만들기 (같은 호텔 연박은 박수를 더한다) */
  const hotelsFromDays = () => {
    const names = q.days.map((d) => d.hotel.trim()).filter(Boolean);
    if (names.length === 0) {
      notify("일정의 「숙박」 칸에 호텔 이름을 먼저 적어 주세요.");
      return;
    }
    const nights = new Map<string, number>();
    for (const n of names) nights.set(n, (nights.get(n) ?? 0) + 1);
    const known = new Map(q.hotels.map((h) => [h.name.trim(), h]));
    const next = [...nights].map(([name, n]) => ({ ...(known.get(name) ?? blankHotel(n, roomsFor(q.travelers))), name, nights: n }));
    set({ hotels: [...next, ...q.hotels.filter((h) => !nights.has(h.name.trim()) && (h.name.trim() || h.rate))] });
    notify(`일정의 숙박으로 호텔 ${nights.size}곳을 채웠습니다. 1실 1박 요금을 넣으세요.`);
  };

  const fetchRate = async (code: string) => {
    try {
      const res = await fetch(`/api/fx?code=${code}`);
      const body = (await res.json()) as { krwPerUnit?: number; error?: { message?: string } };
      if (!res.ok || !body.krwPerUnit) throw new Error(body.error?.message || "환율을 가져오지 못했습니다.");
      set({ rates: { ...q.rates, [code]: Math.round(body.krwPerUnit * 10000) / 10000 } });
      notify(`${code} 오늘 환율 ${body.krwPerUnit.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}원을 넣었습니다.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "환율을 가져오지 못했습니다. 직접 넣어 주세요.");
    }
  };

  const hotelCols = columns(["minmax(0,1.3fr)", "minmax(0,1.3fr)", "3.5rem", "3.5rem", "6.5rem", "6.5rem", "1.5rem"], fx, cost, 4);
  const lineCols = columns(["minmax(0,1fr)", "minmax(0,1.6fr)", "6.5rem", "4rem", "3.5rem", "6.5rem", "1.5rem"], fx, cost, 2);
  const gridStyle = (cols: string) => ({ "--cols": cols }) as CSSProperties;
  const gridCls = "sm:[grid-template-columns:var(--cols)]";

  return (
    <section aria-label="금액" className="space-y-3 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-slate-800">금액</b>
        <div role="radiogroup" aria-label="금액 내는 방법" className="flex gap-1">
          {(
            [
              ["items", "호텔·비용 항목별로"],
              ["total", "전체 금액만"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={q.priceMode === id}
              onClick={() => set({ priceMode: id })}
              className={`rounded-full border px-3 py-1 font-medium ${q.priceMode === id ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:border-indigo-300"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto flex flex-wrap gap-3 text-[11px] text-slate-600">
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={cost} onChange={(e) => set({ showCost: e.target.checked })} />
            원가·마진 (내부)
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={fx} disabled={foreignCurrencies(q).length > 0} onChange={(e) => setFxOpen(e.target.checked)} />
            외화 단가
          </label>
        </span>
      </div>

      {itemized ? (
        <>
          <div aria-label="호텔" role="group" className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-slate-700">호텔</b>
              <span className={small}>1실 1박 요금 × 객실 수 × 박수</span>
              <button type="button" onClick={hotelsFromDays} className="ml-auto rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                일정의 숙박으로 채우기
              </button>
            </div>
            <div style={gridStyle(hotelCols)} className={`hidden gap-1.5 text-[10.5px] text-slate-500 sm:grid ${gridCls}`}>
              <span>호텔 이름</span>
              <span>지역·등급·객실</span>
              <span className="text-right">박수</span>
              <span className="text-right">객실 수</span>
              {fx && <span>통화</span>}
              <span className="text-right">1실 1박</span>
              {cost && <span className="text-right">원가 1실 1박</span>}
              <span className="text-right">금액</span>
              <span />
            </div>
            <ol className="space-y-2 sm:space-y-1">
              {q.hotels.map((h, i) => (
                <li key={h.id} style={gridStyle(hotelCols)} className={`grid grid-cols-2 gap-1.5 rounded-md border border-slate-100 p-1.5 sm:items-center sm:border-0 sm:p-0 ${gridCls}`}>
                  <input aria-label={`호텔 ${i + 1} 이름`} className={field} value={h.name} onChange={(e) => setHotel(h.id, { name: e.target.value })} placeholder="호텔 이름" />
                  <input aria-label={`호텔 ${i + 1} 내용`} className={field} value={h.detail} onChange={(e) => setHotel(h.id, { detail: e.target.value })} placeholder="예) 하카타 4성 · 트윈" />
                  <NumberInput label={`호텔 ${i + 1} 박수`} value={h.nights} onChange={(nights) => setHotel(h.id, { nights })} />
                  <NumberInput label={`호텔 ${i + 1} 객실 수`} value={h.rooms} onChange={(rooms) => setHotel(h.id, { rooms })} />
                  {fx && <CurrencySelect label={`호텔 ${i + 1} 통화`} value={h.currency} onChange={(currency) => setHotel(h.id, { currency })} />}
                  <AmountInput label={`호텔 ${i + 1} 1실 1박 요금`} value={h.rate} onChange={(rate) => setHotel(h.id, { rate })} />
                  {cost && <AmountInput label={`호텔 ${i + 1} 원가`} value={h.cost ?? 0} onChange={(c) => setHotel(h.id, { cost: c })} placeholder="원가" />}
                  <span className="self-center text-right font-semibold tabular-nums text-slate-800" aria-label={`호텔 ${i + 1} 금액`}>
                    {won(hotelAmount(h, q.rates))}
                  </span>
                  <button type="button" aria-label={`호텔 ${i + 1} 빼기`} onClick={() => set({ hotels: q.hotels.filter((x) => x.id !== h.id) })} className="justify-self-end rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => set({ hotels: [...q.hotels, blankHotel(1, roomsFor(q.travelers))] })} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              호텔 추가
            </button>
          </div>

          <div aria-label="비용 항목" role="group" className="space-y-1.5 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1">
              <b className="mr-1 text-slate-700">비용 항목</b>
              {QUICK_LINES.map((x) => (
                <button key={x.item} type="button" title={x.hint} onClick={() => set({ lines: [...q.lines, blankLine(x.item, x.unit)] })} className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                  + {x.item}
                </button>
              ))}
            </div>
            <div style={gridStyle(lineCols)} className={`hidden gap-1.5 text-[10.5px] text-slate-500 sm:grid ${gridCls}`}>
              <span>항목</span>
              <span>내용</span>
              {fx && <span>통화</span>}
              <span className="text-right">단가</span>
              {cost && <span className="text-right">원가 단가</span>}
              <span className="text-right">수량</span>
              <span>단위</span>
              <span className="text-right">금액</span>
              <span />
            </div>
            <ol className="space-y-2 sm:space-y-1">
              {q.lines.map((l, i) => (
                <li key={l.id} style={gridStyle(lineCols)} className={`grid grid-cols-2 gap-1.5 rounded-md border border-slate-100 p-1.5 sm:items-center sm:border-0 sm:p-0 ${gridCls}`}>
                  <input aria-label={`${i + 1}번 항목`} className={field} value={l.item} onChange={(e) => setLine(l.id, { item: e.target.value })} placeholder="항목" />
                  <input aria-label={`${i + 1}번 내용`} className={field} value={l.detail} onChange={(e) => setLine(l.id, { detail: e.target.value })} placeholder="내용 (선택)" />
                  {fx && <CurrencySelect label={`${i + 1}번 통화`} value={l.currency} onChange={(currency) => setLine(l.id, { currency })} />}
                  <AmountInput label={`${i + 1}번 단가`} value={l.unitPrice} onChange={(unitPrice) => setLine(l.id, { unitPrice })} />
                  {cost && <AmountInput label={`${i + 1}번 원가`} value={l.cost ?? 0} onChange={(c) => setLine(l.id, { cost: c })} placeholder="원가" />}
                  <input type="number" step="any" aria-label={`${i + 1}번 수량`} className={`${field} text-right tabular-nums`} value={l.qty} onChange={(e) => setLine(l.id, { qty: Number(e.target.value) || 0 })} />
                  <input aria-label={`${i + 1}번 단위`} className={field} value={l.unit} onChange={(e) => setLine(l.id, { unit: e.target.value })} />
                  <span className={`self-center text-right font-semibold tabular-nums ${lineAmount(l, q.rates) < 0 ? "text-rose-700" : "text-slate-800"}`} aria-label={`${i + 1}번 금액`}>
                    {won(lineAmount(l, q.rates))}
                  </span>
                  <button type="button" aria-label={`${i + 1}번 줄 빼기`} onClick={() => set({ lines: q.lines.filter((x) => x.id !== l.id) })} className="justify-self-end rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => set({ lines: [...q.lines, blankLine()] })} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
              <Plus className="h-3.5 w-3.5" aria-hidden />줄 추가
            </button>
          </div>

          {foreignCurrencies(q).length > 0 && (
            <div aria-label="환율" role="group" className="flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-2 py-1.5">
              <b className="text-amber-900">환율</b>
              {foreignCurrencies(q).map((c) => (
                <span key={c} className="flex items-center gap-1">
                  <span className="text-slate-600">1 {c} =</span>
                  <span className="w-24">
                    <AmountInput label={`${c} 환율`} value={q.rates[c] ?? 0} onChange={(v) => set({ rates: { ...q.rates, [c]: v } })} placeholder="원" />
                  </span>
                  <span className="text-slate-600">원</span>
                  <button type="button" onClick={() => void fetchRate(c)} className="inline-flex items-center gap-0.5 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[11px] text-amber-900 hover:bg-amber-100">
                    <RefreshCw className="h-3 w-3" aria-hidden />
                    오늘 환율
                  </button>
                </span>
              ))}
              {missing.length > 0 && (
                <span role="alert" className="text-[11px] font-semibold text-rose-700">
                  {missing.join("·")} 환율을 넣어야 금액에 들어갑니다.
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <div aria-label="전체 금액 적기" role="group" className="grid gap-2 sm:grid-cols-[auto_12rem] sm:items-end">
          <div role="radiogroup" aria-label="적는 금액" className="flex flex-wrap gap-1">
            {(
              [
                ["total", `총액 (${q.travelers}명 전체)`],
                ["perPerson", "1인 요금"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={q.fixedBasis === id}
                onClick={() => set({ fixedBasis: id })}
                className={`rounded-full border px-3 py-1 ${q.fixedBasis === id ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:border-emerald-300"}`}
              >
                {label}
              </button>
            ))}
            <span className={`${small} w-full`}>호텔·비용 항목 없이 이 금액만 견적서에 냅니다 (적어 둔 항목은 지우지 않고 남겨 둡니다).</span>
          </div>
          <AmountInput label={q.fixedBasis === "perPerson" ? "1인 요금 금액" : "전체 금액"} value={q.fixedAmount} onChange={(fixedAmount) => set({ fixedAmount })} placeholder="예) 189만" />
        </div>
      )}

      {/* 인원별 요금표 · 아동 · 싱글 차지 */}
      <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className={small}>인원별 1인 요금표 (인원, 쉼표로)</span>
          <input aria-label="인원별 요금표 인원" className={field} value={q.tiers} onChange={(e) => set({ tiers: e.target.value })} placeholder="예) 10, 15, 20" disabled={!itemized} />
        </label>
        <label className="grid gap-1">
          <span className={small}>아동 1인 요금 (안내용)</span>
          <AmountInput label="아동 1인 요금" value={q.childPrice} onChange={(childPrice) => set({ childPrice })} placeholder="없으면 비움" />
        </label>
        <label className="grid gap-1">
          <span className={small}>싱글 차지 · 1인 1실 추가 (안내용)</span>
          <AmountInput label="싱글 차지" value={q.singleSupplement} onChange={(singleSupplement) => set({ singleSupplement })} placeholder="없으면 비움" />
        </label>
        {tiers.length > 0 && (
          <table aria-label="인원별 1인 요금" className="text-[11px] sm:col-span-3">
            <tbody>
              <tr className="text-slate-500">
                <th className="pr-3 text-left font-normal">인원</th>
                {tiers.map((t) => (
                  <td key={t.pax} className="px-2 text-right tabular-nums">
                    {t.pax}명
                  </td>
                ))}
              </tr>
              <tr>
                <th className="pr-3 text-left font-normal text-slate-500">1인 요금</th>
                {tiers.map((t) => (
                  <td key={t.pax} className="px-2 text-right font-semibold tabular-nums text-indigo-700">
                    {won(t.perPerson)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        )}
        {tiers.length > 0 && <p className={`${small} sm:col-span-3`}>단위가 「인」인 줄은 인원만큼, 차량·가이드처럼 다른 단위는 나눠 내고, 호텔은 2인 1실로 객실 수를 다시 셉니다.</p>}
      </div>

      <div role="status" aria-label="견적 합계" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-sm">
        {itemized && (totals.hotels !== 0 || totals.items !== 0) && (
          <span className="text-[11px] text-slate-500">
            호텔 {won(totals.hotels)} + 비용 {won(totals.items)}
          </span>
        )}
        <span>
          {itemized ? "합계" : "총 금액"} <b className="tabular-nums">{won(totals.total)}</b>
        </span>
        <span>
          1인 <b className="tabular-nums text-indigo-700">{won(totals.perPerson)}</b>
          <span className="ml-1 text-[11px] text-slate-400">({q.travelers}명{q.priceMode === "total" && q.fixedBasis === "perPerson" ? "" : ", 100원 단위 올림"})</span>
        </span>
        {cost && (
          <span aria-label="원가·마진" className={`text-[11px] ${totals.cost > 0 && totals.margin < 0 ? "font-semibold text-rose-700" : "text-emerald-800"}`}>
            {totals.cost > 0 ? `원가 ${won(totals.cost)} · 마진 ${won(totals.margin)} (${pct(totals.margin, totals.total)})` : "원가를 적으면 마진이 나옵니다"}
            {totals.uncosted > 0 && <span className="ml-1 font-semibold text-amber-700">· 원가 빈 줄 {totals.uncosted}개</span>}
          </span>
        )}
        <label className="flex items-center gap-1 text-[11px] text-slate-600">
          <input type="checkbox" checked={q.showPerPerson} onChange={(e) => set({ showPerPerson: e.target.checked })} />
          견적서에 1인 요금 표시
        </label>
      </div>
    </section>
  );
}
