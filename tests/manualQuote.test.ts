import { beforeEach, describe, expect, it } from "vitest";
import { blankDay, blankHotel, blankStop, dayDateLabel, parseCourseText, parseStopLine, quoteFromTemplate, syncPeriod, templateFrom, tierPrices, blankLine, blankManualQuote, copyManualQuote, deleteManualQuote, filledDays, hotelAmount, lineAmount, loadManualQuotes, manualQuoteText, manualTotals, mealsText, normalizeManualQuote, parseAmount, roomsFor, saveManualQuote } from "@/lib/manualQuote";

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
    expect(t).toEqual({ total: 3_120_000, perPerson: 520_000, hotels: 720_000, items: 2_400_000, cost: 0, margin: 0, uncosted: 0 });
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
    expect(old.days.map((d) => d.stops.map((x) => x.place))).toEqual([["인천 → 후쿠오카"], ["유후인"]]);
    // 23번 PR 저장본 (일정이 글 한 칸)
    const mid = normalizeManualQuote({ id: "mid", travelers: 2, lines: [], days: [{ id: "d1", title: "후쿠오카", plan: "09:00 공항 출발\n다자이후 텐만구 - 학문의 신", hotel: "A" }] })!;
    expect(mid.days[0].stops.map((x) => [x.time, x.place, x.desc])).toEqual([
      ["09:00", "공항 출발", ""],
      ["", "다자이후 텐만구", "학문의 신"],
    ]);
    expect(mid.startDate).toBe("");
    expect(mid.rates).toEqual({});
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
      days: [{ ...blankDay(), title: "인천 → 후쿠오카", stops: [{ ...blankStop(), place: "다자이후" }, { ...blankStop(), time: "15:00", place: "텐진", transport: "도보" }], breakfast: "", lunch: "현지식", dinner: "", hotel: "A 호텔" }],
      hotels: [{ ...blankHotel(2, 1), name: "A 호텔", rate: 100_000 }],
    };
    const text = manualQuoteText(q);
    expect(text).toContain("[일정]\nDAY 1 인천 → 후쿠오카\n  다자이후\n  15:00 텐진 [도보]\n  식사: 중 현지식\n  숙박: A 호텔");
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

