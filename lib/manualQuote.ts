/**
 * 수기 견적서 — 일정·AI 없이 항목과 금액을 직접 적어 만드는 견적서.
 * 전화·카톡으로 받은 문의에 바로 금액을 내거나, 업체 견적을 우리 이름으로 다시 쓸 때 쓴다.
 * 회사 서버(팀 공용)에 저장하고, 서버를 못 쓰면 이 브라우저에 저장한다.
 */

export interface ManualQuoteLine {
  id: string;
  /** 항목 (예: 항공권, 호텔) */
  item: string;
  /** 내용 (예: 인천-후쿠오카 왕복 / 2인 1실 2박) */
  detail: string;
  /** 단가 (원). 할인은 음수 */
  unitPrice: number;
  /** 수량 */
  qty: number;
  /** 단위 (인·실·박·대·회·식) — 「인」이면 인원별 요금표에서 인원 수만큼 곱한다 */
  unit: string;
  /** 원가 단가 (내부용, 같은 통화). 0이면 원가 미입력 */
  cost?: number;
  /** 단가 통화 (기본 KRW) — 외화면 환율로 원화로 바꿔 더한다 */
  currency?: string;
}

/** 코스 한 줄 (그날 세부 일정) */
export type ManualStopKind = "sight" | "meal" | "move" | "hotel" | "free" | "flight" | "other";
export interface ManualStop {
  id: string;
  /** 시간 (예: 09:00, 오전) */
  time: string;
  /** 장소·코스 */
  place: string;
  /** 설명 */
  desc: string;
  /** 교통편 (전용차량·도보·KE787 등) */
  transport: string;
  kind: ManualStopKind;
}

/** 하루 일정 (수기) */
export interface ManualDay {
  id: string;
  /** 지역·제목 (예: 후쿠오카 → 유후인) */
  title: string;
  /** 세부 코스 (시간·장소·설명·교통편) */
  stops: ManualStop[];
  breakfast: string;
  lunch: string;
  dinner: string;
  /** 숙박 (호텔 이름) */
  hotel: string;
}

/** 호텔 (요금 = 1실 1박 요금 × 객실 수 × 박수) */
export interface ManualHotel {
  id: string;
  name: string;
  /** 지역·등급·객실 (예: 하카타 4성 · 트윈) */
  detail: string;
  nights: number;
  rooms: number;
  /** 1실 1박 요금 (통화 기본 KRW) */
  rate: number;
  /** 1실 1박 원가 (내부용) */
  cost?: number;
  currency?: string;
}

/** 금액 내는 방법 — 항목별로 더하기 / 항목 없이 전체 금액만 */
export type ManualPriceMode = "items" | "total";

export interface ManualQuote {
  id: string;
  /** 견적 제목 (상품명) */
  title: string;
  /** 받는 분 (고객·단체 이름) */
  customer: string;
  destination: string;
  /** 여행 기간 — 자유롭게 (예: 2027.01.10~01.12, 2박 3일) */
  period: string;
  travelers: number;
  /** 견적 유효기간 */
  validUntil: string;
  /** 담당자·연락처 */
  staff: string;
  lines: ManualQuoteLine[];
  hotels: ManualHotel[];
  days: ManualDay[];
  /** items: 호텔 + 비용 항목을 더한다 / total: 전체 금액만 적는다 */
  priceMode: ManualPriceMode;
  /** 전체 금액만 적을 때 — 적은 금액이 총액인지 1인 요금인지 */
  fixedBasis: "total" | "perPerson";
  fixedAmount: number;
  includes: string;
  excludes: string;
  notes: string;
  /** 1인 요금을 견적서에 크게 보일지 */
  showPerPerson: boolean;
  /** 출발일 (YYYY-MM-DD) — 있으면 DAY 옆에 날짜 */
  startDate: string;
  /** 받는 분 연락처 (전화·이메일) — 예약 등록에 쓴다 */
  contact: string;
  /** 외화 환율 (1단위가 몇 원) */
  rates: Record<string, number>;
  /** 인원별 요금표 인원 (예: "10, 15, 20") */
  tiers: string;
  /** 아동 1인 요금 · 싱글 차지(1인 1실 추가) — 안내용, 합계에 넣지 않는다 */
  childPrice: number;
  singleSupplement: number;
  /** 원가·마진 칸 보기 (내부) */
  showCost: boolean;
  /** 템플릿 (자주 쓰는 견적) */
  isTemplate?: boolean;
  /** 고객 웹 링크 (/t/아이디) */
  shareId?: string;
  /** 예약 관리에 등록한 예약 번호 */
  bookingId?: string;
  /** 저장한 사람 (서버 저장) */
  savedBy?: string;
  savedAt?: string;
  /** 버전 기록 (1차·2차… — 저장할 때 내용이 바뀌었으면 한 장씩, 최근 몇 개만) */
  versions?: ManualQuoteVersion[];
}

