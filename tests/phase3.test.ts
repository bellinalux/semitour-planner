import { describe, expect, it } from "vitest";
import { applyConfirmations, parseConfirmation, type BookingConfirmation } from "@/lib/bookingConfirm";
import type { Booking } from "@/lib/bookings";
import { blankLine, blankManualQuote, type ManualQuote } from "@/lib/manualQuote";
import { changeNoticeText, diffManual, MAX_VERSIONS, normalizeVersions, withVersion } from "@/lib/manualQuoteVersions";

const booking = (patch: Partial<Booking>): Booking =>
  ({ id: "b-test1", customerName: "김고객", destination: "다낭", status: "quoted", totalPrice: 1000, paidAmount: 0, travelers: 4, memo: "", history: [], updatedAt: "2026-12-01T00:00:00.000Z", currency: "KRW", ...patch }) as Booking;
const conf = (patch: Partial<BookingConfirmation> = {}): BookingConfirmation => ({ id: "c1", bookingId: "b-test1", shareId: "s", at: "2026-12-28T01:00:00.000Z", name: "김고객", contact: "010-1234-5678", travelers: 5, options: ["야경 투어"], message: "", title: "다낭 3박5일", ...patch });

describe("고객 「이 견적으로 확정」 합치기", () => {
  it("견적 발송 → 계약, 인원·이력·메모", () => {
    const { list, applied } = applyConfirmations([booking({})], [conf()]);
    expect(applied).toBe(1);
    expect(list[0].status).toBe("contracted");
    expect(list[0].travelers).toBe(5);
    expect(list[0].history[0]).toMatchObject({ by: "고객(웹 링크)" });
    expect(list[0].history[0].text).toContain("견적 발송 → 계약");
    expect(list[0].memo).toContain("웹 확정: 김고객 · 010-1234-5678");
  });
  it("이미 계약 이후면 상태는 두고 이력만, 다른 예약·모르는 예약은 그대로", () => {
    const { list } = applyConfirmations([booking({ status: "deposit" }), booking({ id: "b-other" })], [conf(), conf({ id: "c2", bookingId: "b-none" })]);
    expect(list[0].status).toBe("deposit");
    expect(list[0].history).toHaveLength(1);
    expect(list[1].history).toHaveLength(0);
  });
  it("저장된 값 읽기 — 예약 번호 없으면 버림", () => {
    expect(parseConfirmation({ id: "x" })).toBeNull();
    expect(parseConfirmation({ ...conf(), options: ["a", 3] })?.options).toEqual(["a"]);
  });
});

describe("수기 견적서 버전", () => {
  const q0 = (): ManualQuote => ({ ...blankManualQuote({ customer: "박", travelers: 2 }), lines: [{ ...blankLine("항공권"), unitPrice: 300000, qty: 2 }] });
  it("처음 저장은 1차, 같은 내용은 그대로, 바뀌면 2차", () => {
    const v1 = withVersion(q0(), "김직원", "2026-12-28T00:00:00Z");
    expect(v1.versions?.map((v) => v.n)).toEqual([1]);
    expect(v1.versions?.[0].total).toBe(600000);
    expect(withVersion(v1, "김직원").versions).toHaveLength(1);
    const changed = { ...v1, lines: [{ ...v1.lines[0], unitPrice: 280000 }] };
    const v2 = withVersion(changed, "김직원");
    expect(v2.versions?.map((v) => v.n)).toEqual([1, 2]);
    // 버전 안에는 버전이 또 들어가지 않는다
    expect(v2.versions?.[1].snap.versions).toBeUndefined();
  });
  it(`최근 ${MAX_VERSIONS}개만 남기고 번호는 이어진다`, () => {
    let q = q0();
    for (let i = 1; i <= 7; i++) q = withVersion({ ...q, travelers: i + 1 }, "a");
    expect(q.versions?.map((v) => v.n)).toEqual([3, 4, 5, 6, 7]);
    expect(normalizeVersions(q.versions, q.id)).toHaveLength(5);
  });
  it("바뀐 점과 고객 안내 글", () => {
    const a = q0();
    const b: ManualQuote = { ...a, travelers: 3, lines: [{ ...a.lines[0], unitPrice: 280000 }, { ...blankLine("가이드"), unitPrice: 100000 }] };
    const d = diffManual(a, b);
    expect(d).toContain("인원 2 → 3");
    expect(d.some((x) => x.startsWith("항공권 단가·수량"))).toBe(true);
    expect(d.some((x) => x.startsWith("항목 추가: 가이드"))).toBe(true);
    expect(changeNoticeText(a, b, 1, 2)).toContain("박 고객님, 견적 1차 → 2차");
  });
});
