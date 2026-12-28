import type { Booking, BookingStatus } from "@/lib/bookings";
import { STATUS_LABEL } from "@/lib/bookings";

/** 고객이 웹 일정표에서 누른 「이 견적으로 확정」 한 건 (서버가 따로 칸에 넣었다가 예약 목록을 열 때 합친다) */
export interface BookingConfirmation {
  id: string;
  bookingId: string;
  shareId: string;
  at: string;
  name: string;
  contact: string;
  travelers: number;
  options: string[];
  message: string;
  title: string;
}

/** 확정하면 「계약」으로 넘어가는 상태 (이미 계약 이후거나 취소면 상태는 두고 이력만) */
const BEFORE_CONTRACT: BookingStatus[] = ["inquiry", "quoted"];

export function parseConfirmation(raw: unknown): BookingConfirmation | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const s = (k: string, max: number) => (typeof o[k] === "string" ? (o[k] as string).slice(0, max) : "");
  if (!s("bookingId", 40) || !s("id", 40)) return null;
  return {
    id: s("id", 40),
    bookingId: s("bookingId", 40),
    shareId: s("shareId", 40),
    at: s("at", 40),
    name: s("name", 40),
    contact: s("contact", 60),
    travelers: typeof o.travelers === "number" && Number.isFinite(o.travelers) ? Math.max(0, Math.round(o.travelers)) : 0,
    options: Array.isArray(o.options) ? o.options.filter((x): x is string => typeof x === "string").slice(0, 30) : [],
    message: s("message", 500),
    title: s("title", 120),
  };
}

/** 확정 기록을 예약 목록에 합친다 — 견적 단계면 「계약」으로, 이력·메모에 고객 확정을 남긴다 */
export function applyConfirmations(list: Booking[], confirmations: BookingConfirmation[]): { list: Booking[]; applied: number } {
  let applied = 0;
  const next = list.map((b) => {
    const mine = confirmations.filter((c) => c.bookingId === b.id).sort((x, y) => x.at.localeCompare(y.at));
    if (mine.length === 0) return b;
    let cur = b;
    for (const c of mine) {
      applied += 1;
      const toContract = BEFORE_CONTRACT.includes(cur.status);
      const who = [c.name, c.contact].filter(Boolean).join(" · ");
      const extra = [c.travelers ? `${c.travelers}명` : "", c.options.length ? `선택관광 ${c.options.join(", ")}` : "", c.message].filter(Boolean).join(" · ");
      const text = `고객이 웹 일정표에서 이 견적으로 확정 (${who})${extra ? ` — ${extra}` : ""}${toContract ? ` · 상태: ${STATUS_LABEL[cur.status]} → ${STATUS_LABEL.contracted}` : ""}`;
      cur = {
        ...cur,
        status: toContract ? "contracted" : cur.status,
        travelers: toContract && c.travelers > 0 ? c.travelers : cur.travelers,
        memo: `${cur.memo ? `${cur.memo}\n` : ""}${c.at.slice(0, 10)} 웹 확정: ${who}${extra ? ` (${extra})` : ""}`.slice(0, 2000),
        updatedAt: c.at || cur.updatedAt,
        history: [{ at: c.at, by: "고객(웹 링크)", text: text.slice(0, 300) }, ...cur.history].slice(0, 100),
      };
    }
    return cur;
  });
  return { list: next, applied };
}