/** 수기 견적서 버전 한 장 */
export interface ManualQuoteVersion {
  n: number;
  at: string;
  by: string;
  total: number;
  perPerson: number;
  /** 그때의 견적 내용 (버전·저장 정보는 뺀다) */
  snap: ManualQuote;
}

/** 견적서마다 남기는 버전 수 (팀 공용 저장 크기를 지키려고 적게) */
export const MAX_VERSIONS = 5;

/** 견적 내용만 (버전·저장·링크·예약 정보는 뺀다) */
export function contentOf(q: ManualQuote): ManualQuote {
  const rest = { ...q } as Partial<ManualQuote>;
  for (const k of ["versions", "savedBy", "savedAt", "shareId", "bookingId", "isTemplate"] as const) delete rest[k];
  return rest as ManualQuote;
}

function normalizeVersions(v: unknown, id: string): ManualQuoteVersion[] {
  if (!Array.isArray(v)) return [];
  const out: ManualQuoteVersion[] = [];
  for (const x of v.slice(-MAX_VERSIONS)) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const snap = o.snap && typeof o.snap === "object" ? normalizeManualQuote({ ...(o.snap as object), versions: undefined, id }) : null;
    if (!snap || !(Number(o.n) > 0)) continue;
    out.push({ n: Math.round(Number(o.n)), at: typeof o.at === "string" ? o.at.slice(0, 40) : "", by: typeof o.by === "string" ? o.by.slice(0, 40) : "", total: Number(o.total) || 0, perPerson: Number(o.perPerson) || 0, snap: contentOf(snap) });
  }
  return out;
}

export const MANUAL_QUOTE_KEY = "semitour-planner:manualQuotes:v1";

/** 자주 쓰는 항목 — 누르면 한 줄을 넣는다 */
export const QUICK_LINES: { item: string; unit: string; hint: string }[] = [
  { item: "항공권", unit: "인", hint: "왕복 · 유류할증료 포함" },
  { item: "차량", unit: "대·일", hint: "기사 포함" },
  { item: "가이드", unit: "일", hint: "" },
  { item: "식사", unit: "식", hint: "" },
  { item: "입장료", unit: "인", hint: "" },
  { item: "여행자보험", unit: "인", hint: "" },
  { item: "싱글 차지", unit: "실", hint: "1인 1실 추가 요금" },
  { item: "아동 요금", unit: "인", hint: "성인과 다른 아동 요금 (차액은 음수로)" },
  { item: "할인", unit: "식", hint: "단가에 음수(-)로" },
];

/** 코스 한 줄 빨리 넣기 */
export const QUICK_STOPS: { kind: ManualStopKind; label: string; place: string; transport: string }[] = [
  { kind: "sight", label: "관광지", place: "", transport: "전용차량" },
  { kind: "meal", label: "식사", place: "중식", transport: "" },
  { kind: "move", label: "이동", place: "이동", transport: "전용차량" },
  { kind: "hotel", label: "호텔", place: "호텔 체크인 및 휴식", transport: "" },
  { kind: "free", label: "자유시간", place: "자유시간", transport: "" },
  { kind: "flight", label: "항공", place: "공항 출발", transport: "" },
];

export const STOP_KIND_LABEL: Record<ManualStopKind, string> = { sight: "관광", meal: "식사", move: "이동", hotel: "호텔", free: "자유", flight: "항공", other: "기타" };

/** 쓸 수 있는 통화 */
export const MANUAL_CURRENCIES = ["KRW", "JPY", "USD", "EUR", "CNY", "THB", "VND", "TWD", "PHP", "SGD", "HKD"] as const;

export const newLineId = () => `ml-${Math.random().toString(36).slice(2, 9)}`;

export const blankLine = (item = "", unit = "인", detail = ""): ManualQuoteLine => ({ id: newLineId(), item, detail, unitPrice: 0, qty: 1, unit });

export const blankStop = (kind: ManualStopKind = "sight", place = "", transport = ""): ManualStop => ({ id: newLineId(), time: "", place, desc: "", transport, kind });
export const blankDay = (title = ""): ManualDay => ({ id: newLineId(), title, stops: [], breakfast: "", lunch: "", dinner: "", hotel: "" });
export const blankHotel = (nights = 1, rooms = 1): ManualHotel => ({ id: newLineId(), name: "", detail: "", nights: Math.max(1, nights), rooms: Math.max(1, rooms), rate: 0 });

