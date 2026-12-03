import { describe, expect, it } from "vitest";
import { finishCourse } from "@/lib/courseFinish";
import { flightTimesFor, withFlightDays } from "@/lib/flightPlan";
import { emailOf, statusOf } from "@/lib/inquiry";
import { splitIntoDays } from "@/lib/placeCart";
import { dayTimes } from "@/lib/planEdit";
import { coverage, dayWindows, normalizePublicSettings, parsePickLine, picksFor, placeLunch, priceNoteFor, publicPlanRequestSchema, toTripInput, withEvenings } from "@/lib/publicPlan";
import { airportAccess, nextDayMarks } from "@/lib/selfGuide";
import { defaultStay, isSightTitle, samePlace } from "@/lib/sightFilter";
import { forAutoCourse, starterSpotsFor } from "@/lib/starterSpots";
import type { DayPlan, ItineraryItem } from "@/types";

const it0 = (id: string, name: string, type: ItineraryItem["type"] = "sightseeing", stay = 60, extra: Partial<ItineraryItem> = {}): ItineraryItem => ({ id, name, type, description: "", stayMinutes: stay, travelMinutesToNext: 20, entryFee: 0, mealCost: 0, isEstimated: true, ...extra });
const day = (n: number, items: ItineraryItem[], extra: Partial<DayPlan> = {}): DayPlan => ({ day: n, theme: "", kind: "linear", items, amGuided: [], pmFreeOptions: [], overnightCity: "다낭", meetingTime: "09:00", ...extra });

describe("공개 자료 관광지 거르기 (1)", () => {
  it("역·행정구역·사고·경기장·교구·업무 건물은 빼고 관광지는 남긴다", () => {
    for (const bad of ["아카사카역 (후쿠오카현)", "주오구 (후쿠오카시)", "후쿠오카시", "후쿠오카현", "야하타촌 (후쿠오카현 지쿠시군)", "하카타 역앞 도로 함몰 사고", "Chi Lăng Stadium (1954)", "Diocese of Đà Nẵng", "게이트 타워 빌딩", "TV 오사카", "학교", "Marble Mountain Air Facility"]) expect(isSightTitle(bad), bad).toBe(false);
    for (const good of ["후쿠오카성", "오호리 공원", "구시다 신사", "송한교", "미케 해변", "국립국제미술관", "한 시장"]) expect(isSightTitle(good), good).toBe(true);
    expect(isSightTitle("나카노시마 페스티벌 타워")).toBe(false);
    expect(isSightTitle("후쿠오카 타워", "seaside observation tower")).toBe(true);
    expect(isSightTitle("Sumiyoshi", "railway station in Fukuoka")).toBe(false);
  });
  it("같은 곳 합치기 — 괄호 무시, 가까운 좌표 + 이름 포함", () => {
    expect(samePlace({ name: "오사카성 (일본)" }, { name: "오사카성" })).toBe(true);
    expect(samePlace({ name: "용다리", lat: 16.0611, lng: 108.2272 }, { name: "용다리 (드래곤 브리지)", lat: 16.0612, lng: 108.2273 })).toBe(true);
    expect(samePlace({ name: "한 시장", lat: 16.068, lng: 108.224 }, { name: "다낭 대성당", lat: 16.0667, lng: 108.2233 })).toBe(false);
  });
  it("주요 여행지 기본 명소표 — 하루 일정짜리는 자동 코스에서 뺀다", () => {
    const f = starterSpotsFor("후쿠오카");
    expect(f.length).toBeGreaterThanOrEqual(10);
    expect(f.map((x) => x.name)).toContain("다자이후 텐만구");
    const o = starterSpotsFor("오사카");
    expect(o.filter(forAutoCourse).map((x) => x.name)).not.toContain("유니버설 스튜디오 재팬");
    expect(starterSpotsFor("아무도 모르는 곳")).toEqual([]);
  });
});

describe("체류 시간 (2)", () => {
  it("장소 종류에 맞게", () => {
    expect(defaultStay("국립국제미술관")).toBe(90);
    expect(defaultStay("구시다 신사")).toBe(45);
    expect(defaultStay("송한교")).toBe(25);
    expect(defaultStay("후쿠오카성")).toBe(75);
    expect(defaultStay("미케 해변")).toBe(90);
    expect(defaultStay("무엇인지 모름")).toBe(60);
  });
});

