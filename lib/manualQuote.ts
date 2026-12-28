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
  includes: string;
  excludes: string;
  /** 일정 요약 (한 줄에 하루씩, 선택) */
  schedule: string;
  notes: string;
  /** 1인 요금을 견적서에 크게 보일지 */
  showPerPerson: boolean;
  savedAt?: string;
}

export const MANUAL_QUOTE_KEY = "semitour-planner:manualQuotes:v1";

/** 자주 쓰는 항목 — 누르면 한 줄을 넣는다 */
export const QUICK_LINES: { item: string; unit: string; hint: string }[] = [
  { item: "항공권", unit: "인", hint: "왕복 · 유류할증료 포함" },
  { item: "호텔", unit: "실·박", hint: "2인 1실" },
  { item: "차량", unit: "대·일", hint: "기사 포함" },
  { item: "가이드", unit: "일", hint: "" },
  { item: "식사", unit: "식", hint: "" },
  { item: "입장료", unit: "인", hint: "" },
  { item: "여행자보험", unit: "인", hint: "" },
  { item: "할인", unit: "식", hint: "단가에 음수(-)로" },
];

export const newLineId = () => `ml-${Math.random().toString(36).slice(2, 9)}`;

export const blankLine = (item = "", unit = "인", detail = ""): ManualQuoteLine => ({ id: newLineId(), item, detail, unitPrice: 0, qty: 1, unit });

export function blankManualQuote(seed: Partial<Pick<ManualQuote, "customer" | "destination" | "period" | "travelers" | "staff">> = {}): ManualQuote {
  return {
    id: `mq-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    title: "",
    customer: seed.customer ?? "",
    destination: seed.destination ?? "",
    period: seed.period ?? "",
    travelers: Math.max(1, seed.travelers ?? 2),
    validUntil: "",
    staff: seed.staff ?? "",
    lines: [blankLine("항공권", "인"), blankLine("호텔", "실·박")],
    includes: "",
    excludes: "",
    schedule: "",
    notes: "",
    showPerPerson: true,
  };
}

/** 한 줄 금액 (원 단위 반올림) */
export const lineAmount = (l: Pick<ManualQuoteLine, "unitPrice" | "qty">) => Math.round((Number(l.unitPrice) || 0) * (Number(l.qty) || 0));

/** 합계와 1인 요금 (1인 요금은 100원 단위 올림) */
export function manualTotals(q: Pick<ManualQuote, "lines" | "travelers">): { total: number; perPerson: number } {
  const total = q.lines.reduce((s, l) => s + lineAmount(l), 0);
  const n = Math.max(1, Math.round(q.travelers) || 1);
  return { total, perPerson: total > 0 ? Math.ceil(total / n / 100) * 100 : 0 };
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
    includes: str("includes"),
    excludes: str("excludes"),
    schedule: str("schedule"),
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
  return { ...q, id: fresh.id, title: q.title ? `${q.title} (사본)` : "", lines: q.lines.map((l) => ({ ...l, id: newLineId() })), savedAt: undefined };
}

/** 고객에게 보낼 글 (카톡·문자 복사용) */
export function manualQuoteText(q: ManualQuote, companyName = ""): string {
  const { total, perPerson } = manualTotals(q);
  const head = [q.title || `${q.destination} 견적`, [q.destination, q.period, `${q.travelers}명`].filter(Boolean).join(" · ")].filter(Boolean);
  const body = q.lines.filter((l) => l.item || lineAmount(l)).map((l) => `- ${l.item}${l.detail ? ` (${l.detail})` : ""}: ${won(l.unitPrice)} × ${l.qty}${l.unit} = ${won(lineAmount(l))}`);
  return [
    ...head,
    "",
    ...body,
    "",
    `합계 ${won(total)}${q.showPerPerson ? ` · 1인 ${won(perPerson)}` : ""}`,
    q.includes.trim() ? `포함: ${textLines(q.includes).join(", ")}` : "",
    q.excludes.trim() ? `불포함: ${textLines(q.excludes).join(", ")}` : "",
    q.validUntil ? `유효기간: ${q.validUntil}까지` : "",
    [companyName, q.staff].filter(Boolean).join(" "),
  ]
    .filter((x, i, a) => x !== "" || (i > 0 && a[i - 1] !== ""))
    .join("\n")
    .trim();
}
