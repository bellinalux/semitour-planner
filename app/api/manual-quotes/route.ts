import { normalizeManualQuote, type ManualQuote } from "@/lib/manualQuote";
import { getSession, workspaceId } from "@/lib/server/access";
import { errorResponse } from "@/lib/server/external";
import { getKv } from "@/lib/server/planStore";

/**
 * 수기 견적서 (팀 공용 서버 저장)
 *   GET    /api/manual-quotes                 목록 (최근 저장 순)
 *   PUT    /api/manual-quotes { quotes: [...] } 추가·수정 (같은 번호는 바꿔 쓴다, 저장한 사람은 서버가 적는다)
 *   DELETE /api/manual-quotes?id=             삭제
 * 서버 저장을 못 쓰면(접근 코드·KV 없음) 403/503 — 화면은 이 브라우저에 저장한다.
 */
const MAX_MANUAL_QUOTES = 300;
const MAX_BODY = 1024 * 1024;

async function open(request: Request) {
  const ws = await workspaceId();
  if (!ws) return { error: errorResponse("CLOUD_DISABLED", "서버 저장은 접속 코드(APP_ACCESS_CODE)를 등록해야 쓸 수 있습니다.", 403) } as const;
  const session = await getSession(request);
  if (!session) return { error: errorResponse("UNAUTHORIZED", "접근 코드가 필요합니다.", 401) } as const;
  const store = await getKv();
  if (!store) return { error: errorResponse("NO_STORE", "서버 저장소(KV)가 아직 연결되지 않았습니다.", 503) } as const;
  return { kv: store.kv, key: `manualQuotes:${ws}`, session } as const;
}

type Ctx = Extract<Awaited<ReturnType<typeof open>>, { kv: unknown }>;

async function readAll(ctx: Ctx): Promise<ManualQuote[]> {
  try {
    const raw = await ctx.kv.get(ctx.key);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    return Array.isArray(list) ? list.map(normalizeManualQuote).filter((q): q is ManualQuote => q !== null) : [];
  } catch {
    return [];
  }
}

export async function GET(request: Request): Promise<Response> {
  const ctx = await open(request);
  if (ctx.error) return ctx.error;
  return Response.json({ quotes: await readAll(ctx) });
}

export async function PUT(request: Request): Promise<Response> {
  const ctx = await open(request);
  if (ctx.error) return ctx.error;
  const text = await request.text();
  if (text.length > MAX_BODY) return errorResponse("TOO_LARGE", "내용이 너무 깁니다.", 413);
  let incoming: ManualQuote[] = [];
  try {
    const body = JSON.parse(text) as { quotes?: unknown };
    incoming = Array.isArray(body?.quotes) ? body.quotes.slice(0, 100).map(normalizeManualQuote).filter((q): q is ManualQuote => q !== null && /^mq-[a-z0-9]{4,30}$/.test(q.id)) : [];
  } catch {
    incoming = [];
  }
  if (incoming.length === 0) return errorResponse("BAD_REQUEST", "저장할 견적이 없습니다.", 400);
  const by = ctx.session.name || "이름 없음";
  const now = new Date().toISOString();
  const stamped = incoming.map((q) => ({ ...q, savedAt: q.savedAt ?? now, savedBy: by }));
  const ids = new Set(stamped.map((q) => q.id));
  const next = [...stamped, ...(await readAll(ctx)).filter((q) => !ids.has(q.id))].slice(0, MAX_MANUAL_QUOTES);
  try {
    await ctx.kv.put(ctx.key, JSON.stringify(next));
  } catch {
    return errorResponse("INTERNAL", "수기 견적서를 저장하지 못했습니다.", 500);
  }
  return Response.json({ quotes: next });
}

export async function DELETE(request: Request): Promise<Response> {
  const ctx = await open(request);
  if (ctx.error) return ctx.error;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const list = await readAll(ctx);
  if (!list.some((q) => q.id === id)) return errorResponse("NOT_FOUND", "없는 견적입니다.", 404);
  const next = list.filter((q) => q.id !== id);
  try {
    await ctx.kv.put(ctx.key, JSON.stringify(next));
  } catch {
    return errorResponse("INTERNAL", "삭제하지 못했습니다.", 500);
  }
  return Response.json({ quotes: next });
}
