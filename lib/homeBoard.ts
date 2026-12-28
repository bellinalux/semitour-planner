import type { Booking } from "@/lib/bookings";

/** 홈 화면 「오늘 할 일」 — 잔금 기한·출발 임박 예약 */
export interface HomeTask {
  id: string;
  kind: "balance" | "departure";
  title: string;
  detail: string;
  days: number;
}

const DAY = 86_400_000;
const daysUntil = (iso: string, today: Date) => Math.round((Date.parse(`${iso}T00:00:00`) - Date.parse(`${today.toISOString().slice(0, 10)}T00:00:00`)) / DAY);
const when = (d: number) => (d < 0 ? `${-d}일 지남` : d === 0 ? "오늘" : `${d}일 남음`);

export function homeTasks(list: Booking[], today = new Date()): HomeTask[] {
  const out: HomeTask[] = [];
  for (const b of list) {
    if (b.status === "cancelled" || b.status === "departed") continue;
    const who = [b.customerName || "이름 없음", b.destination].filter(Boolean).join(" · ");
    const unpaid = Math.max(0, b.totalPrice - b.paidAmount);
    if (b.balanceDue && unpaid > 0 && b.status !== "inquiry" && b.status !== "quoted") {
      const d = daysUntil(b.balanceDue, today);
      if (d <= 7) out.push({ id: `${b.id}-balance`, kind: "balance", title: `잔금 기한 ${when(d)}`, detail: `${who} · 미수 ${unpaid.toLocaleString("ko-KR")} ${b.currency === "KRW" ? "원" : b.currency}`, days: d });
    }
    if (b.departureDate) {
      const d = daysUntil(b.departureDate, today);
      if (d >= 0 && d <= 14) out.push({ id: `${b.id}-dep`, kind: "departure", title: `출발 ${when(d)}`, detail: `${who} · ${b.departureDate.slice(5).replace("-", "/")} 출발${b.travelers ? ` · ${b.travelers}명` : ""}`, days: d });
    }
  }
  return out.sort((a, b) => a.days - b.days).slice(0, 8);
}