/** 인원에 맞는 객실 수 (2인 1실) */
export const roomsFor = (travelers: number) => Math.max(1, Math.ceil(Math.max(1, travelers) / 2));

export type ManualSeed = Partial<Pick<ManualQuote, "customer" | "destination" | "period" | "travelers" | "staff" | "contact" | "startDate" | "notes">> & { dayCount?: number; nights?: number; days?: ManualDay[]; /** 상품 템플릿 화면에서 고른 수기 견적 템플릿 */ templateId?: string; /** 새로 시작하지 않고 「불러오기」 목록을 펼쳐 연다 */ openList?: boolean };

export function blankManualQuote(seed: ManualSeed = {}): ManualQuote {
  const travelers = Math.max(1, seed.travelers ?? 2);
  const dayCount = Math.max(0, Math.min(30, seed.dayCount ?? 0));
  const nights = Math.max(0, seed.nights ?? Math.max(0, dayCount - 1));
  return {
    id: `mq-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    title: "",
    customer: seed.customer ?? "",
    destination: seed.destination ?? "",
    period: seed.period ?? "",
    travelers,
    validUntil: "",
    staff: seed.staff ?? "",
    lines: [blankLine("항공권", "인")],
    hotels: nights > 0 ? [blankHotel(nights, roomsFor(travelers))] : [],
    days: seed.days?.length ? seed.days : Array.from({ length: dayCount }, () => blankDay()),
    priceMode: "items",
    fixedBasis: "total",
    fixedAmount: 0,
    includes: "",
    excludes: "",
    notes: seed.notes ?? "",
    showPerPerson: true,
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(seed.startDate ?? "") ? seed.startDate! : "",
    contact: seed.contact ?? "",
    rates: {},
    tiers: "",
    childPrice: 0,
    singleSupplement: 0,
    showCost: false,
  };
}

/** 통화 1단위가 몇 원인지 (원화 1, 환율을 안 넣은 외화는 0) */
export const rateOf = (currency: string | undefined, rates: Record<string, number> = {}) => (!currency || currency === "KRW" ? 1 : Math.max(0, Number(rates[currency]) || 0));

/** 쓰는 외화 (환율 칸을 보일 통화) */
export const foreignCurrencies = (q: Pick<ManualQuote, "lines" | "hotels">) => [...new Set([...q.lines, ...q.hotels].map((x) => x.currency ?? "KRW").filter((c) => c !== "KRW"))];

/** 환율이 빠진 외화 */
export const missingRates = (q: Pick<ManualQuote, "lines" | "hotels" | "rates">) => foreignCurrencies(q).filter((c) => rateOf(c, q.rates) === 0);

type Rates = Record<string, number> | undefined;

/** 한 줄 금액 (원화, 원 단위 반올림) — 외화는 환율로 바꾼다 */
export const lineAmount = (l: Pick<ManualQuoteLine, "unitPrice" | "qty"> & { currency?: string }, rates?: Rates) => Math.round((Number(l.unitPrice) || 0) * (Number(l.qty) || 0) * rateOf(l.currency, rates));
/** 한 줄 원가 (원화) */
export const lineCost = (l: Pick<ManualQuoteLine, "qty"> & { cost?: number; currency?: string }, rates?: Rates) => Math.round((Number(l.cost) || 0) * (Number(l.qty) || 0) * rateOf(l.currency, rates));

/** 호텔 한 줄 금액 = 1실 1박 요금 × 객실 수 × 박수 (원화) */
export const hotelAmount = (h: Pick<ManualHotel, "rate" | "rooms" | "nights"> & { currency?: string }, rates?: Rates) => Math.round((Number(h.rate) || 0) * (Number(h.rooms) || 0) * (Number(h.nights) || 0) * rateOf(h.currency, rates));
export const hotelCost = (h: Pick<ManualHotel, "rooms" | "nights"> & { cost?: number; currency?: string }, rates?: Rates) => Math.round((Number(h.cost) || 0) * (Number(h.rooms) || 0) * (Number(h.nights) || 0) * rateOf(h.currency, rates));

type TotalsInput = Pick<ManualQuote, "lines" | "travelers"> & Partial<Pick<ManualQuote, "hotels" | "priceMode" | "fixedBasis" | "fixedAmount" | "rates">>;

const perHead = (total: number, n: number) => (total > 0 ? Math.ceil(total / n / 100) * 100 : 0);

/** 합계와 1인 요금 — 항목별이면 호텔 + 비용 항목, 전체 금액만이면 적은 금액 (1인 요금은 100원 단위 올림). cost·margin은 원가를 적은 경우 */
export function manualTotals(q: TotalsInput): { total: number; perPerson: number; hotels: number; items: number; cost: number; margin: number; uncosted: number } {
  const n = Math.max(1, Math.round(q.travelers) || 1);
  const hotels = (q.hotels ?? []).reduce((s, h) => s + hotelAmount(h, q.rates), 0);
  const items = q.lines.reduce((s, l) => s + lineAmount(l, q.rates), 0);
  const cost = (q.hotels ?? []).reduce((s, h) => s + hotelCost(h, q.rates), 0) + q.lines.reduce((s, l) => s + lineCost(l, q.rates), 0);
  let total = hotels + items;
  let perPerson = perHead(total, n);
  if (q.priceMode === "total") {
    const amount = Math.max(0, Math.round(q.fixedAmount ?? 0));
    total = q.fixedBasis === "perPerson" ? amount * n : amount;
    perPerson = q.fixedBasis === "perPerson" ? amount : perHead(amount, n);
  }
  // 원가를 적기 시작했는데 원가가 빈 줄 (마진이 실제보다 크게 나온다)
  const uncosted = cost > 0 ? [...(q.hotels ?? []).filter((h) => hotelAmount(h, q.rates) !== 0 && !h.cost), ...q.lines.filter((l) => lineAmount(l, q.rates) > 0 && !l.cost)].length : 0;
  return { total, perPerson, hotels, items, cost, margin: cost > 0 ? total - cost : 0, uncosted };
}

/** 인원 목록 글("10, 15, 20명")을 숫자로 */
export const tierList = (text: string) => [...new Set((text.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 500))].sort((a, b) => a - b).slice(0, 8);

/**
 * 인원별 1인 요금 — 단위가 「인」인 줄은 인원만큼, 나머지(차량·가이드 등)는 그대로 나누고, 호텔은 2인 1실로 객실을 다시 센다.
 * 전체 금액만 적은 견적은 계산하지 않는다.
 */
export function tierPrices(q: TotalsInput & Pick<ManualQuote, "tiers">): { pax: number; perPerson: number; total: number }[] {
  if (q.priceMode === "total") return [];
  return tierList(q.tiers).map((pax) => {
    const people = q.lines.reduce((s, l) => s + (/^인/.test(l.unit.trim()) ? (Number(l.unitPrice) || 0) * rateOf(l.currency, q.rates) * pax : lineAmount(l, q.rates)), 0);
    const hotels = (q.hotels ?? []).reduce((s, h) => s + hotelAmount({ ...h, rooms: roomsFor(pax) }, q.rates), 0);
    const total = Math.round(people + hotels);
    return { pax, perPerson: perHead(total, pax), total };
  });
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
/** DAY n의 날짜 (출발일이 있으면 "1/10(토)") */
export function dayDateLabel(startDate: string, index: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + index));
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEK[d.getUTCDay()]})`;
}

/** 여행 기간 글을 일정 날 수에 맞춘다 — "N박 M일"이 들어 있거나 비어 있을 때만, 출발일이 있으면 날짜 범위도 */
export function syncPeriod(period: string, dayCount: number, startDate = ""): string {
  if (dayCount < 1) return period;
  const span = dayCount === 1 ? "당일" : `${dayCount - 1}박 ${dayCount}일`;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  const range = m
    ? (() => {
        const end = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + dayCount - 1));
        return `${m[1]}.${m[2]}.${m[3]}~${String(end.getUTCMonth() + 1).padStart(2, "0")}.${String(end.getUTCDate()).padStart(2, "0")}`;
      })()
    : "";
  if (!period.trim()) return range ? `${range} (${span})` : span;
  if (!/\d+\s*박\s*\d+\s*일|당일/.test(period)) return period;
  const replaced = period.replace(/\d+\s*박\s*\d+\s*일|당일/, span);
  if (!range) return replaced;
  const DATES = /\d{4}[.-]\d{2}[.-]\d{2}\s*~\s*(?:\d{4}[.-])?\d{2}[.-]\d{2}/;
  if (DATES.test(replaced)) return replaced.replace(DATES, range);
  // 「2박 3일」만 적혀 있었으면 날짜 범위를 앞에 붙인다
  return replaced.trim() === span ? `${range} (${span})` : replaced;
}

