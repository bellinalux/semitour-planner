import { beforeEach, describe, expect, it } from "vitest";
import { blankDay, blankHotel, blankLine, blankManualQuote, copyManualQuote, deleteManualQuote, filledDays, hotelAmount, lineAmount, loadManualQuotes, manualQuoteText, manualTotals, mealsText, normalizeManualQuote, parseAmount, roomsFor, saveManualQuote } from "@/lib/manualQuote";

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  };
});

const line = (unitPrice: number, qty: number, item = "x") => ({ ...blankLine(item), unitPrice, qty });

describe("수기 견적서", () => {
  it("금액 글 읽기 — 쉼표·만·천·음수", () => {
    expect(parseAmount("1,200,000")).toBe(1_200_000);
    expect(parseAmount("120만")).toBe(1_200_000);
    expect(parseAmount("12.5만")).toBe(125_000);
    expect(parseAmount("-5만")).toBe(-50_000);
    expect(parseAmount("3천")).toBe(3_000);
    expect(parseAmount("45,000원")).toBe(45_000);
    expect(parseAmount("")).toBe(0);
    expect(parseAmount("abc")).toBe(0);
  });
  it("줄 금액·합계·1인 요금(100원 올림)·할인", () => {
    expect(lineAmount(line(350_000, 4))).toBe(1_400_000);
    const t = manualTotals({ travelers: 3, lines: [line(350_000, 3), line(120_000, 2), line(-50_000, 1)] });
    expect(t.total).toBe(1_240_000);
    expect(t.perPerson).toBe(413_400);
    expect(manualTotals({ travelers: 2, lines: [] })).toMatchObject({ total: 0, perPerson: 0 });
  });
  it("새로 만들 때 지금 입력의 고객·여행지·인원·일수 — 날짜 수만큼 일정, 박수·객실 수로 호텔 한 줄", () => {
    const q = blankManualQuote({ customer: "김철수", destination: "후쿠오카", travelers: 5, period: "2박 3일", dayCount: 3, nights: 2 });
    expect(q).toMatchObject({ customer: "김철수", destination: "후쿠오카", travelers: 5, period: "2박 3일", showPerPerson: true, priceMode: "items" });
    expect(q.lines.map((l) => l.item)).toEqual(["항공권"]);
    expect(q.days).toHaveLength(3);
    expect(q.hotels).toEqual([expect.objectContaining({ nights: 2, rooms: 3, rate: 0 })]);
    expect(blankManualQuote().days).toEqual([]);
    expect(blankManualQuote().hotels).toEqual([]);
    expect(roomsFor(1)).toBe(1);
    expect(roomsFor(4)).toBe(2);
  });
  it("호텔 금액 = 1실 1박 × 객실 × 박수, 합계에 더한다", () => {
    const h = { ...blankHotel(2, 3), rate: 120_000 };
    expect(hotelAmount(h)).toBe(720_000);
    const t = manualTotals({ travelers: 6, lines: [line(400_000, 6)], hotels: [h] });
    expect(t).toEqual({ total: 3_120_000, perPerson: 520_000, hotels: 720_000, items: 2_400_000 });
  });
  it("전체 금액만 — 총액 또는 1인 요금으로, 항목은 계산에 넣지 않는다", () => {
    const base = { travelers: 3, lines: [line(999_999, 1)], hotels: [{ ...blankHotel(1, 1), rate: 50_000 }], priceMode: "total" as const };
    expect(manualTotals({ ...base, fixedBasis: "total", fixedAmount: 1_000_000 })).toMatchObject({ total: 1_000_000, perPerson: 333_400 });
    expect(manualTotals({ ...base, fixedBasis: "perPerson", fixedAmount: 450_000 })).toMatchObject({ total: 1_350_000, perPerson: 450_000 });
    expect(manualTotals({ ...base, fixedBasis: "total", fixedAmount: 0 })).toMatchObject({ total: 0, perPerson: 0 });
  });
  it("일정 — 식사 한 줄, 적은 날만", () => {
    expect(mealsText({ breakfast: "호텔식", lunch: "", dinner: "자유식" })).toBe("조 호텔식 · 석 자유식");
    const days = [{ ...blankDay(), title: "후쿠오카" }, blankDay(), { ...blankDay(), hotel: "A 호텔" }];
    expect(filledDays({ days }).map((d) => days.indexOf(d))).toEqual([0, 2]);
  });
  it("예전 저장본(일정 요약 글·호텔 없음)도 불러온다", () => {
    const old = normalizeManualQuote({ id: "old", travelers: 2, lines: [], schedule: "DAY 1 인천 → 후쿠오카\nDAY 2: 유후인" })!;
    expect(old.days.map((d) => d.plan)).toEqual(["인천 → 후쿠오카", "유후인"]);
    expect(old.hotels).toEqual([]);
    expect(old.priceMode).toBe("items");
    expect(old.fixedBasis).toBe("total");
  });
  it("저장·불러오기·덮어쓰기·삭제·사본", () => {
    const a = { ...blankManualQuote(), title: "A" };
    const b = { ...blankManualQuote(), title: "B" };
    saveManualQuote(a);
    saveManualQuote(b);
    saveManualQuote({ ...a, title: "A2" });
    const list = loadManualQuotes();
    expect(list.map((x) => x.title)).toEqual(["A2", "B"]);
    expect(list[0].savedAt).toBeTruthy();
    expect(deleteManualQuote(b.id).map((x) => x.title)).toEqual(["A2"]);
    const c = copyManualQuote(list[0]);
    expect(c.id).not.toBe(a.id);
    expect(c.title).toBe("A2 (사본)");
    expect(c.lines[0].id).not.toBe(list[0].lines[0].id);
  });
  it("깨진 저장 자료는 거른다", () => {
    mem.set("semitour-planner:manualQuotes:v1", JSON.stringify([{ id: "" }, null, { id: "ok", travelers: "x", lines: [{ item: "호텔", unitPrice: "100000", qty: 2 }, 5] }]));
    const list = loadManualQuotes();
    expect(list).toHaveLength(1);
    expect(list[0].travelers).toBe(1);
    expect(list[0].lines).toEqual([expect.objectContaining({ item: "호텔", unitPrice: 100_000, qty: 2 })]);
    mem.set("semitour-planner:manualQuotes:v1", "not json");
    expect(loadManualQuotes()).toEqual([]);
    expect(normalizeManualQuote("x")).toBeNull();
  });
  it("글로 복사 — 일정·호텔·전체 금액만", () => {
    const q = {
      ...blankManualQuote({ destination: "후쿠오카", travelers: 2 }),
      days: [{ ...blankDay(), title: "인천 → 후쿠오카", plan: "다자이후\n텐진", breakfast: "", lunch: "현지식", dinner: "", hotel: "A 호텔" }],
      hotels: [{ ...blankHotel(2, 1), name: "A 호텔", rate: 100_000 }],
    };
    const text = manualQuoteText(q);
    expect(text).toContain("[일정]\nDAY 1 인천 → 후쿠오카\n  다자이후\n  텐진\n  식사: 중 현지식\n  숙박: A 호텔");
    expect(text).toContain("- 호텔 A 호텔: 100,000원 × 1실 × 2박 = 200,000원");
    const only = manualQuoteText({ ...q, priceMode: "total", fixedBasis: "perPerson", fixedAmount: 500_000 });
    expect(only).not.toContain("- 호텔");
    expect(only).toContain("총 금액 1,000,000원 · 1인 500,000원");
  });
  it("글로 복사 — 항목·합계·1인·포함·유효기간·회사", () => {
    const q = { ...blankManualQuote({ destination: "후쿠오카", travelers: 2, period: "2박 3일" }), hotels: [], title: "후쿠오카 골프", lines: [{ ...line(400_000, 2, "항공권"), unit: "인" }], includes: "왕복 항공권\n호텔", validUntil: "2027-01-05" };
    const text = manualQuoteText(q, "스케치북트래블");
    expect(text).toContain("후쿠오카 골프");
    expect(text).toContain("- 항공권: 400,000원 × 2인 = 800,000원");
    expect(text).toContain("합계 800,000원 · 1인 400,000원");
    expect(text).toContain("포함: 왕복 항공권, 호텔");
    expect(text).toContain("유효기간: 2027-01-05까지");
    expect(text).toContain("스케치북트래블");
    expect(text).not.toMatch(/\n\n\n/);
  });
});