describe("하루 흐름 (3)", () => {
  it("날마다 쓸 수 있는 시간 — 도착일은 공항에서 나온 뒤, 출국일은 체크아웃 뒤 공항 갈 때까지", () => {
    const w = dayWindows(3, { arrivalStart: "13:20", departureEnd: "15:00", departureDay: 3 });
    expect(w[0]).toEqual({ start: "13:20", minutes: 250, lunch: true });
    expect(w[1]).toEqual({ start: "09:00", minutes: 510, lunch: true });
    expect(w[2]).toEqual({ start: "09:30", minutes: 270, lunch: true });
    expect(dayWindows(2, { arrivalStart: "15:30" })[0].lunch).toBe(false);
  });
  it("날마다 시간에 맞춰 나누고, 날짜 수를 유지하며, 넘치는 곳은 뺀다", () => {
    const P = (i: number) => ({ id: `p${i}`, name: `p${i}`, stayMin: 60, lat: 33.5 + i * 0.01, lng: 130.4 + i * 0.01 });
    const g = splitIntoDays(Array.from({ length: 20 }, (_, i) => P(i)), 3, 450, [200, 450, 30]);
    expect(g).toHaveLength(3);
    expect(g[2]).toEqual([]);
    expect(g[0].length * 80).toBeLessThanOrEqual(200 * 1.1);
    expect(g.flat().length).toBeLessThan(20);
  });
  it("마지막 날 체크아웃은 맨 앞에 남는다 (못 맞춘 관광을 체크아웃 앞에 넣지 않음)", () => {
    const input = toTripInput(publicPlanRequestSchema.parse({ destination: "다낭", nights: 2, days: 3 }));
    const raw = [
      day(1, [it0("l1", "점심", "meal"), it0("a", "A"), it0("b", "B")]),
      day(2, [it0("e", "E"), it0("l2", "점심", "meal"), it0("g", "G")]),
      day(3, [it0("h", "H"), it0("i", "I"), it0("j", "J"), it0("l3", "점심", "meal"), it0("k", "K")]),
    ];
    const done = finishCourse(withFlightDays(raw, input, flightTimesFor(input)!), input).days;
    expect(done[2].items[0].name).toBe("호텔 체크아웃");
  });
  it("점심이 13:30보다 늦으면 앞으로 당긴다", () => {
    const d = day(2, [it0("a", "A", "sightseeing", 90), it0("b", "B", "sightseeing", 90), it0("c", "C", "sightseeing", 90), it0("l", "점심", "meal", 60, { mealSlot: "lunch" })], { meetingTime: "09:00" });
    const fixed = placeLunch(d);
    const t = dayTimes(fixed);
    const lunchAt = t.get("l")!;
    expect(lunchAt >= "11:30" && lunchAt <= "13:30").toBe(true);
  });
  it("저녁·숙소 줄 — 일찍 끝나면 자유시간 + 18:00 저녁, 저녁 명소는 저녁 뒤, 출국일은 그대로", () => {
    const days = [
      day(1, [it0("a", "A"), it0("n", "용다리", "experience", 30, { id: "night-0-x" }), it0("h", "호텔 체크인", "hotel", 0)], { meetingTime: "13:00" }),
      day(2, [it0("b", "B"), it0("c", "C")], { meetingTime: "09:00" }),
      day(3, [it0("co", "호텔 체크아웃", "hotel", 0), it0("d", "D"), it0("tr", "다낭 공항 이동", "transfer", 0), it0("f", "다낭 출발", "flight", 0)], { overnightCity: "" }),
    ];
    const out = withEvenings(days, true);
    expect(out[0].items.map((i) => i.name)).toEqual(["A", "자유시간 (쇼핑·카페·숙소 휴식)", "저녁 (자유식 · 근처 맛집)", "용다리", "호텔 체크인"]);
    expect(out[0].items.find((i) => i.mealSlot === "dinner")?.fixedTime).toBe("18:00");
    expect(out[1].items.at(-1)?.name).toBe("숙소 휴식");
    expect(out[2]).toBe(days[2]);
    expect(withEvenings(days, false)[1].items.some((i) => i.name === "저녁 식사 (현지식)")).toBe(true);
  });
  it("자정 넘긴 도착은 +1 / 항공 설명에 (다음날)", () => {
    const d = day(3, [it0("tr", "공항 이동", "transfer", 0), it0("f1", "다낭 출발", "flight", 380, { fixedTime: "19:00" }), it0("f2", "인천 도착", "flight", 0)], { meetingTime: "15:00" });
    const t = dayTimes(d);
    expect([...nextDayMarks(d.items, t)]).toEqual(["f2"]);
    const input = toTripInput(publicPlanRequestSchema.parse({ destination: "다낭", nights: 2, days: 3 }));
    const w = withFlightDays([day(1, [it0("a", "A")]), day(2, [it0("b", "B")]), day(3, [it0("c", "C")])], input, flightTimesFor(input)!);
    expect(w[2].items.find((i) => i.id === "fl-ret-dep")?.description).toMatch(/01:20 도착 \(다음날\)/);
  });
});