/** 금액 입력칸의 글("1,200,000", "120만", "-5만")을 숫자로 */
export function parseAmount(text: string): number {
  const t = text.replace(/[,\s원₩]/g, "");
  const m = /^(-?\d+(?:\.\d+)?)(만|천)?$/.exec(t);
  if (!m) return Number.isFinite(Number(t)) ? Number(t) : 0;
  const n = Number(m[1]);
  // 외화 단가·환율은 소수점(9.5)을 그대로 둔다
  return m[2] === "만" ? Math.round(n * 10_000) : m[2] === "천" ? Math.round(n * 1_000) : Math.round(n * 10_000) / 10_000;
}

export const won = (n: number) => `${n < 0 ? "-" : ""}${Math.abs(Math.round(n)).toLocaleString("ko-KR")}원`;

const SYMBOL: Record<string, string> = { JPY: "¥", USD: "$", EUR: "€", CNY: "CN¥", THB: "฿", VND: "₫", TWD: "NT$", PHP: "₱", SGD: "S$", HKD: "HK$" };
/** 단가 표시 — 원화는 "1,000원", 외화는 "¥12,000" */
export const money = (n: number, currency?: string) => (!currency || currency === "KRW" ? won(n) : `${n < 0 ? "-" : ""}${SYMBOL[currency] ?? `${currency} `}${Math.abs(n).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}`);

