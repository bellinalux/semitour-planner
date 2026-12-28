/**
 * 수기 견적서 — 일정·AI 없이 항목과 금액을 직접 적어 만드는 견적서.
 * 전화·카톡으로 받은 문의에 바로 금액을 내거나, 업체 견적을 우리 이름으로 다시 쓸 때 쓴다.
 * 이 브라우저에 여러 장 저장해 두고 불러와 고친다.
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
  /** 단위 (인·실·박·대·회·식) */
  unit: string;
}

/** 하루 일정 (수기) */
export interface ManualDay {
  id: string;
  /** 지역·제목 (예: 후쿠오카 → 유후인) */
  title: string;
  /** 일정 (한 줄에 하나) */
  plan: string;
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
  /** 1실 1박 요금 (원) */
  rate: number;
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
  savedAt?: string;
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
  { item: "할인", unit: "식", hint: "단가에 음수(-)로" },
];

export const newLineId = () => `ml-${Math.random().toString(36).slice(2, 9)}`;

export const blankLine = (item = "", unit = "인", detail = ""): ManualQuoteLine => ({ id: newLineId(), item, detail, unitPrice: 0, qty: 1, unit });

export const blankDay = (title = ""): ManualDay => ({ id: newLineId(), title, plan: "", breakfast: "", lunch: "", dinner: "", hotel: "" });
export const blankHotel = (nights = 1, rooms = 1): ManualHotel => ({ id: newLineId(), name: "", detail: "", nights: Math.max(1, nights), rooms: Math.max(1, rooms), rate: 0 });

/** 인원에 맞는 객실 수 (2인 1실) */
export const roomsFor = (travelers: number) => Math.max(1, Math.ceil(Math.max(1, travelers) / 2));

export type ManualSeed = Partial<Pick<ManualQuote, "customer" | "destination" | "period" | "travelers" | "staff">> & { dayCount?: number; nights?: number };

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
    days: Array.from({ length: dayCount }, () => blankDay()),
    priceMode: "items",
    fixedBasis: "total",
    fixedAmount: 0,
    includes: "",
    excludes: "",
    notes: "",
    showPerPerson: true,
  };
}

/** 한 줄 금액 (원 단위 반올림) */
export const lineAmount = (l: Pick<ManualQuoteLine, "unitPrice" | "qty">) => Math.round((Number(l.unitPrice) || 0) * (Number(l.qty) || 0));

/** 호텔 한 줄 금액 = 1실 1박 요금 × 객실 수 × 박수 */
export const hotelAmount = (h: Pick<ManualHotel, "rate" | "rooms" | "nights">) => Math.round((Number(h.rate) || 0) * (Number(h.rooms) || 0) * (Number(h.nights) || 0));

type TotalsInput = Pick<ManualQuote, "lines" | "travelers"> & Partial<Pick<ManualQuote, "hotels" | "priceMode" | "fixedBasis" | "fixedAmount">>;

/** 합계와 1인 요금 — 항목별이면 호텔 + 비용 항목, 전체 금액만이면 적은 금액 (1인 요금은 100원 단위 올림) */
export function manualTotals(q: TotalsInput): { total: number; perPerson: number; hotels: number; items: number } {
  const n = Math.max(1, Math.round(q.travelers) || 1);
  const hotels = (q.hotels ?? []).reduce((s, h) => s + hotelAmount(h), 0);
  const items = q.lines.reduce((s, l) => s + lineAmount(l), 0);
  if (q.priceMode === "total") {
    const amount = Math.max(0, Math.round(q.fixedAmount ?? 0));
    if (q.fixedBasis === "perPerson") return { total: amount * n, perPerson: amount, hotels, items };
    return { total: amount, perPerson: amount > 0 ? Math.ceil(amount / n / 100) * 100 : 0, hotels, items };
  }
  const total = hotels + items;
  return { total, perPerson: total > 0 ? Math.ceil(total / n / 100) * 100 : 0, hotels, items };
}

/** 금액 입력칸의 글("1,200,000", "120만", "-5만")을 숫자로 */
export function parseAmount(text: string): number {
  const t = text.replace(/[,\s원₩]/g, "");
  const m = /^(-?\d+(?:\.\d+)?)(만|천)?$/.exec(t);
  if (!m) return Number.isFinite(Number(t)) ? Number(t) : 0;
  const n = Number(m[1]);
  return Math.round(m[2] === "만" ? n * 10_000 : m[2] === "천" ? n * 1_000 : n);
}

