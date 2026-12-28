"use client";

import { ArrowDown, ArrowUp, Copy, FilePen, FolderOpen, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import {
  QUICK_LINES,
  blankDay,
  blankHotel,
  blankLine,
  blankManualQuote,
  copyManualQuote,
  deleteManualQuote,
  hotelAmount,
  lineAmount,
  loadManualQuotes,
  manualQuoteText,
  manualTotals,
  parseAmount,
  roomsFor,
  saveManualQuote,
  won,
  type ManualDay,
  type ManualHotel,
  type ManualQuote,
  type ManualQuoteLine,
  type ManualSeed,
} from "@/lib/manualQuote";
import type { CompanyProfile } from "@/types";
import { ManualQuotePrint } from "./ManualQuotePrint";

interface Props {
  company: CompanyProfile;
  /** 새로 만들 때 채울 값 (지금 입력의 고객·여행지·기간·인원·일수) */
  seed: () => ManualSeed;
}

const field = "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30";
const small = "text-[11px] text-slate-500";
const iconBtn = "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30";

/** 금액 칸 — "120만", "1,200,000", "-5만"으로 적어도 되고, 칸을 나가면 쉼표 숫자로 정리한다 */
function AmountInput({ value, onChange, label, placeholder = "0" }: { value: number; onChange: (n: number) => void; label: string; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      className={`${field} text-right tabular-nums`}
      value={draft ?? (value ? value.toLocaleString("ko-KR") : "")}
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

/** 더보기 → [수기 견적서] — 일정·호텔·비용을 직접 적거나 전체 금액만 적어 견적서를 만들고 인쇄(PDF)·저장·글 복사 */
export function ManualQuoteMenu({ company, seed }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState<ManualQuote>(() => blankManualQuote());
  const [saved, setSaved] = useState<ManualQuote[]>([]);
  const [notice, setNotice] = useState("");
  const [printing, setPrinting] = useState(false);
  const [dirty, setDirty] = useState(false);
  // 닫혀 있을 때는 내용을 그리지 않는다 (입력 화면의 「여행지」·「인원」 칸과 이름이 겹치지 않게)
  const [shown, setShown] = useState(false);
  const totals = manualTotals(q);
  const itemized = q.priceMode === "items";

  const set = (patch: Partial<ManualQuote>) => {
    setQ((x) => ({ ...x, ...patch }));
    setDirty(true);
    setNotice("");
  };
  const setLine = (id: string, patch: Partial<ManualQuoteLine>) => set({ lines: q.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const setHotel = (id: string, patch: Partial<ManualHotel>) => set({ hotels: q.hotels.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
  const setDay = (id: string, patch: Partial<ManualDay>) => set({ days: q.days.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const moveDay = (i: number, to: number) => {
    const days = [...q.days];
    const [d] = days.splice(i, 1);
    days.splice(to, 0, d);
    set({ days });
  };

  const open = () => {
    setSaved(loadManualQuotes());
    // 처음 열 때는 지금 입력의 고객·여행지·기간·인원·일수로 시작
    if (!dirty && !q.savedAt) setQ(blankManualQuote(seed()));
    setShown(true);
    dialogRef.current?.showModal();
  };

  const startNew = () => {
    if (dirty && !window.confirm("저장하지 않은 내용이 있습니다. 새로 시작할까요?")) return;
    setQ(blankManualQuote(seed()));
    setDirty(false);
    setNotice("");
  };

  const save = () => {
    setSaved(saveManualQuote(q));
    setQ((x) => ({ ...x, savedAt: new Date().toISOString() }));
    setDirty(false);
    setNotice("저장했습니다 (이 브라우저).");
  };

  const load = (x: ManualQuote) => {
    if (dirty && x.id !== q.id && !window.confirm("저장하지 않은 내용이 있습니다. 불러올까요?")) return;
    setQ(x);
    setDirty(false);
    setNotice(`「${x.title || x.customer || "제목 없음"}」을 불러왔습니다.`);
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(manualQuoteText(q, company.name));
      setNotice("견적 내용을 글로 복사했습니다 (카톡·문자에 붙여넣기).");
    } catch {
      setNotice("복사하지 못했습니다. 브라우저 권한을 확인하세요.");
    }
  };

  /** 일정의 숙박 칸에 적은 호텔로 호텔 줄 만들기 (같은 호텔 연박은 박수를 더한다) */
  const hotelsFromDays = () => {
    const names = q.days.map((d) => d.hotel.trim()).filter(Boolean);
    if (names.length === 0) {
      setNotice("일정의 「숙박」 칸에 호텔 이름을 먼저 적어 주세요.");
      return;
    }
    const nights = new Map<string, number>();
    for (const n of names) nights.set(n, (nights.get(n) ?? 0) + 1);
    const known = new Map(q.hotels.map((h) => [h.name.trim(), h]));
    const next = [...nights].map(([name, n]) => ({ ...(known.get(name) ?? blankHotel(n, roomsFor(q.travelers))), name, nights: n }));
    set({ hotels: [...next, ...q.hotels.filter((h) => !nights.has(h.name.trim()) && (h.name.trim() || h.rate))] });
    setNotice(`일정의 숙박으로 호텔 ${nights.size}곳을 채웠습니다. 1실 1박 요금을 넣으세요.`);
  };

  const donePrint = useCallback(() => setPrinting(false), []);

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50">
        <FilePen className="h-3.5 w-3.5" aria-hidden />
        수기 견적서
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="manual-quote-title"
        onClose={() => setShown(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
        className="m-auto w-[calc(100%-1rem)] max-w-4xl rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        {shown && (
          <div className="flex max-h-[92dvh] flex-col">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <h2 id="manual-quote-title" className="text-sm font-semibold text-slate-900">
                  수기 견적서
                </h2>
                <p className="mt-0.5 text-pretty text-[11px] text-slate-500">일정·호텔·비용을 직접 적거나, 항목 없이 전체 금액만 적어 견적서를 만듭니다. 회사 견적서 양식으로 인쇄(PDF)하거나 글로 복사해 보냅니다.</p>
              </div>
              <button type="button" onClick={() => dialogRef.current?.close()} aria-label="닫기" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </header>

            <div className="space-y-4 overflow-y-auto p-4 text-xs">
              {saved.length > 0 && (
                <details className="rounded-lg border border-slate-200 p-2">
                  <summary className="flex cursor-pointer items-center gap-1 font-medium text-slate-700">
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                    저장한 수기 견적서 {saved.length}장
                  </summary>
                  <ul aria-label="저장한 수기 견적서" className="mt-2 divide-y divide-slate-100">
                    {saved.map((x) => (
                      <li key={x.id} className="flex flex-wrap items-center gap-2 py-1.5">
                        <button type="button" onClick={() => load(x)} className="min-w-0 flex-1 text-left hover:underline">
                          <b>{x.title || x.customer || "제목 없음"}</b>
                          <span className="ml-1 text-slate-500">{[x.customer, x.destination, won(manualTotals(x).total), x.savedAt?.slice(0, 10)].filter(Boolean).join(" · ")}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`${x.title || x.customer || "제목 없음"} 삭제`}
                          onClick={() => {
                            if (window.confirm("이 수기 견적서를 지울까요?")) setSaved(deleteManualQuote(x.id));
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {/* 1. 기본 */}
              <section aria-label="견적 기본" className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1 sm:col-span-2">
                  <span className={small}>견적 제목 (상품명)</span>
                  <input className={field} value={q.title} onChange={(e) => set({ title: e.target.value })} placeholder="예) 후쿠오카 골프 2박 3일" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>받는 분</span>
                  <input className={field} value={q.customer} onChange={(e) => set({ customer: e.target.value })} placeholder="예) ○○산악회 김철수" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>여행지</span>
                  <input className={field} value={q.destination} onChange={(e) => set({ destination: e.target.value })} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>여행 기간</span>
                  <input className={field} value={q.period} onChange={(e) => set({ period: e.target.value })} placeholder="예) 2027.01.10~01.12 (2박 3일)" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>인원</span>
                  <input type="number" min={1} aria-label="인원" className={`${field} tabular-nums`} value={q.travelers} onChange={(e) => set({ travelers: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>견적 유효기간</span>
                  <input type="date" aria-label="견적 유효기간" className={field} value={q.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
                </label>
                <label className="grid gap-1 sm:col-span-2">
                  <span className={small}>담당자·연락처</span>
                  <input className={field} value={q.staff} onChange={(e) => set({ staff: e.target.value })} placeholder="예) 홍길동 과장 010-0000-0000" />
                </label>
              </section>

              {/* 2. 일정 */}
              <section aria-label="일정" className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-slate-800">일정 (선택)</b>
                  <span className={small}>날짜마다 지역·일정·식사·숙박을 적습니다. 비워 두면 견적서에 일정이 나오지 않습니다.</span>
                </div>
                <ol className="space-y-2">
                  {q.days.map((d, i) => (
                    <li key={d.id} aria-label={`DAY ${i + 1}`} className="space-y-1.5 rounded-md border border-slate-100 bg-slate-50/60 p-2">
                      <div className="flex items-center gap-1.5">
                        <span className="shrink-0 rounded bg-indigo-600 px-1.5 py-0.5 text-[11px] font-bold text-white">DAY {i + 1}</span>
                        <input aria-label={`DAY ${i + 1} 지역·제목`} className={field} value={d.title} onChange={(e) => setDay(d.id, { title: e.target.value })} placeholder="지역·제목 (예: 인천 → 후쿠오카, 시내 관광)" />
                        <button type="button" aria-label={`DAY ${i + 1} 위로`} disabled={i === 0} onClick={() => moveDay(i, i - 1)} className={iconBtn}>
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button type="button" aria-label={`DAY ${i + 1} 아래로`} disabled={i === q.days.length - 1} onClick={() => moveDay(i, i + 1)} className={iconBtn}>
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button type="button" aria-label={`DAY ${i + 1} 빼기`} onClick={() => set({ days: q.days.filter((x) => x.id !== d.id) })} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                      <textarea aria-label={`DAY ${i + 1} 일정`} rows={2} className={field} value={d.plan} onChange={(e) => setDay(d.id, { plan: e.target.value })} placeholder={"한 줄에 하나 (예: 09:00 호텔 출발\n다자이후 텐만구 관광)"} />
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        <input aria-label={`DAY ${i + 1} 조식`} className={field} value={d.breakfast} onChange={(e) => setDay(d.id, { breakfast: e.target.value })} placeholder="조식 (예: 호텔식)" />
                        <input aria-label={`DAY ${i + 1} 중식`} className={field} value={d.lunch} onChange={(e) => setDay(d.id, { lunch: e.target.value })} placeholder="중식 (예: 현지식)" />
                        <input aria-label={`DAY ${i + 1} 석식`} className={field} value={d.dinner} onChange={(e) => setDay(d.id, { dinner: e.target.value })} placeholder="석식 (예: 자유식)" />
                        <input aria-label={`DAY ${i + 1} 숙박`} className={field} value={d.hotel} onChange={(e) => setDay(d.id, { hotel: e.target.value })} placeholder="숙박 (호텔 이름)" />
                      </div>
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => set({ days: [...q.days, blankDay()] })} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  하루 추가
                </button>
              </section>

              {/* 3. 금액 */}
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
                </div>

                {itemized ? (
                  <>
                    {/* 호텔 */}
                    <div aria-label="호텔" role="group" className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <b className="text-slate-700">호텔</b>
                        <span className={small}>1실 1박 요금 × 객실 수 × 박수</span>
                        <button type="button" onClick={hotelsFromDays} className="ml-auto rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                          일정의 숙박으로 채우기
                        </button>
                      </div>
                      <div className="hidden grid-cols-[1.3fr_1.3fr_4rem_4rem_7rem_6.5rem_1.5rem] gap-1.5 text-[10.5px] text-slate-500 sm:grid">
                        <span>호텔 이름</span>
                        <span>지역·등급·객실</span>
                        <span className="text-right">박수</span>
                        <span className="text-right">객실 수</span>
                        <span className="text-right">1실 1박 (원)</span>
                        <span className="text-right">금액</span>
                        <span />
                      </div>
                      <ol className="space-y-2 sm:space-y-1">
                        {q.hotels.map((h, i) => (
                          <li key={h.id} className="grid grid-cols-2 gap-1.5 rounded-md border border-slate-100 p-1.5 sm:grid-cols-[1.3fr_1.3fr_4rem_4rem_7rem_6.5rem_1.5rem] sm:items-center sm:border-0 sm:p-0">
                            <input aria-label={`호텔 ${i + 1} 이름`} className={field} value={h.name} onChange={(e) => setHotel(h.id, { name: e.target.value })} placeholder="호텔 이름" />
                            <input aria-label={`호텔 ${i + 1} 내용`} className={field} value={h.detail} onChange={(e) => setHotel(h.id, { detail: e.target.value })} placeholder="예) 하카타 4성 · 트윈" />
                            <NumberInput label={`호텔 ${i + 1} 박수`} value={h.nights} onChange={(nights) => setHotel(h.id, { nights })} />
                            <NumberInput label={`호텔 ${i + 1} 객실 수`} value={h.rooms} onChange={(rooms) => setHotel(h.id, { rooms })} />
                            <AmountInput label={`호텔 ${i + 1} 1실 1박 요금`} value={h.rate} onChange={(rate) => setHotel(h.id, { rate })} />
                            <span className="self-center text-right font-semibold tabular-nums text-slate-800" aria-label={`호텔 ${i + 1} 금액`}>
                              {won(hotelAmount(h))}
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

                    {/* 비용 항목 */}
                    <div aria-label="비용 항목" role="group" className="space-y-1.5 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <b className="mr-1 text-slate-700">비용 항목</b>
                        {QUICK_LINES.map((x) => (
                          <button
                            key={x.item}
                            type="button"
                            title={x.hint}
                            onClick={() => set({ lines: [...q.lines, blankLine(x.item, x.unit)] })}
                            className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                          >
                            + {x.item}
                          </button>
                        ))}
                      </div>
                      <div className="hidden grid-cols-[1fr_1.6fr_7rem_5rem_4rem_6.5rem_1.5rem] gap-1.5 text-[10.5px] text-slate-500 sm:grid">
                        <span>항목</span>
                        <span>내용</span>
                        <span className="text-right">단가 (원)</span>
                        <span className="text-right">수량</span>
                        <span>단위</span>
                        <span className="text-right">금액</span>
                        <span />
                      </div>
                      <ol className="space-y-2 sm:space-y-1">
                        {q.lines.map((l, i) => (
                          <li key={l.id} className="grid grid-cols-2 gap-1.5 rounded-md border border-slate-100 p-1.5 sm:grid-cols-[1fr_1.6fr_7rem_5rem_4rem_6.5rem_1.5rem] sm:items-center sm:border-0 sm:p-0">
                            <input aria-label={`${i + 1}번 항목`} className={field} value={l.item} onChange={(e) => setLine(l.id, { item: e.target.value })} placeholder="항목" />
                            <input aria-label={`${i + 1}번 내용`} className={field} value={l.detail} onChange={(e) => setLine(l.id, { detail: e.target.value })} placeholder="내용 (선택)" />
                            <AmountInput label={`${i + 1}번 단가`} value={l.unitPrice} onChange={(unitPrice) => setLine(l.id, { unitPrice })} />
                            <input type="number" step="any" aria-label={`${i + 1}번 수량`} className={`${field} text-right tabular-nums`} value={l.qty} onChange={(e) => setLine(l.id, { qty: Number(e.target.value) || 0 })} />
                            <input aria-label={`${i + 1}번 단위`} className={field} value={l.unit} onChange={(e) => setLine(l.id, { unit: e.target.value })} />
                            <span className={`self-center text-right font-semibold tabular-nums ${lineAmount(l) < 0 ? "text-rose-700" : "text-slate-800"}`} aria-label={`${i + 1}번 금액`}>
                              {won(lineAmount(l))}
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
                  <label className="flex items-center gap-1 text-[11px] text-slate-600">
                    <input type="checkbox" checked={q.showPerPerson} onChange={(e) => set({ showPerPerson: e.target.checked })} />
                    견적서에 1인 요금 표시
                  </label>
                </div>
              </section>

              {/* 4. 포함·불포함·안내 */}
              <section aria-label="포함·불포함·안내" className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1">
                  <span className={small}>포함 (한 줄에 하나)</span>
                  <textarea rows={3} className={field} value={q.includes} onChange={(e) => set({ includes: e.target.value })} placeholder={"왕복 항공권\n호텔 2박 (2인 1실)\n전용 차량"} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>불포함 (한 줄에 하나)</span>
                  <textarea rows={3} className={field} value={q.excludes} onChange={(e) => set({ excludes: e.target.value })} placeholder={"개인 경비\n가이드·기사 팁"} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>안내 (선택)</span>
                  <textarea rows={3} className={field} value={q.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={"계약금 10% 입금 시 예약 확정\n항공 좌석은 발권 전까지 변동될 수 있습니다"} />
                </label>
              </section>
            </div>

            <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3 text-xs">
              <button type="button" onClick={startNew} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50">
                새로
              </button>
              <button
                type="button"
                onClick={() => {
                  setQ(copyManualQuote(q));
                  setDirty(true);
                  setNotice("사본을 만들었습니다. 고친 뒤 저장하세요.");
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden />
                사본
              </button>
              <button type="button" onClick={() => void copyText()} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50">
                글로 복사
              </button>
              {notice && (
                <span role="status" className="text-emerald-700">
                  {notice}
                </span>
              )}
              <span className="ml-auto" />
              <button type="button" onClick={save} className="inline-flex items-center gap-1 rounded-md border border-indigo-300 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50">
                <Save className="h-3.5 w-3.5" aria-hidden />
                저장
              </button>
              <button type="button" onClick={() => setPrinting(true)} disabled={totals.total === 0} className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300">
                <Printer className="h-3.5 w-3.5" aria-hidden />
                견적서 인쇄 (PDF)
              </button>
            </footer>
          </div>
        )}
      </dialog>
      {printing && <ManualQuotePrint q={q} company={company} onDone={donePrint} />}
    </>
  );
}
