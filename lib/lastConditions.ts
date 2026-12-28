import type { TripInput } from "@/types";

/** 「지난번과 같은 조건」 — 마지막으로 코스를 만들 때 쓴 조건 (이 브라우저) */
export const LAST_CONDITIONS_KEY = "semitour-planner:lastConditions:v1";

export const CONDITION_KEYS = [
  "destination",
  "days",
  "nights",
  "travelers",
  "tripScope",
  "originCity",
  "includesFlights",
  "operatingModel",
  "productTier",
  "travelType",
  "themes",
  "pace",
] as const satisfies readonly (keyof TripInput)[];

export type Conditions = Pick<TripInput, (typeof CONDITION_KEYS)[number]>;

export function pickConditions(input: TripInput): Conditions {
  return Object.fromEntries(CONDITION_KEYS.map((k) => [k, input[k]])) as Conditions;
}

export function saveLastConditions(input: TripInput): void {
  if (!input.destination.trim()) return;
  try {
    localStorage.setItem(LAST_CONDITIONS_KEY, JSON.stringify(pickConditions(input)));
  } catch {
    /* 저장 공간이 없으면 넘어간다 */
  }
}

export function loadLastConditions(): Partial<Conditions> | null {
  try {
    const raw = localStorage.getItem(LAST_CONDITIONS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object" || typeof v.destination !== "string" || !v.destination.trim()) return null;
    return Object.fromEntries(CONDITION_KEYS.filter((k) => k in v).map((k) => [k, v[k]])) as Partial<Conditions>;
  } catch {
    return null;
  }
}

/** 지금 입력과 지난 조건이 같은지 (같으면 버튼을 숨긴다) */
export function sameConditions(input: TripInput, last: Partial<Conditions>): boolean {
  return CONDITION_KEYS.every((k) => !(k in last) || JSON.stringify(input[k]) === JSON.stringify(last[k]));
}

/** 버튼 글 — 「다낭 · 3박 5일 · 6명」 */
export function conditionsLabel(c: Partial<Conditions>): string {
  return [c.destination, c.nights != null && c.days != null ? `${c.nights}박 ${c.days}일` : "", c.travelers ? `${c.travelers}명` : ""].filter(Boolean).join(" · ");
}