export const won = (n: number) => `${n < 0 ? "-" : ""}${Math.abs(Math.round(n)).toLocaleString("ko-KR")}원`;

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
  };
}

function normalizeDay(v: unknown): ManualDay | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const t = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  return { id: typeof o.id === "string" && o.id ? o.id : newLineId(), title: t("title"), plan: t("plan"), breakfast: t("breakfast"), lunch: t("lunch"), dinner: t("dinner"), hotel: t("hotel") };
}

function normalizeHotel(v: unknown): ManualHotel | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const n = (k: string, d: number) => (Number.isFinite(Number(o[k])) && o[k] !== "" && o[k] != null ? Number(o[k]) : d);
  return { id: typeof o.id === "string" && o.id ? o.id : newLineId(), name: String(o.name ?? ""), detail: String(o.detail ?? ""), nights: n("nights", 1), rooms: n("rooms", 1), rate: n("rate", 0) };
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
        ? textLines(o.schedule).map((line) => ({ ...blankDay(), plan: line.replace(/^DAY\s*\d+\s*[:.)-]?\s*/i, "") }))
        : [],
    priceMode: o.priceMode === "total" ? "total" : "items",
    fixedBasis: o.fixedBasis === "perPerson" ? "perPerson" : "total",
    fixedAmount: Math.max(0, Number(o.fixedAmount) || 0),
    includes: str("includes"),
    excludes: str("excludes"),
    notes: str("notes"),
    showPerPerson: o.showPerPerson !== false,
    ...(typeof o.savedAt === "string" ? { savedAt: o.savedAt } : {}),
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
    days: q.days.map((d) => ({ ...d, id: newLineId() })),
    savedAt: undefined,
  };
}

/** 고객에게 보낼 글 (카톡·문자 복사용) */
/** 식사 한 줄 (예: 조 호텔식 · 중 현지식 · 석 자유식) */
export const mealsText = (d: Pick<ManualDay, "breakfast" | "lunch" | "dinner">) =>
  [d.breakfast && `조 ${d.breakfast}`, d.lunch && `중 ${d.lunch}`, d.dinner && `석 ${d.dinner}`].filter(Boolean).join(" · ");

/** 일정에 적힌 내용이 있는 날만 */
export const filledDays = (q: Pick<ManualQuote, "days">) => q.days.filter((d) => d.title.trim() || d.plan.trim() || d.hotel.trim() || mealsText(d));

export function manualQuoteText(q: ManualQuote, companyName = ""): string {
  const { total, perPerson } = manualTotals(q);
  const head = [q.title || `${q.destination} 견적`, [q.destination, q.period, `${q.travelers}명`].filter(Boolean).join(" · ")].filter(Boolean);
  const days = filledDays(q).map((d) => {
    const n = q.days.indexOf(d) + 1;
    return [`DAY ${n}${d.title ? ` ${d.title}` : ""}`, ...textLines(d.plan).map((x) => `  ${x}`), mealsText(d) ? `  식사: ${mealsText(d)}` : "", d.hotel ? `  숙박: ${d.hotel}` : ""].filter(Boolean).join("\n");
  });
  const itemized = q.priceMode !== "total";
  const hotels = itemized ? q.hotels.filter((h) => h.name || hotelAmount(h)).map((h) => `- 호텔 ${h.name}${h.detail ? ` (${h.detail})` : ""}: ${won(h.rate)} × ${h.rooms}실 × ${h.nights}박 = ${won(hotelAmount(h))}`) : [];
  const body = itemized ? q.lines.filter((l) => l.item || lineAmount(l)).map((l) => `- ${l.item}${l.detail ? ` (${l.detail})` : ""}: ${won(l.unitPrice)} × ${l.qty}${l.unit} = ${won(lineAmount(l))}`) : [];
  return [
    ...head,
    "",
    ...(days.length ? ["[일정]", ...days, ""] : []),
    ...hotels,
    ...body,
    ...(hotels.length || body.length ? [""] : []),
    `${itemized ? "합계" : "총 금액"} ${won(total)}${q.showPerPerson ? ` · 1인 ${won(perPerson)}` : ""}`,
    q.includes.trim() ? `포함: ${textLines(q.includes).join(", ")}` : "",
    q.excludes.trim() ? `불포함: ${textLines(q.excludes).join(", ")}` : "",
    q.validUntil ? `유효기간: ${q.validUntil}까지` : "",
    [companyName, q.staff].filter(Boolean).join(" "),
  ]
    .filter((x, i, a) => x !== "" || (i > 0 && a[i - 1] !== ""))
    .join("\n")
    .trim();
}