describe("공항 → 시내 (4)", () => {
  it("셀프는 여행지별 교통, 픽업·가이드는 전용차량", () => {
    expect(airportAccess("후쿠오카", false)).toMatch(/하카타역 약 5분/);
    expect(airportAccess("다낭", false)).toMatch(/그랩/);
    expect(airportAccess("어딘가", false)).toMatch(/공항철도·버스·택시/);
    expect(airportAccess("후쿠오카", true)).toMatch(/전용차량 픽업/);
  });
});

describe("설정·포함표·요청 상태 (6·8·9·10·11)", () => {
  it("기본 경비 문구 — 표에 없으면", () => {
    const s = { showPrice: true, priceTable: [{ match: "후쿠오카", text: "1인 69만~" }], defaultPrice: "1인 59만~ · 상담 후 확정" };
    expect(priceNoteFor(s, "후쿠오카")).toBe("1인 69만~");
    expect(priceNoteFor(s, "다낭")).toBe("1인 59만~ · 상담 후 확정");
    expect(priceNoteFor({ ...s, showPrice: false }, "다낭")).toBe("");
  });
  it("담당자 추천 장소 — 줄 읽기·여행지 맞추기·정리", () => {
    expect(parsePickLine("후쿠오카 | 다자이후 텐만구 | 학문의 신 | https://ex.com/a.jpg")).toEqual({ match: "후쿠오카", name: "다자이후 텐만구", why: "학문의 신", photo: "https://ex.com/a.jpg" });
    expect(parsePickLine("후쿠오카 | 캐널시티 | | http://insecure")).toEqual({ match: "후쿠오카", name: "캐널시티", why: "", photo: "" });
    expect(parsePickLine("후쿠오카")).toBeNull();
    const s = normalizePublicSettings({ picks: [{ match: "후쿠오카", name: "A", why: "", photo: "javascript:x" }, { match: "다낭", name: "B" }] });
    expect(picksFor(s, "후쿠오카 2박")).toEqual([{ match: "후쿠오카", name: "A", why: "", photo: "" }]);
    expect(s.confirmEmail).toBe(true);
  });
  it("포함·불포함 — 고른 것이 포함, 셀프는 현지 교통비·입장료 직접", () => {
    const free = coverage("free_tour", ["flight", "hotel", "esim"]);
    expect(free.inc).toEqual(["항공권", "호텔", "eSIM·유심"]);
    expect(free.exc).toContain("현지 교통비·입장료 (직접 결제)");
    expect(coverage("package", ["flight", "hotel", "guide", "meals"]).inc).toContain("일정표의 관광 입장료");
  });
  it("요청 상태·이메일 연락처", () => {
    expect(statusOf({ done: false })).toBe("new");
    expect(statusOf({ done: true })).toBe("closed");
    expect(statusOf({ done: false, status: "quoted" })).toBe("quoted");
    expect(emailOf(" kim@example.com ")).toBe("kim@example.com");
    expect(emailOf("010-1234-5678")).toBe("");
  });
});
