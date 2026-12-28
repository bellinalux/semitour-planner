/**
 * 수기 견적서 ↔ 다른 화면 잇기
 *  - 플래너에서 만든 일정(DayPlan) → 수기 견적서 날짜별 코스
 *  - 수기 견적서 → 예약 관리(예약 한 건) / 고객 웹 링크(/t/아이디)
 */
import { computeItemTimings, dayMeetingTime } from "@/lib/dayLoad";
import type { Booking } from "@/lib/bookings";
import type { SharedItinerary } from "@/lib/shareItinerary";
import type { CompanyProfile, DayPlan, ItineraryItem } from "@/types";
import { blankDay, dayDateLabel, extraPriceText, filledDays, filledStops, manualTotals, mealsText, newLineId, textLines, tierPrices, won, type ManualDay, type ManualQuote, type ManualStopKind } from "./manualQuote";

const KIND: Record<string, ManualStopKind> = { flight: "flight", transfer: "move", hotel: "hotel", meal: "meal", free_time: "free" };

/** 하루에 실제로 나가는 항목 (반자유 날은 오전 + 첫 번째 오후 코스) */
function itemsOf(d: DayPlan): ItineraryItem[] {
  return d.kind === "linear" ? d.items : [...d.amGuided, ...(d.pmFreeOptions[0]?.items ?? [])];
}

/** 플래너 일정 → 수기 견적서 날짜별 코스 (시간·장소·설명·교통, 점심·저녁 식당, 숙박) */
export function daysFromPlan(plan: DayPlan[]): ManualDay[] {
  return plan.slice(0, 30).map((d) => {
    const items = itemsOf(d);
    const timing = computeItemTimings(items, dayMeetingTime(d));
    const day = blankDay(d.theme ?? "");
    for (const it of items) {
      const time = timing.get(it.id)?.start ?? "";
      const kind = KIND[it.type ?? ""] ?? "sight";
      if (kind === "meal") {
        const hour = Number(time.slice(0, 2));
        if (Number.isFinite(hour) && time && hour < 10) day.breakfast ||= it.name;
        else if (Number.isFinite(hour) && time && hour < 16) day.lunch ||= it.name;
        else day.dinner ||= it.name;
      }
      if (kind === "hotel" && !day.hotel) day.hotel = it.name;
      day.stops.push({ id: newLineId(), time, place: it.name, desc: (it.description ?? "").split(/[.。]\s/)[0].slice(0, 120), transport: kind === "move" ? "전용차량" : "", kind });
    }
    if (!day.hotel && d.overnightCity) day.hotel = `${d.overnightCity} 호텔`;
    return day;
  });
}

/** 연락처 → 전화·이메일 */
const splitContact = (c: string) => (/@/.test(c) ? { phone: "", email: c.trim().slice(0, 120) } : { phone: c.trim().slice(0, 40), email: "" });

/** 「N박 M일」에서 박·일 */
function spanOf(q: ManualQuote): { nights: number; days: number } {
  const m = /(\d+)\s*박\s*(\d+)\s*일/.exec(q.period);
  if (m) return { nights: Number(m[1]), days: Number(m[2]) };
  const days = q.days.length;
  return { nights: Math.max(0, days - 1), days };
}

