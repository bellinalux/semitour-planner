import { beforeEach, describe, expect, it } from "vitest";
import { blankLine, blankManualQuote, copyManualQuote, deleteManualQuote, lineAmount, loadManualQuotes, manualQuoteText, manualTotals, normalizeManualQuote, parseAmount, saveManualQuote } from "@/lib/manualQuote";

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
    expect(manualTotals({ travelers: 2, lines: [] })).toEqual({ total: 0, perPerson: 0 });
  });
  it("새로 만들 때 지금 입력의 고객·여행지·인원", () => {
    const q = blankManualQuote({ customer: "김철수", destination: "후쿠오카", travelers: 6, period: "2박 3일" });
    expect(q).toMatchObject({ customer: "김철수", destination: "후쿠오카", travelers: 6, period: "2박 3일", showPerPerson: true });
    expect(q.lines.map((l) => l.item)).toEqual(["항공권", "호텔"]);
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
  it("글로 복사 — 항목·합계·1인·포함·유효기간·회사", () => {
    const q = { ...blankManualQuote({ destination: "후쿠오카", travelers: 2, period: "2박 3일" }), title: "후쿠오카 골프", lines: [{ ...line(400_000, 2, "항공권"), unit: "인" }], includes: "왕복 항공권\n호텔", validUntil: "2027-01-05" };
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
