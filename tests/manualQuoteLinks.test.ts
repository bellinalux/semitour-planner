import { describe, expect, it } from "vitest";
import { blankManualQuote, blankStop, type ManualQuote } from "@/lib/manualQuote";
import { bookingFromManual, daysFromPlan, sharedFromManual } from "@/lib/manualQuoteLinks";
import { sharedItinerarySchema } from "@/lib/shareItinerary";
import type { DayPlan, ItineraryItem } from "@/types";

const item = (id: string, name: string, type: ItineraryItem["type"], stay = 60): ItineraryItem =>
  ({ id, name, type, description: `${name} 설명. 둘째 문장.`, stayMinutes: stay, travelMinutesToNext: 20, entryFee: 0, mealCost: 0, isEstimated: false }) as ItineraryItem;

const quote = (): ManualQuote => ({
  ...blankManualQuote({ customer: "김철수", contact: "kim@example.com", destination: "후쿠오카", travelers: 4, startDate: "2027-01-09", period: "2박 3일" }),
  title: "후쿠오카 3일",
  lines: [{ id: "l1", item: "항공권", detail: "", unitPrice: 300_000, qty: 4, unit: "인", cost: 250_000 }],
  days: [{ id: "d1", title: "후쿠오카", stops: [{ ...blankStop(), time: "10:00", place: "다자이후", desc: "신사", transport: "전용차량" }], breakfast: "", lunch: "현지식", dinner: "", hotel: "A 호텔" }],
  includes: "항공권",
});

describe("수기 견적서 잇기", () => {
  it("플래너 일정 → 날짜별 코스 (시간·식사·숙박)", () => {
    const plan: DayPlan[] = [
      { day: 1, theme: "후쿠오카 시내", kind: "linear", overnightCity: "후쿠오카", amGuided: [], pmFreeOptions: [], items: [item("a", "다자이후 텐만구", "sightseeing"), item("b", "이치란 라멘", "meal"), item("c", "캐널시티", "shopping")], meetingTime: "09:00" },
    ];
    const [d] = daysFromPlan(plan);
    expect(d.title).toBe("후쿠오카 시내");
    expect(d.stops.map((x) => [x.time, x.place, x.kind])).toEqual([
      ["09:00", "다자이후 텐만구", "sight"],
      ["10:20", "이치란 라멘", "meal"],
      ["11:40", "캐널시티", "sight"],
    ]);
    expect(d.stops[0].desc).toBe("다자이후 텐만구 설명");
    expect(d.lunch).toBe("이치란 라멘");
    expect(d.hotel).toBe("후쿠오카 호텔");
  });
  it("예약 관리 — 견적 발송 단계, 이메일 연락처, 금액·인원, 다시 등록하면 직원 메모는 남긴다", () => {
    const b = bookingFromManual(quote(), null, "b-test-1234", "홍길동");
    expect(b).toMatchObject({ id: "b-test-1234", customerName: "김철수", email: "kim@example.com", phone: "", destination: "후쿠오카", departureDate: "2027-01-09", days: 3, nights: 2, travelers: 4, totalPrice: 1_200_000, status: "quoted", planName: "수기 견적: 후쿠오카 3일" });
    const again = bookingFromManual({ ...quote(), travelers: 5, lines: [{ ...quote().lines[0], qty: 5 }] }, { ...b, status: "contracted", memo: `${b.memo}\n2027-01-02 고객 연락` }, b.id, "");
    expect(again).toMatchObject({ status: "contracted", travelers: 5, totalPrice: 1_500_000 });
    expect(again.memo).toContain("고객 연락");
    expect(again.memo.match(/수기 견적서 「/g)).toHaveLength(1);
  });
  it("고객 웹 링크 — 공유 형식에 맞고 원가는 넣지 않는다", () => {
    const s = sharedFromManual(quote(), { name: "스케치북트래블", phone: "02", email: "" } as never);
    expect(sharedItinerarySchema.safeParse(s).success).toBe(true);
    expect(s.priceLine).toBe("1인 300,000원 (4명 기준)");
    expect(s.days[0]).toMatchObject({ day: 1, date: "1/9(토)", theme: "후쿠오카", hotel: "A 호텔", meals: "중 현지식" });
    expect(s.days[0].items[0]).toMatchObject({ time: "10:00", name: "다자이후", note: "신사 · 전용차량", kind: "sight" });
    expect(JSON.stringify(s)).not.toContain("250");
  });
});
