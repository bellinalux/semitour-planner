"use client";

import { CalendarClock, ClipboardList, FilePlus2, FolderOpen, Inbox, MapPinned, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { clickButton } from "@/components/layout/CommandPalette";
import { useBookings } from "@/hooks/useBookings";
import { useSavedPlans } from "@/hooks/useSavedPlans";
import { homeTasks } from "@/lib/homeBoard";
import { statusOf, type Inquiry } from "@/lib/inquiry";
import type { PlanSnapshot } from "@/lib/workspace";

interface Props {
  author: string;
  /** 운영 기능(예약 관리)을 쓰는지 */
  ops: boolean;
  onLoadPlan: (snapshot: PlanSnapshot) => void;
  /** 왼쪽 입력의 여행지 칸으로 */
  onStart: () => void;
}

const card = "rounded-xl border border-slate-200 bg-white p-4";

/**
 * 홈 — 아직 코스를 만들지 않았을 때 결과 자리에 보인다 (빈 카드 3장 대신).
 * 빠른 시작 · 오늘 할 일(새 웹 요청·잔금 기한·출발 임박) · 최근 저장한 일정.
 */
export function HomeBoard({ author, ops, onLoadPlan, onStart }: Props) {
  const bookings = useBookings(author);
  const { plans } = useSavedPlans();
  const [newRequests, setNewRequests] = useState<number | null>(null);
  const { refresh } = bookings;

  useEffect(() => {
    if (!ops) return;
    void refresh();
    let alive = true;
    fetch("/api/inquiry")
      .then((r) => (r.ok ? (r.json() as Promise<{ inquiries: Inquiry[] }>) : { inquiries: [] }))
      .then((j) => alive && setNewRequests(j.inquiries.filter((q) => statusOf(q) === "new").length))
      .catch(() => alive && setNewRequests(0));
    return () => {
      alive = false;
    };
  }, [ops, refresh]);

  const tasks = ops ? homeTasks(bookings.list ?? []) : [];
  const quick = [
    { label: "코스 + 견적 만들기", hint: "여행지·기간·인원만 넣고 자동 구성", icon: MapPinned, run: onStart, primary: true },
    { label: "당일·반일 투어", hint: "근교 코스·원가·운영표", icon: MapPinned, run: () => clickButton("근교 투어") },
    { label: "견적서 직접 쓰기", hint: "코스·금액을 손으로 적는 수기 견적", icon: FilePlus2, run: () => clickButton("수기 견적서") },
    ...(ops ? [{ label: "예약·입금 현황", hint: "문의·계약·입금·출발", icon: ClipboardList, run: () => clickButton("예약 관리") }] : []),
  ];

  return (
    <section aria-label="홈" className="space-y-4 p-4">
      <div className={`${card} bg-gradient-to-br from-indigo-50 to-white`}>
        <h2 className="text-lg font-semibold text-slate-900">무엇을 만들까요?</h2>
        <p className="mt-1 text-pretty text-sm text-slate-600">
          왼쪽에 <b>여행지 · 기간 · 인원</b>만 넣고 <b>자동 구성</b>을 누르면 코스 → 숙소 → 원가 → 판매가 → 견적서까지 한 번에 만듭니다. 업체 일정표·상품 링크는 왼쪽 맨 위 칸에 붙여 넣으세요.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={q.run}
              className={`flex items-start gap-2 rounded-lg border p-3 text-left transition-colors ${q.primary ? "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700" : "border-slate-200 bg-white text-slate-800 hover:border-indigo-300"}`}
            >
              <q.icon className={`mt-0.5 h-4 w-4 shrink-0 ${q.primary ? "text-white" : "text-indigo-600"}`} aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{q.label}</span>
                <span className={`block text-xs ${q.primary ? "text-indigo-100" : "text-slate-500"}`}>{q.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {ops && (
          <div className={card}>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <CalendarClock className="h-4 w-4 text-indigo-600" aria-hidden />
              오늘 할 일
            </h3>
            <ul aria-label="오늘 할 일" className="mt-3 space-y-2 text-sm">
              {newRequests !== null && newRequests > 0 && (
                <li>
                  <button type="button" onClick={() => clickButton("예약 관리")} className="flex w-full items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-left text-rose-800 hover:bg-rose-100">
                    <Inbox className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="font-semibold">새 웹 견적 요청 {newRequests}건</span>
                    <span className="ml-auto text-xs">열어 보기</span>
                  </button>
                </li>
              )}
              {tasks.map((t) => (
                <li key={t.id} className={`flex items-start gap-2 rounded-lg px-3 py-2 ${t.days < 0 ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-900"}`}>
                  {t.kind === "balance" ? <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block font-semibold">{t.title}</span>
                    <span className="block text-xs opacity-80">{t.detail}</span>
                  </span>
                </li>
              ))}
              {(newRequests ?? 0) === 0 && tasks.length === 0 && (
                <li className="rounded-lg bg-slate-50 px-3 py-2 text-slate-500">{bookings.list === null ? "불러오는 중…" : "급한 일이 없습니다. (잔금 기한 7일·출발 14일 이내 예약을 여기에 보여 드립니다)"}</li>
              )}
            </ul>
          </div>
        )}
        <div className={card}>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <FolderOpen className="h-4 w-4 text-indigo-600" aria-hidden />
            최근 저장한 일정
          </h3>
          {plans.length === 0 ? (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">아직 저장한 일정이 없습니다. 만든 일정은 상단 「저장·불러오기」로 저장합니다.</p>
          ) : (
            <ul aria-label="최근 저장한 일정" className="mt-3 divide-y divide-slate-100 text-sm">
              {plans.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onLoadPlan(p.snapshot)} className="flex w-full items-baseline gap-2 py-2 text-left hover:text-indigo-700">
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-slate-400">{p.savedAt.slice(5, 10).replace("-", "/")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