describe("수기 견적서 — 세부 코스·붙여넣기·원가·외화·인원별 요금", () => {
  it("코스 한 줄 읽기 — 시간·장소·설명·교통편·구분", () => {
    expect(parseStopLine("09:00 인천공항 출발 (KE787)")).toMatchObject({ time: "09:00", place: "인천공항 출발", transport: "KE787", kind: "flight" });
    expect(parseStopLine("- 다자이후 텐만구 - 학문의 신을 모신 신사 (전용차량)")).toMatchObject({ time: "", place: "다자이후 텐만구", desc: "학문의 신을 모신 신사", transport: "전용차량", kind: "sight" });
    expect(parseStopLine("12시30분 중식 - 현지식")).toMatchObject({ time: "12:30", kind: "meal" });
    expect(parseStopLine("호텔 체크인 및 휴식")).toMatchObject({ kind: "hotel" });
    expect(parseStopLine("오후 자유시간")).toMatchObject({ time: "오후", kind: "free" });
    expect(parseStopLine("08:30 호텔 출발 (전용차량)")).toMatchObject({ time: "08:30", kind: "move", transport: "전용차량" });
  });
  it("업체 일정표 글을 날짜별로 나눈다 (DAY / 제n일 / n일차, 식사·호텔 줄)", () => {
    const days = parseCourseText(
      ["DAY 1 인천 → 후쿠오카", "09:00 인천공항 출발 (KE787)", "다자이후 텐만구 - 학문의 신 (전용차량)", "중식: 현지식 / 석식: 호텔식", "호텔: 하카타 그린 호텔", "", "제2일 유후인", "유후인 마을 산책", "조식: 호텔식", "3일차: 귀국", "후쿠오카 공항 출발"].join("\n"),
    );
    expect(days.map((d) => d.title)).toEqual(["인천 → 후쿠오카", "유후인", "귀국"]);
    expect(days[0].stops.map((x) => x.place)).toEqual(["인천공항 출발", "다자이후 텐만구"]);
    expect(days[0]).toMatchObject({ lunch: "현지식", dinner: "호텔식", hotel: "하카타 그린 호텔" });
    expect(days[1]).toMatchObject({ breakfast: "호텔식" });
    expect(days[2].stops[0].kind).toBe("flight");
    // 날 표시가 없으면 하루로
    expect(parseCourseText("다자이후\n텐진")).toHaveLength(1);
  });
  it("출발일로 DAY 날짜, 일정 날 수로 「N박 M일」", () => {
    expect(dayDateLabel("2027-01-09", 0)).toBe("1/9(토)");
    expect(dayDateLabel("2027-01-09", 2)).toBe("1/11(월)");
    expect(dayDateLabel("", 0)).toBe("");
    expect(syncPeriod("2박 3일", 4)).toBe("3박 4일");
    expect(syncPeriod("", 3, "2027-01-09")).toBe("2027.01.09~01.11 (2박 3일)");
    expect(syncPeriod("2027.01.09~01.11 (2박 3일)", 4, "2027-01-09")).toBe("2027.01.09~01.12 (3박 4일)");
    expect(syncPeriod("겨울 단체", 4)).toBe("겨울 단체");
    expect(syncPeriod("", 1)).toBe("당일");
  });
  it("외화 단가는 환율로 원화, 원가로 마진", () => {
    const q = {
      travelers: 2,
      rates: { JPY: 9.2 },
      lines: [{ ...blankLine("입장료", "인"), unitPrice: 1000, qty: 2, currency: "JPY", cost: 800 }],
      hotels: [{ ...blankHotel(2, 1), rate: 100_000, cost: 80_000 }],
    };
    expect(lineAmount(q.lines[0], q.rates)).toBe(18_400);
    expect(manualTotals(q)).toMatchObject({ total: 218_400, cost: 174_720, margin: 43_680, uncosted: 0 });
    expect(manualTotals({ ...q, lines: [...q.lines, { ...blankLine("차량", "대"), unitPrice: 50_000 }] }).uncosted).toBe(1);
    // 환율이 없으면 0원 (화면이 환율을 넣으라고 알린다)
    expect(lineAmount(q.lines[0], {})).toBe(0);
  });
  it("인원별 1인 요금 — 「인」 단위는 인원만큼, 차량은 나누고, 호텔은 2인 1실", () => {
    const q = {
      travelers: 10,
      tiers: "10, 20명",
      lines: [{ ...blankLine("항공권", "인"), unitPrice: 300_000, qty: 10 }, { ...blankLine("차량", "대·일"), unitPrice: 500_000, qty: 2 }],
      hotels: [{ ...blankHotel(2, 5), rate: 100_000 }],
    };
    expect(tierPrices(q)).toEqual([
      { pax: 10, perPerson: 300_000 + 100_000 + 100_000, total: 5_000_000 },
      { pax: 20, perPerson: 300_000 + 50_000 + 100_000, total: 9_000_000 },
    ]);
    expect(tierPrices({ ...q, priceMode: "total" })).toEqual([]);
  });
  it("템플릿 — 고객·날짜는 비우고, 템플릿으로 새 견적은 새 번호", () => {
    const q = { ...blankManualQuote({ customer: "김철수", contact: "010", startDate: "2027-01-09", destination: "후쿠오카" }), title: "후쿠오카 골프", shareId: "abcdefghijklmnop" };
    const t = templateFrom(q, "후쿠오카 골프 기본");
    expect(t).toMatchObject({ title: "후쿠오카 골프 기본", customer: "", contact: "", startDate: "", isTemplate: true });
    expect(t.shareId).toBeUndefined();
    const n = quoteFromTemplate(t, { customer: "이영희", travelers: 8 });
    expect(n).toMatchObject({ customer: "이영희", travelers: 8, title: "후쿠오카 골프 기본", destination: "후쿠오카" });
    expect(n.isTemplate).toBeUndefined();
    expect(n.id).not.toBe(t.id);
  });
});