/** 아동·싱글 차지 안내 한 줄 */
export const extraPriceText = (q: Pick<ManualQuote, "childPrice" | "singleSupplement">) =>
  [q.childPrice > 0 ? `아동 1인 ${won(q.childPrice)}` : "", q.singleSupplement > 0 ? `싱글 차지(1인 1실) ${won(q.singleSupplement)} 추가` : ""].filter(Boolean).join(" · ");

/** 줄마다 나눈 글 (빈 줄 제외) */
export const textLines = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

function normalizeLine(v: unknown): ManualQuoteLine | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return {
    id: typeof o.id === "string" && o.id ? o.id : newLineId(),
    item: String(o.item ?? ""),
    detail: String(o.detail ?? ""),
    unitPrice: Number(o.unitPrice) || 0,
    qty: Number.isFinite(Number(o.qty)) ? Number(o.qty) : 1,
    unit: String(o.unit ?? ""),
    ...(Number(o.cost) ? { cost: Number(o.cost) } : {}),
    ...(typeof o.currency === "string" && o.currency !== "KRW" ? { currency: o.currency.slice(0, 3) } : {}),
  };
}

const KINDS: ManualStopKind[] = ["sight", "meal", "move", "hotel", "free", "flight", "other"];
function normalizeStop(v: unknown): ManualStop | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const t = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  return { id: t("id") || newLineId(), time: t("time"), place: t("place"), desc: t("desc"), transport: t("transport"), kind: KINDS.includes(o.kind as ManualStopKind) ? (o.kind as ManualStopKind) : "sight" };
}

function normalizeDay(v: unknown): ManualDay | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const t = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  // 예전 저장본은 일정이 글(한 줄에 하나)이었다 → 코스 줄로
  const stops = Array.isArray(o.stops) ? o.stops.map(normalizeStop).filter((x): x is ManualStop => x !== null) : textLines(t("plan")).map(parseStopLine);
  return { id: typeof o.id === "string" && o.id ? o.id : newLineId(), title: t("title"), stops, breakfast: t("breakfast"), lunch: t("lunch"), dinner: t("dinner"), hotel: t("hotel") };
}

function normalizeHotel(v: unknown): ManualHotel | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const n = (k: string, d: number) => (Number.isFinite(Number(o[k])) && o[k] !== "" && o[k] != null ? Number(o[k]) : d);
  return {
    id: typeof o.id === "string" && o.id ? o.id : newLineId(),
    name: String(o.name ?? ""),
    detail: String(o.detail ?? ""),
    nights: n("nights", 1),
    rooms: n("rooms", 1),
    rate: n("rate", 0),
    ...(Number(o.cost) ? { cost: Number(o.cost) } : {}),
    ...(typeof o.currency === "string" && o.currency !== "KRW" ? { currency: o.currency.slice(0, 3) } : {}),
  };
}

