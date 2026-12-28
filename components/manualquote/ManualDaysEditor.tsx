"use client";

import { ArrowDown, ArrowUp, ClipboardPaste, Download, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { QUICK_STOPS, STOP_KIND_LABEL, blankDay, blankStop, dayDateLabel, parseCourseText, syncPeriod, type ManualDay, type ManualQuote, type ManualStop, type ManualStopKind } from "@/lib/manualQuote";

const field = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30";
const small = "text-[11px] text-slate-500";
const iconBtn = "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30";
const TRANSPORTS = ["전용차량", "전용버스", "도보", "지하철", "시내버스", "기차", "신칸센", "택시", "페리", "항공"];

interface Props {
  q: ManualQuote;
  set: (patch: Partial<ManualQuote>) => void;
  notify: (text: string) => void;
  /** 플래너에서 만든 일정 (없으면 null) */
  plannerDays: () => ManualDay[] | null;
  /** 장소 자동 완성 후보 (이름 → 설명 한 줄) */
  places: { name: string; why: string }[];
}

/** 수기 견적서 — 날짜별 세부 코스 (시간·장소·설명·교통편), 식사·숙박 */
export function ManualDaysEditor({ q, set, notify, plannerDays, places }: Props) {
  const [paste, setPaste] = useState<string | null>(null);
  const hasContent = q.days.some((d) => d.title.trim() || d.stops.length > 0 || d.hotel.trim());

  /** 날 수가 바뀌면 「N박 M일」 기간 글도 */
  const setDays = (days: ManualDay[]) => set({ days, period: syncPeriod(q.period, days.length, q.startDate) });
  const setDay = (id: string, patch: Partial<ManualDay>) => set({ days: q.days.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const setStop = (day: ManualDay, id: string, patch: Partial<ManualStop>) => setDay(day.id, { stops: day.stops.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const move = <T,>(list: T[], i: number, to: number) => {
    const next = [...list];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x);
    return next;
  };

  const replaceDays = (days: ManualDay[], what: string) => {
    if (days.length === 0) {
      notify(`${what}에서 읽을 일정이 없습니다.`);
      return;
    }
    if (hasContent && !window.confirm(`지금 적어 둔 일정을 ${what}(${days.length}일)으로 바꿀까요?`)) return;
    setDays(days);
    notify(`${what}으로 ${days.length}일 · 코스 ${days.reduce((n, d) => n + d.stops.length, 0)}줄을 채웠습니다.`);
  };

  /** 장소를 고르면 설명이 비어 있을 때 한 줄 넣는다 */
  const pickPlace = (day: ManualDay, x: ManualStop, place: string) => {
    const known = places.find((p) => p.name === place);
    setStop(day, x.id, { place, ...(known && !x.desc.trim() ? { desc: known.why } : {}) });
  };

  return (
    <section aria-label="일정" className="space-y-2 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-slate-800">일정 (선택)</b>
        <span className={small}>날마다 세부 코스(시간·장소·설명·교통편)와 식사·숙박을 적습니다. 비워 두면 견적서에 일정이 나오지 않습니다.</span>
        <span className="ml-auto flex flex-wrap gap-1">
          <button type="button" onClick={() => setPaste((p) => (p === null ? "" : null))} aria-expanded={paste !== null} className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
            <ClipboardPaste className="h-3 w-3" aria-hidden />
            업체 일정표 붙여넣기
          </button>
          <button
            type="button"
            onClick={() => {
              const days = plannerDays();
              if (!days) notify("플래너에서 만든 일정이 없습니다. 먼저 코스를 만들어 주세요.");
              else replaceDays(days, "플래너 일정");
            }}
            className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
          >
            <Download className="h-3 w-3" aria-hidden />
            플래너 일정 가져오기
          </button>
        </span>
      </div>

      {paste !== null && (
        <div className="space-y-1.5 rounded-md border border-indigo-100 bg-indigo-50/50 p-2">
          <label className="grid gap-1">
            <span className={small}>업체 일정표 글 — 「DAY 1」「제1일」「1일차」로 날을 나누고, 줄 앞 시간(09:00)·괄호 속 교통편·「조식/중식/석식」·「호텔:」 줄을 읽습니다.</span>
            <textarea
              aria-label="업체 일정표 글"
              rows={6}
              className={field}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={"DAY 1 인천 → 후쿠오카\n09:00 인천공항 출발 (KE787)\n11:30 후쿠오카 도착 - 가이드 미팅\n다자이후 텐만구 - 학문의 신 (전용차량)\n중식: 현지식 / 석식: 호텔식\n호텔: 하카타 그린 호텔\nDAY 2 유후인\n..."}
            />
          </label>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!paste.trim()}
              onClick={() => {
                replaceDays(parseCourseText(paste), "붙여 넣은 일정표");
                setPaste(null);
              }}
              className="rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
            >
              날짜별로 나누기
            </button>
            <button type="button" onClick={() => setPaste(null)} className="rounded-md px-2 py-1 text-slate-500 underline">
              닫기
            </button>
          </div>
        </div>
      )}

      <datalist id="mq-places">
        {places.map((p) => (
          <option key={p.name} value={p.name}>
            {p.why}
          </option>
        ))}
      </datalist>
      <datalist id="mq-transports">
        {TRANSPORTS.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      <ol className="space-y-2">
        {q.days.map((d, i) => {
          const date = dayDateLabel(q.startDate, i);
          const n = i + 1;
          return (
            <li key={d.id} aria-label={`DAY ${n}`} className="space-y-1.5 rounded-md border border-slate-100 bg-slate-50/60 p-2">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded bg-indigo-600 px-1.5 py-0.5 text-[11px] font-bold text-white">DAY {n}</span>
                {date && <span className="shrink-0 text-[11px] font-medium text-indigo-700">{date}</span>}
                <input aria-label={`DAY ${n} 지역·제목`} className={field} value={d.title} onChange={(e) => setDay(d.id, { title: e.target.value })} placeholder="지역·제목 (예: 인천 → 후쿠오카, 시내 관광)" />
                <button type="button" aria-label={`DAY ${n} 위로`} disabled={i === 0} onClick={() => set({ days: move(q.days, i, i - 1) })} className={iconBtn}>
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button type="button" aria-label={`DAY ${n} 아래로`} disabled={i === q.days.length - 1} onClick={() => set({ days: move(q.days, i, i + 1) })} className={iconBtn}>
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button type="button" aria-label={`DAY ${n} 빼기`} onClick={() => setDays(q.days.filter((x) => x.id !== d.id))} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>

              {d.stops.length > 0 && (
                <div className="hidden grid-cols-[5rem_4.5rem_minmax(0,1.2fr)_minmax(0,1.6fr)_6.5rem_4.5rem] gap-1 px-0.5 text-[10.5px] text-slate-500 sm:grid">
                  <span>구분</span>
                  <span>시간</span>
                  <span>장소·코스</span>
                  <span>설명</span>
                  <span>교통편</span>
                  <span />
                </div>
              )}
              <ol aria-label={`DAY ${n} 코스`} className="space-y-1.5 sm:space-y-1">
                {d.stops.map((x, k) => {
                  const label = `DAY ${n} ${k + 1}번`;
                  return (
                    <li key={x.id} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-1 rounded-md border border-slate-200 bg-white p-1.5 sm:grid-cols-[5rem_4.5rem_minmax(0,1.2fr)_minmax(0,1.6fr)_6.5rem_4.5rem] sm:items-center sm:border-0 sm:bg-transparent sm:p-0">
                      <select aria-label={`${label} 구분`} className={field} value={x.kind} onChange={(e) => setStop(d, x.id, { kind: e.target.value as ManualStopKind })}>
                        {(Object.keys(STOP_KIND_LABEL) as ManualStopKind[]).map((kind) => (
                          <option key={kind} value={kind}>
                            {STOP_KIND_LABEL[kind]}
                          </option>
                        ))}
                      </select>
                      <input aria-label={`${label} 시간`} className={`${field} tabular-nums`} value={x.time} onChange={(e) => setStop(d, x.id, { time: e.target.value })} placeholder="시간" />
                      <input aria-label={`${label} 장소`} list="mq-places" className={`${field} col-span-2 font-medium sm:col-span-1`} value={x.place} onChange={(e) => pickPlace(d, x, e.target.value)} placeholder="장소·코스 (예: 다자이후 텐만구)" />
                      <input aria-label={`${label} 설명`} className={`${field} col-span-2 sm:col-span-1`} value={x.desc} onChange={(e) => setStop(d, x.id, { desc: e.target.value })} placeholder="설명 (예: 학문의 신을 모신 신사)" />
                      <input aria-label={`${label} 교통편`} list="mq-transports" className={field} value={x.transport} onChange={(e) => setStop(d, x.id, { transport: e.target.value })} placeholder="교통편" />
                      <span className="flex justify-end">
                        <button type="button" aria-label={`${label} 위로`} disabled={k === 0} onClick={() => setDay(d.id, { stops: move(d.stops, k, k - 1) })} className={iconBtn}>
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        </button>
                        <button type="button" aria-label={`${label} 아래로`} disabled={k === d.stops.length - 1} onClick={() => setDay(d.id, { stops: move(d.stops, k, k + 1) })} className={iconBtn}>
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        </button>
                        <button type="button" aria-label={`${label} 빼기`} onClick={() => setDay(d.id, { stops: d.stops.filter((y) => y.id !== x.id) })} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-[11px] text-slate-500">코스 추가</span>
                {QUICK_STOPS.map((s) => (
                  <button
                    key={s.kind}
                    type="button"
                    aria-label={`DAY ${n}에 ${s.label} 추가`}
                    onClick={() => setDay(d.id, { stops: [...d.stops, blankStop(s.kind, s.place, s.transport)] })}
                    className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                  >
                    + {s.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <input aria-label={`DAY ${n} 조식`} className={field} value={d.breakfast} onChange={(e) => setDay(d.id, { breakfast: e.target.value })} placeholder="조식 (예: 호텔식)" />
                <input aria-label={`DAY ${n} 중식`} className={field} value={d.lunch} onChange={(e) => setDay(d.id, { lunch: e.target.value })} placeholder="중식 (예: 현지식)" />
                <input aria-label={`DAY ${n} 석식`} className={field} value={d.dinner} onChange={(e) => setDay(d.id, { dinner: e.target.value })} placeholder="석식 (예: 자유식)" />
                <input aria-label={`DAY ${n} 숙박`} className={field} value={d.hotel} onChange={(e) => setDay(d.id, { hotel: e.target.value })} placeholder="숙박 (호텔 이름)" />
              </div>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => setDays([...q.days, blankDay()])} className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
        <Plus className="h-3.5 w-3.5" aria-hidden />
        하루 추가
      </button>
    </section>
  );
}
