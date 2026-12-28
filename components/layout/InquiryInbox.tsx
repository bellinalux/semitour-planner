"use client";

import { ASK_ICON, ASK_KIND_LABEL, askLine, askToTripPatch } from "@/lib/serviceRequest";
import { SERVICE_LABEL, STYLES, styleToTripPatch } from "@/lib/publicPlan";
import { Inbox } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/dashboard/CopyButton";
import { openManualQuote } from "@/lib/manualQuoteEvent";
import { daysFromPlan } from "@/lib/manualQuoteLinks";
import { INQUIRY_STATUS, INQUIRY_STATUS_LABEL, inquiryDate, statusOf, STYLE_LABEL, type Inquiry, type InquiryStatus } from "@/lib/inquiry";
import type { DayPlan, TripInput } from "@/types";

interface Props {
  /** 대화상자를 열 때마다 바뀌는 값 (다시 불러오기) */
  openSignal: number;
  companyName: string;
  onMakeBooking: (q: Inquiry) => Promise<string | null>;
  onFillInput: (patch: Partial<TripInput>) => void;
  /** 고객이 만든 코스로 일정까지 채워 견적 시작 */
  onUseCourse?: (days: DayPlan[], patch: Partial<TripInput>) => void;
  /** 새(접수) 요청 수가 바뀌면 — 예약 관리 버튼 숫자 */
  onCount?: (n: number) => void;
}

/**
 * 웹 견적 요청함 — 고객이 견적 요청 페이지(/q)로 남긴 문의를 보고, 예약(문의)으로 만들거나 이 조건으로 입력을 채워 바로 견적을 만든다.
 */