export function normalizeManualQuote(v: unknown): ManualQuote | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id) return null;
  const base = blankManualQuote();
  const str = (k: keyof ManualQuote) => (typeof o[k] === "string" ? (o[k] as string) : (base[k] as string));
  return {
    id: o.id,
    title: str("title"),
    customer: str("customer"),
    destination: str("destination"),
    period: str("period"),
    travelers: Math.max(1, Math.round(Number(o.travelers)) || 1),
    validUntil: str("validUntil"),
    staff: str("staff"),
    lines: Array.isArray(o.lines) ? o.lines.map(normalizeLine).filter((l): l is ManualQuoteLine => l !== null) : [],
    hotels: Array.isArray(o.hotels) ? o.hotels.map(normalizeHotel).filter((h): h is ManualHotel => h !== null) : [],
    // 예전 저장본의 「일정 요약」(한 줄에 하루)은 날짜별 일정으로 옮긴다
    days: Array.isArray(o.days)
      ? o.days.map(normalizeDay).filter((d): d is ManualDay => d !== null)
      : typeof o.schedule === "string"
        ? textLines(o.schedule).map((line) => ({ ...blankDay(), stops: [parseStopLine(line.replace(/^DAY\s*\d+\s*[:.)-]?\s*/i, ""))] }))
        : [],
    priceMode: o.priceMode === "total" ? "total" : "items",
    fixedBasis: o.fixedBasis === "perPerson" ? "perPerson" : "total",
    fixedAmount: Math.max(0, Number(o.fixedAmount) || 0),
    includes: str("includes"),
    excludes: str("excludes"),
    notes: str("notes"),
    showPerPerson: o.showPerPerson !== false,
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(o.startDate ?? "")) ? String(o.startDate) : "",
    contact: str("contact"),
    rates: o.rates && typeof o.rates === "object" ? Object.fromEntries(Object.entries(o.rates as Record<string, unknown>).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)])) : {},
    tiers: str("tiers"),
    childPrice: Math.max(0, Number(o.childPrice) || 0),
    singleSupplement: Math.max(0, Number(o.singleSupplement) || 0),
    showCost: o.showCost === true,
    ...(o.isTemplate === true ? { isTemplate: true } : {}),
    ...(typeof o.shareId === "string" && /^[A-Za-z0-9_-]{16,40}$/.test(o.shareId) ? { shareId: o.shareId } : {}),
    ...(typeof o.bookingId === "string" && /^b-[a-z0-9-]{4,36}$/.test(o.bookingId) ? { bookingId: o.bookingId } : {}),
    ...(typeof o.savedBy === "string" && o.savedBy ? { savedBy: o.savedBy.slice(0, 40) } : {}),
    ...(typeof o.savedAt === "string" ? { savedAt: o.savedAt } : {}),
    ...(Array.isArray(o.versions) && o.versions.length ? { versions: normalizeVersions(o.versions, o.id) } : {}),
  };
}

export function loadManualQuotes(): ManualQuote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MANUAL_QUOTE_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.map(normalizeManualQuote).filter((q): q is ManualQuote => q !== null) : [];
  } catch {
    return [];
  }
}

function store(list: ManualQuote[]): ManualQuote[] {
  try {
    localStorage.setItem(MANUAL_QUOTE_KEY, JSON.stringify(list));
  } catch {
    /* 저장소를 못 쓰면 이번 화면에서만 */
  }
  return list;
}

/** 저장 (같은 id는 바꿔 쓰고 맨 앞으로). 최근 100장까지 */
export function saveManualQuote(q: ManualQuote): ManualQuote[] {
  const saved = { ...q, savedAt: new Date().toISOString() };
  return store([saved, ...loadManualQuotes().filter((x) => x.id !== q.id)].slice(0, 100));
}

export function deleteManualQuote(id: string): ManualQuote[] {
  return store(loadManualQuotes().filter((x) => x.id !== id));
}

/** 복사본 (새 id, 제목 뒤에 "사본") */
export function copyManualQuote(q: ManualQuote): ManualQuote {
  const fresh = blankManualQuote();
  return {
    ...q,
    id: fresh.id,
    title: q.title ? `${q.title} (사본)` : "",
    lines: q.lines.map((l) => ({ ...l, id: newLineId() })),
    hotels: q.hotels.map((h) => ({ ...h, id: newLineId() })),
    days: q.days.map((d) => ({ ...d, id: newLineId(), stops: d.stops.map((x) => ({ ...x, id: newLineId() })) })),
    savedAt: undefined,
    savedBy: undefined,
    shareId: undefined,
    bookingId: undefined,
    versions: undefined,
    isTemplate: undefined,
  };
}

/** 템플릿으로 저장할 사본 — 고객·연락처·날짜는 비운다 */
export function templateFrom(q: ManualQuote, name: string): ManualQuote {
  return { ...copyManualQuote(q), title: name.trim() || q.title || "템플릿", customer: "", contact: "", startDate: "", validUntil: "", isTemplate: true };
}

