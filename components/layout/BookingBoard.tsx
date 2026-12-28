"use client";

import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import type { BookingView } from "@/hooks/useBookings";
import { BOOKING_STATUSES, bookingAlerts, STATUS_LABEL, type BookingStatus } from "@/lib/bookings";
import { formatMoney } from "@/lib/currency";

/** 보드에 칸으로 보이는 단계 (취소는 맨 끝 작은 칸) */
export const BOARD_COLUMNS: BookingStatus[] = ["inquiry", "quoted", "contracted", "deposit", "paid", "departed", "cancelled"];

const TONE: Record<BookingStatus, string> = {
  inquiry: "border-slate-300",
  quoted: "border-indigo-300",
  contracted: "border-violet-300",
  deposit: "border-amber-300",
  paid: "border-emerald-300",
  departed: "border-slate-200",
  cancelled: "border-rose-200",
};

interface Props {
  list: BookingView[];
  onOpen: (b: BookingView) => void;
  onMove: (b: BookingView, status: BookingStatus) => void;
}

/**
 * 견적 진행 보드 — 문의 → 견적 발송 → 계약 → 계약금 → 완납 → 출발 완료 칸으로 예약을 나눠 보고,
 * 카드를 다른 칸으로 끌어 놓거나(마우스) 카드의 「단계」 목록으로(키보드·휴대폰) 단계를 바꾼다.
 */
export function BookingBoard({ list, onOpen, onMove }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<BookingStatus | null>(null);
  const byStatus = (s: BookingStatus) => list.filter((b) => b.status === s).sort((a, b) => (a.departureDate || "9999").localeCompare(b.departureDate || "9999"));

  return (
    <div className="overflow-x-auto pb-2">
      <ol aria-label="견적 진행 보드" className="grid min-w-[1050px] grid-cols-7 gap-2">
        {BOARD_COLUMNS.map((s) => {
          const items = byStatus(s);
          const sum = items.reduce((n, b) => n + (b.currency === "KRW" ? b.totalPrice : 0), 0);
          return (
            <li
              key={s}
              aria-label={`${STATUS_LABEL[s]} ${items.length}건`}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                const b = list.find((x) => x.id === dragId);
                setDragId(null);
                setOver(null);
                if (b && b.status !== s) onMove(b, s);
              }}
              className={`flex min-h-40 flex-col rounded-lg border-t-4 bg-slate-50 p-1.5 ${TONE[s]} ${over === s ? "ring-2 ring-indigo-400" : ""}`}
            >
              <p className="flex items-baseline justify-between px-1 pb-1.5 font-semibold text-slate-700">
                <span>{STATUS_LABEL[s]}</span>
                <span className="tabular-nums text-slate-400">{items.length}</span>
              </p>
              {sum > 0 && <p className="-mt-1 px-1 pb-1.5 text-[11px] tabular-nums text-slate-500">{formatMoney(sum, "KRW")}</p>}
              <ul className="space-y-1.5">
                {items.map((b) => {
                  const alerts = bookingAlerts(b);
                  return (
                    <li
                      key={b.id}
                      draggable
                      onDragStart={(e) => {
                        setDragId(b.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOver(null);
                      }}
                      className={`rounded-md border border-slate-200 bg-white p-2 shadow-sm ${dragId === b.id ? "opacity-50" : ""} cursor-grab`}
                    >
                      <button type="button" onClick={() => onOpen(b)} className="block w-full text-left">
                        <span className="block truncate font-semibold text-slate-800">{b.customerName}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {[b.destination, b.departureDate ? `${b.departureDate.slice(5).replace("-", "/")} 출발` : "", b.travelers ? `${b.travelers}명` : ""].filter(Boolean).join(" · ")}
                        </span>
                        {b.totalPrice > 0 && <span className="block text-[11px] tabular-nums text-slate-600">{formatMoney(b.totalPrice, b.currency)}</span>}
                      </button>
                      {alerts.length > 0 && (
                        <p className={`mt-1 flex items-start gap-0.5 text-[11px] leading-4 ${alerts.some((a) => a.level === "danger") ? "text-rose-600" : "text-amber-700"}`}>
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                          <span className="min-w-0">{alerts[0].text}</span>
                        </p>
                      )}
                      <select
                        aria-label={`${b.customerName} 단계`}
                        value={b.status}
                        onChange={(e) => onMove(b, e.target.value as BookingStatus)}
                        className="mt-1.5 w-full rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[11px] text-slate-600"
                      >
                        {BOOKING_STATUSES.map((x) => (
                          <option key={x} value={x}>
                            {STATUS_LABEL[x]}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
