import { describe, expect, it } from "vitest";
import { startKind } from "@/components/form/StartBox";
import { activeChip, chipPatch, PRODUCT_CHIPS } from "@/components/form/ProductTypeChips";
import { conditionsLabel, sameConditions } from "@/lib/lastConditions";
import { homeTasks } from "@/lib/homeBoard";
import type { Booking } from "@/lib/bookings";
import type { TripInput } from "@/types";

describe("startKind — 붙여 넣은 글의 종류", () => {
  it("링크 / 일정표 / 한 줄 요청", () => {
    expect(startKind("https://pkgtour.naver.com/products/x")).toBe("link");
    expect(startKind("DAY 1 인천 출발")).toBe("course");
    expect(startKind("제1일 인천")).toBe("course");
    expect(startKind("a\nb\nc")).toBe("course");
    expect(startKind("다낭 3박5일 6명")).toBe("request");
    expect(startKind(" ")).toBeNull();
  });
});

describe("상품 유형 칩", () => {
  const base = { operatingModel: "semi", productTier: "standard", travelType: "semi" } as Pick<TripInput, "operatingModel" | "productTier" | "travelType">;
  it("지금 입력과 같은 칩", () => {
    expect(activeChip(base)?.id).toBe("semi");
    expect(activeChip({ ...base, travelType: "senior" })).toBeNull();
    expect(activeChip({ operatingModel: "full", productTier: "premium", travelType: "senior" })?.id).toBe("senior");
    expect(activeChip({ operatingModel: "airtel", productTier: "value", travelType: "semi" })?.id).toBe("airtel");
  });
  it("효도 관광 → 시니어, 다시 풀패키지 → 일반 유형으로", () => {
    const senior = PRODUCT_CHIPS.find((c) => c.id === "senior")!;
    expect(chipPatch(senior, base)).toEqual({ operatingModel: "full", productTier: "premium", travelType: "senior" });
    const full = PRODUCT_CHIPS.find((c) => c.id === "full")!;
    expect(chipPatch(full, { travelType: "senior" }).travelType).toBe("package");
    // 무장애처럼 칩에 없는 고객 유형은 그대로 둔다
    expect(chipPatch(full, { travelType: "accessible" }).travelType).toBe("accessible");
  });
});

describe("지난번 조건", () => {
  it("같은지·글", () => {
    const input = { destination: "다낭", days: 5, nights: 3, travelers: 6 } as TripInput;
    expect(sameConditions(input, { destination: "다낭", days: 5 })).toBe(true);
    expect(sameConditions(input, { destination: "후쿠오카" })).toBe(false);
    expect(conditionsLabel({ destination: "다낭", days: 5, nights: 3, travelers: 6 })).toBe("다낭 · 3박 5일 · 6명");
  });
});

describe("홈 — 오늘 할 일", () => {
  const b = (patch: Partial<Booking>): Booking => ({ id: "b", customerName: "김", destination: "다낭", status: "deposit", totalPrice: 1000, paidAmount: 300, balanceDue: "", departureDate: "", travelers: 4, currency: "KRW", ...patch }) as Booking;
  const today = new Date("2026-12-28T09:00:00Z");
  it("잔금 기한 7일 이내·출발 14일 이내, 가까운 순", () => {
    const tasks = homeTasks([b({ id: "a", balanceDue: "2027-01-02" }), b({ id: "c", departureDate: "2027-01-05" }), b({ id: "d", balanceDue: "2027-02-01" }), b({ id: "e", status: "cancelled", departureDate: "2026-12-30" })], today);
    expect(tasks.map((t) => t.id)).toEqual(["a-balance", "c-dep"]);
    expect(tasks[0].title).toBe("잔금 기한 5일 남음");
    expect(tasks[0].detail).toContain("미수 700 원");
  });
  it("지난 잔금 기한도 보이고, 견적 단계는 잔금을 보지 않는다", () => {
    expect(homeTasks([b({ balanceDue: "2026-12-20" })], today)[0].title).toBe("잔금 기한 8일 지남");
    expect(homeTasks([b({ status: "quoted", balanceDue: "2026-12-30" })], today)).toEqual([]);
  });
});