/** 템플릿으로 새 견적 — 템플릿 내용 + 지금 입력의 고객·인원 */
export function quoteFromTemplate(t: ManualQuote, seed: ManualSeed = {}): ManualQuote {
  const q = copyManualQuote(t);
  return { ...q, title: t.title, isTemplate: undefined, customer: seed.customer ?? "", contact: seed.contact ?? "", travelers: Math.max(1, seed.travelers ?? t.travelers), destination: t.destination || seed.destination || "" };
}

/** 고객에게 보낼 글 (카톡·문자 복사용) */
/** 식사 한 줄 (예: 조 호텔식 · 중 현지식 · 석 자유식) */
export const mealsText = (d: Pick<ManualDay, "breakfast" | "lunch" | "dinner">) =>
  [d.breakfast && `조 ${d.breakfast}`, d.lunch && `중 ${d.lunch}`, d.dinner && `석 ${d.dinner}`].filter(Boolean).join(" · ");

/** 일정에 적힌 내용이 있는 날만 */
export const filledStops = (d: Pick<ManualDay, "stops">) => d.stops.filter((x) => x.place.trim() || x.desc.trim() || x.time.trim());
export const filledDays = (q: Pick<ManualQuote, "days">) => q.days.filter((d) => d.title.trim() || filledStops(d).length > 0 || d.hotel.trim() || mealsText(d));

/** 코스 한 줄을 글로 (09:00 다자이후 텐만구 — 학문의 신 [전용차량]) */
export const stopText = (x: ManualStop) => [x.time, x.place, x.desc && `— ${x.desc}`, x.transport && `[${x.transport}]`].filter(Boolean).join(" ");

const TRANSPORT_RE = /(전용\s?차량|전용\s?버스|대형\s?버스|도보|지하철|시내버스|버스|신칸센|기차|열차|택시|페리|선박|유람선|케이블카|로프웨이|[A-Z0-9]{2}\s?\d{2,4}편?)/;
function guessKind(t: string): ManualStopKind {
  if (/공항|항공|출국|입국|탑승|[A-Z0-9]{2}\s?\d{3,4}/.test(t)) return "flight";
  if (/체크인|체크아웃|호텔\s*(?:투숙|휴식|도착)|투숙|숙소/.test(t)) return "hotel";
  if (/조식|중식|석식|점심|저녁|식사|특식/.test(t)) return "meal";
  if (/자유\s*(?:시간|일정|관광)?/.test(t)) return "free";
  if (/^이동|로 이동|이동\s*\(|이동$|출발|픽업|샌딩|미팅|탑승/.test(t)) return "move";
  return "sight";
}

/** 글 한 줄 → 코스 한 줄 ("09:00 다자이후 텐만구 - 학문의 신 (전용차량)") */
export function parseStopLine(line: string): ManualStop {
  let t = line.replace(/^[\s\-*•·▶▷►○●◆◇■□✔✓]+/, "").trim();
  let time = "";
  const tm = /^((?:오전|오후|새벽|저녁)?\s*\d{1,2}[:시]\d{0,2}분?|오전|오후|저녁|새벽)\s*[~-]?\s*(?:\d{1,2}:\d{2})?\s*/.exec(t);
  if (tm && tm[0].trim()) {
    time = tm[1].trim().replace(/(\d{1,2})시(\d{2})?분?/, (_, h: string, mm?: string) => `${h.padStart(2, "0")}:${mm ?? "00"}`);
    if (/^\d:\d{2}$/.test(time)) time = `0${time}`;
    t = t.slice(tm[0].length).trim();
  }
  let transport = "";
  const tr = /\(([^)]*?)\)\s*$/.exec(t);
  if (tr && TRANSPORT_RE.test(tr[1])) {
    transport = tr[1].trim();
    t = t.slice(0, tr.index).trim();
  } else {
    const any = TRANSPORT_RE.exec(t);
    if (any && /(?:^|\s)(?:전용|도보|버스|지하철|기차|열차|신칸센|택시|페리)/.test(any[0]) && t.length > any[0].length + 2 && /(로|으로)?\s*이동|탑승/.test(t)) transport = any[1].replace(/\s+/g, "");
  }
  const sep = /\s+[-–—:]\s+|\s*[:：]\s+/.exec(t);
  const place = sep ? t.slice(0, sep.index).trim() : t;
  const desc = sep ? t.slice(sep.index + sep[0].length).trim() : "";
  return { id: newLineId(), time, place, desc, transport, kind: guessKind(`${place} ${desc}`) };
}