export function InquiryInbox({ openSignal, companyName, onMakeBooking, onFillInput, onUseCourse, onCount }: Props) {
  const [list, setList] = useState<Inquiry[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [message, setMessage] = useState("");
  const countRef = useRef(onCount);
  useEffect(() => {
    countRef.current = onCount;
  }, [onCount]);

  useEffect(() => {
    let alive = true;
    fetch("/api/inquiry")
      .then((r) => (r.ok ? (r.json() as Promise<{ inquiries: Inquiry[] }>) : { inquiries: [] }))
      .then((j) => {
        if (alive) {
          setList(j.inquiries);
          countRef.current?.(j.inquiries.filter((q) => statusOf(q) === "new").length);
        }
      })
      .catch(() => {
        if (alive) setList([]);
      });
    return () => {
      alive = false;
    };
  }, [openSignal]);

  const patch = async (body: { id: string; done?: boolean; status?: InquiryStatus }) => {
    const r = await fetch("/api/inquiry", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (r?.ok) {
      const next = ((await r.json()) as { inquiries: Inquiry[] }).inquiries;
      setList(next);
      onCount?.(next.filter((q) => statusOf(q) === "new").length);
    }
  };
  const mark = (id: string, done: boolean) => patch({ id, done });

  const pageUrl = typeof window === "undefined" ? "" : `${window.location.origin}/q${companyName ? `?c=${encodeURIComponent(companyName)}` : ""}`;
  const open = (list ?? []).filter((q) => !q.done);
  const shown = showDone ? (list ?? []) : open;
  return (
    <section aria-label="웹 견적 요청" className="space-y-2 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Inbox className="h-4 w-4 text-indigo-600" aria-hidden />
        <b className="text-slate-800">웹 견적 요청</b>
        {open.length > 0 && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">진행 중 {open.length}건 · 새 요청 {open.filter((q) => statusOf(q) === "new").length}건</span>}
        <span className="ml-auto flex items-center gap-2">
          <CopyButton label="요청 페이지 링크 복사" variant="secondary" disabled={!pageUrl} getText={() => pageUrl} />
          <label className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            처리한 것도 보기
          </label>
        </span>
      </div>
      {list === null ? (
        <p className="text-slate-400">불러오는 중…</p>
      ) : shown.length === 0 ? (
        <p className="text-slate-500">새 요청이 없습니다. 요청 페이지 링크를 홈페이지·카톡 채널에 걸어 두세요.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((q) => (
            <li key={q.id} className={`space-y-1 py-2 ${q.done ? "opacity-60" : ""}`}>
              <p className="flex flex-wrap items-center gap-x-1.5">
                <select
                  value={statusOf(q)}
                  onChange={(e) => void patch({ id: q.id, status: e.target.value as InquiryStatus })}
                  aria-label={`${q.name} 처리 상태`}
                  className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${statusOf(q) === "new" ? "border-rose-300 bg-rose-50 text-rose-700" : statusOf(q) === "booked" ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-slate-300 bg-white text-slate-600"}`}
                >
                  {INQUIRY_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {INQUIRY_STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
                <b>{q.name}</b> <span className="text-slate-500">{q.contact}</span>
                <span className="ml-2 text-[11px] text-slate-400">{new Date(q.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              </p>
              <p className="text-slate-700">
                {q.destination} · {q.departure || "출발일 미정"}
                {q.nights > 0 ? ` · ${q.nights}박` : ""} · {q.travelers}명{q.budget > 0 ? ` · 1인 ${q.budget.toLocaleString("ko-KR")}원` : ""} · {STYLE_LABEL[q.style]}
              </p>
              {q.source?.kind === "share" && (
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-800">웹 일정표 예약 요청</span>
                  <a href={`/t/${q.source.shareId}`} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline underline-offset-2">
                    {q.source.title}
                  </a>
                  {q.source.period && <span className="text-slate-500">{q.source.period}</span>}
                  {q.source.options.length > 0 && <span className="text-slate-600">· 선택관광 {q.source.options.join(", ")}</span>}
                </p>
              )}
              {q.asks && (
                <div aria-label="요청 항목" className="space-y-0.5 rounded-md bg-amber-50 px-2 py-1.5">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-white ${q.asks.kind === "booking" ? "bg-rose-600" : "bg-amber-600"}`}>{ASK_KIND_LABEL[q.asks.kind]}</span>
                    <b className="text-slate-800">{q.asks.items.map((x) => SERVICE_LABEL[x.id]).join(" · ")}</b>
                    {q.asks.contactHow && (
                      <span className="text-slate-500">
                        연락: {q.asks.contactHow}
                        {q.asks.contactWhen ? ` (${q.asks.contactWhen})` : ""}
                      </span>
                    )}
                  </p>
                  {q.asks.items.map((x) => (
                    <p key={x.id} className="text-[11px] text-slate-700">
                      {ASK_ICON[x.id]} {askLine(x)}
                    </p>
                  ))}
                </div>
              )}
              {q.source?.kind === "plan" && (
                <div className="space-y-0.5 rounded-md bg-sky-50 px-2 py-1.5">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">고객 코스</span>
                    <b className="text-slate-800">{q.source.title}</b>
                    {q.source.planId && (
                      <a href={`/plan/${q.source.planId}`} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline underline-offset-2">
                        고객 화면으로 보기
                      </a>
                    )}
                  </p>
                  {q.planStyle && (
                    <p className="flex flex-wrap gap-1 text-[11px]">
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">
                        {STYLES[q.planStyle].label}
                        {(q.planTourDays ?? []).length > 0 ? ` · 투어 ${q.planTourDays!.length}일` : ""}
                      </span>
                      {(q.planServices ?? []).map((x) => (
                        <span key={x} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                          {SERVICE_LABEL[x]}
                        </span>
                      ))}
                    </p>
                  )}
                  {(q.planDays ?? []).slice(0, 6).map((d) => (
                    <p key={d.day} className="text-[11px] text-slate-600">
                      DAY {d.day} {d.items.filter((i) => !["flight", "hotel", "transfer"].includes(i.type ?? "")).map((i) => i.name).join(" → ")}
                    </p>
                  ))}
                </div>
              )}
              {q.requests && <p className="text-pretty text-slate-500">“{q.requests}”</p>}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onFillInput({
                      destination: q.destination,
                      travelers: q.travelers,
                      customerName: q.name,
                      ...(inquiryDate(q.departure) ? { departureDate: inquiryDate(q.departure) } : {}),
                      ...(q.nights > 0 ? { nights: q.nights, days: q.nights + 1 } : {}),
                      ...(q.asks ? askToTripPatch(q.asks) : {}),
                    });
                  }}
                  className="rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-700"
                >
                  입력에 채우기
                </button>
                {q.source?.kind === "plan" && (q.planDays ?? []).length > 0 && onUseCourse && (
                  <button
                    type="button"
                    onClick={() =>
                      onUseCourse(q.planDays!, {
                        mode: "ai",
                        destination: q.destination,
                        travelers: q.travelers,
                        customerName: q.name,
                        days: q.planDays!.length,
                        ...(q.nights > 0 ? { nights: q.nights } : {}),
                        ...(inquiryDate(q.departure) ? { departureDate: inquiryDate(q.departure) } : {}),
                        ...styleToTripPatch(q.planStyle, q.planServices),
                        ...((q.planCities ?? []).length > 1 ? { regionPlan: q.planCities!.map((c) => `${c.name} ${c.nights}박`).join(", ") } : {}),
                      })
                    }
                    className="rounded-md bg-sky-600 px-2.5 py-1 font-semibold text-white hover:bg-sky-700"
                  >
                    이 코스로 견적 시작
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openManualQuote({
                      customer: q.name,
                      contact: q.contact,
                      destination: q.destination,
                      travelers: q.travelers,
                      ...(inquiryDate(q.departure) ? { startDate: inquiryDate(q.departure) } : {}),
                      ...(q.nights > 0 ? { nights: q.nights, dayCount: q.nights + 1, period: `${q.nights}박 ${q.nights + 1}일` } : {}),
                      ...((q.planDays ?? []).length > 0 ? { days: daysFromPlan(q.planDays!), dayCount: q.planDays!.length } : {}),
                      notes: [q.budget > 0 ? `고객 1인 예산 ${q.budget.toLocaleString("ko-KR")}원` : "", q.requests ? `요청: ${q.requests}` : ""].filter(Boolean).join("\n"),
                    })
                  }
                  className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  수기 견적 시작
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const err = await onMakeBooking(q);
                    setMessage(err ?? `${q.name} — 예약(문의)으로 만들었습니다.`);
                    if (!err) void mark(q.id, true);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  예약(문의)으로 만들기
                </button>
                <button type="button" onClick={() => void mark(q.id, !q.done)} className="rounded-md px-2 py-1 text-slate-500 underline">
                  {q.done ? "다시 열기" : "처리 완료"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="status" className="text-emerald-700">
          {message}
        </p>
      )}
    </section>
  );
}
