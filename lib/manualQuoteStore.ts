/**
 * 수기 견적서 저장 — 회사 서버(팀 공용)가 되면 서버에, 안 되면 이 브라우저에.
 * 서버를 처음 쓸 때 이 브라우저에만 있던 견적은 서버로 한 번 올린다.
 */
import { MANUAL_QUOTE_KEY, loadManualQuotes, normalizeManualQuote, type ManualQuote } from "./manualQuote";

const URL_ = "/api/manual-quotes";

function cache(list: ManualQuote[]): ManualQuote[] {
  try {
    localStorage.setItem(MANUAL_QUOTE_KEY, JSON.stringify(list.slice(0, 300)));
  } catch {
    /* 저장소를 못 쓰면 이번 화면에서만 */
  }
  return list;
}

const parse = (v: unknown): ManualQuote[] => (Array.isArray(v) ? v.map(normalizeManualQuote).filter((q): q is ManualQuote => q !== null) : []);

/** 서버 목록 (못 쓰면 null). 이 브라우저에만 있던 견적은 서버로 올린다 */
export async function syncManualQuotes(): Promise<ManualQuote[] | null> {
  try {
    const res = await fetch(URL_, { cache: "no-store" });
    if (!res.ok) return null;
    const server = parse(((await res.json()) as { quotes?: unknown }).quotes);
    const ids = new Set(server.map((q) => q.id));
    const localOnly = loadManualQuotes().filter((q) => !ids.has(q.id));
    if (localOnly.length === 0) return cache(server);
    const up = await putManualQuotes(localOnly);
    return up ?? cache(server);
  } catch {
    return null;
  }
}

/** 서버에 저장 (못 쓰면 null) */
export async function putManualQuotes(quotes: ManualQuote[]): Promise<ManualQuote[] | null> {
  try {
    const res = await fetch(URL_, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ quotes }) });
    if (!res.ok) return null;
    return cache(parse(((await res.json()) as { quotes?: unknown }).quotes));
  } catch {
    return null;
  }
}

export async function deleteServerManualQuote(id: string): Promise<ManualQuote[] | null> {
  try {
    const res = await fetch(`${URL_}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) return null;
    return cache(parse(((await res.json()) as { quotes?: unknown }).quotes));
  } catch {
    return null;
  }
}