const DAY_HEAD = /^\s*[\[(【<]?\s*(?:DAY|Day|day|D)\s*[-.]?\s*(\d{1,2})\s*[\])】>]?\s*[:.)\-–]?\s*|^\s*[\[(【]?\s*제?\s*(\d{1,2})\s*일\s*(?:차|째)?\s*[\])】]?\s*[:.)\-–]?\s*(?=\S|$)/;
const MEAL_LINE = /^\s*(?:식사|조식|중식|석식|조\s*[:：]|중\s*[:：]|석\s*[:：])/;
const HOTEL_LINE = /^\s*(?:호텔|숙박|숙소|HOTEL|Hotel)\s*[:：]\s*(.+)$/;

/** 업체 일정표 글 → 날짜별 코스 (DAY 1 / 제1일 / 1일차 로 나눈다. 시간·교통편·식사·숙박도 읽는다) */
export function parseCourseText(text: string): ManualDay[] {
  const days: ManualDay[] = [];
  let cur: ManualDay | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\t+/g, " ").trim();
    if (!line) continue;
    const head = DAY_HEAD.exec(line);
    if (head && (head[1] || head[2])) {
      cur = blankDay(line.slice(head[0].length).replace(/^[:.\-–\s]+/, "").trim());
      days.push(cur);
      continue;
    }
    if (!cur) {
      cur = blankDay();
      days.push(cur);
    }
    const hotel = HOTEL_LINE.exec(line);
    if (hotel) {
      cur.hotel = hotel[1].trim();
      continue;
    }
    if (MEAL_LINE.test(line)) {
      for (const m of line.matchAll(/(조식?|중식?|석식?)\s*[:：]?\s*([^/|,·]+)/g)) {
        const v = m[2].trim();
        if (m[1].startsWith("조")) cur.breakfast = v;
        else if (m[1].startsWith("중")) cur.lunch = v;
        else cur.dinner = v;
      }
      continue;
    }
    cur.stops.push(parseStopLine(line));
  }
  return days.slice(0, 30);
}

export function manualQuoteText(q: ManualQuote, companyName = ""): string {
  const { total, perPerson } = manualTotals(q);
  const head = [q.title || `${q.destination} 견적`, [q.destination, q.period, `${q.travelers}명`].filter(Boolean).join(" · ")].filter(Boolean);
  const days = filledDays(q).map((d) => {
    const n = q.days.indexOf(d) + 1;
    const date = dayDateLabel(q.startDate, n - 1);
    return [`DAY ${n}${date ? ` ${date}` : ""}${d.title ? ` ${d.title}` : ""}`, ...filledStops(d).map((x) => `  ${stopText(x)}`), mealsText(d) ? `  식사: ${mealsText(d)}` : "", d.hotel ? `  숙박: ${d.hotel}` : ""].filter(Boolean).join("\n");
  });
  const itemized = q.priceMode !== "total";
  const hotels = itemized ? q.hotels.filter((h) => h.name || hotelAmount(h, q.rates)).map((h) => `- 호텔 ${h.name}${h.detail ? ` (${h.detail})` : ""}: ${money(h.rate, h.currency)} × ${h.rooms}실 × ${h.nights}박 = ${won(hotelAmount(h, q.rates))}`) : [];
  const body = itemized ? q.lines.filter((l) => l.item || lineAmount(l, q.rates)).map((l) => `- ${l.item}${l.detail ? ` (${l.detail})` : ""}: ${money(l.unitPrice, l.currency)} × ${l.qty}${l.unit} = ${won(lineAmount(l, q.rates))}`) : [];
  const tiers = tierPrices(q);
  return [
    ...head,
    "",
    ...(days.length ? ["[일정]", ...days, ""] : []),
    ...hotels,
    ...body,
    ...(hotels.length || body.length ? [""] : []),
    `${itemized ? "합계" : "총 금액"} ${won(total)}${q.showPerPerson ? ` · 1인 ${won(perPerson)}` : ""}`,
    ...(tiers.length ? [`인원별 1인 요금: ${tiers.map((t) => `${t.pax}명 ${won(t.perPerson)}`).join(" / ")}`] : []),
    extraPriceText(q),
    q.includes.trim() ? `포함: ${textLines(q.includes).join(", ")}` : "",
    q.excludes.trim() ? `불포함: ${textLines(q.excludes).join(", ")}` : "",
    q.validUntil ? `유효기간: ${q.validUntil}까지` : "",
    [companyName, q.staff].filter(Boolean).join(" "),
  ]
    .filter((x, i, a) => x !== "" || (i > 0 && a[i - 1] !== ""))
    .join("\n")
    .trim();
}