/** 수기 견적서 → 예약 관리의 예약 한 건 (견적 발송 단계). 이미 등록한 예약이면 그 번호·이력을 그대로 쓴다 */
export function bookingFromManual(q: ManualQuote, prev: Booking | null, id: string, by: string): Booking {
  const now = new Date().toISOString();
  const { total } = manualTotals(q);
  const span = spanOf(q);
  const memo = [`수기 견적서 「${q.title || q.destination || "제목 없음"}」 ${won(total)} (${q.travelers}명)`, extraPriceText(q)].filter(Boolean).join("\n");
  const base: Booking = prev ?? {
    id,
    createdAt: now,
    updatedAt: now,
    owner: by,
    ownerId: "",
    customerName: "",
    phone: "",
    email: "",
    destination: "",
    departureDate: "",
    days: 0,
    nights: 0,
    travelers: 1,
    currency: "KRW",
    totalPrice: 0,
    depositAmount: 0,
    paidAmount: 0,
    depositDue: "",
    balanceDue: "",
    status: "quoted",
    planName: "",
    memo: "",
    history: [],
  };
  const contact = q.contact ? splitContact(q.contact) : { phone: base.phone, email: base.email };
  return {
    ...base,
    customerName: (q.customer || q.title || "이름 없음").slice(0, 60),
    phone: contact.phone,
    email: contact.email,
    destination: (q.destination || base.destination).slice(0, 100),
    departureDate: q.startDate || base.departureDate,
    days: span.days || base.days,
    nights: span.nights || base.nights,
    travelers: q.travelers,
    totalPrice: total,
    planName: `수기 견적: ${q.title || q.destination || "제목 없음"}`.slice(0, 120),
    // 직원이 예약 관리에서 적은 메모는 남기고 견적 줄만 새로
    memo: prev ? [memo, ...prev.memo.split("\n").filter((l) => !l.startsWith("수기 견적서 「") && l !== extraPriceText(q))].join("\n").slice(0, 2000) : memo,
    updatedAt: prev?.updatedAt ?? now,
  };
}

const cut = (s: string, n: number) => s.slice(0, n);

/** 수기 견적서 → 고객 웹 일정표(/t/아이디) 내용. 원가·업체 정보는 넣지 않는다 */
export function sharedFromManual(q: ManualQuote, company: CompanyProfile): SharedItinerary {
  const { total, perPerson } = manualTotals(q);
  const tiers = tierPrices(q);
  const priceLine = total > 0 ? (q.showPerPerson ? `1인 ${won(perPerson)} (${q.travelers}명 기준)` : `총 ${won(total)} (${q.travelers}명)`) : "";
  const notices = [
    ...(tiers.length ? [`인원별 1인 요금: ${tiers.map((t) => `${t.pax}명 ${won(t.perPerson)}`).join(" / ")}`] : []),
    ...(extraPriceText(q) ? [extraPriceText(q)] : []),
    ...(q.validUntil ? [`견적 유효기간: ${q.validUntil}까지`] : []),
    ...textLines(q.notes),
  ];
  return {
    title: cut(q.title || `${q.destination} 여행 견적`, 120),
    destination: cut(q.destination, 100),
    period: cut(q.period, 80),
    travelers: Math.min(500, q.travelers),
    priceLine: cut(priceLine, 120),
    days: filledDays(q)
      .slice(0, 60)
      .map((d) => {
        const n = q.days.indexOf(d) + 1;
        return {
          day: n,
          date: cut(dayDateLabel(q.startDate, n - 1), 20),
          theme: cut(d.title, 120),
          hotel: cut(d.hotel, 120),
          meals: cut(mealsText(d), 160),
          items: filledStops(d)
            .slice(0, 40)
            .map((x) => ({ time: cut(x.time, 20), name: cut(x.place || x.desc, 160), kind: x.kind, note: cut([x.place ? x.desc : "", x.transport].filter(Boolean).join(" · "), 200) })),
        };
      }),
    included: textLines(q.includes).slice(0, 40).map((x) => cut(x, 120)),
    excluded: textLines(q.excludes).slice(0, 40).map((x) => cut(x, 120)),
    notices: notices.slice(0, 20).map((x) => cut(x, 300)),
    company: { name: cut(company.name ?? "", 80), phone: cut(company.phone ?? "", 40), email: cut(company.email ?? "", 120) },
    updatedAt: new Date().toISOString(),
    packing: [],
    tags: [],
    lang: "ko",
    options: [],
    bookable: true,
    bookingId: q.bookingId ?? "",
    cancel: [],
    cancelNotes: [],
  };
}
