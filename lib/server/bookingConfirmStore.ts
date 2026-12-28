import { applyConfirmations, parseConfirmation, type BookingConfirmation } from "@/lib/bookingConfirm";
import type { Booking } from "@/lib/bookings";
import { workspaceId } from "./access";
import { getKv } from "./planStore";

type KvLike = NonNullable<Awaited<ReturnType<typeof getKv>>>["kv"];

/**
 * 고객 「이 견적으로 확정」 — 공개 화면이 예약 목록 한 칸을 직접 고치면 직원이 같은 때 고친 내용과 겹쳐 사라질 수 있어,
 * 확정 한 건씩 `booking-confirm:{ws}:{bookingId}:{id}` 칸에 넣고 직원이 예약 목록을 열 때 합친다 (웹 견적 요청함과 같은 방식).
 */
const prefixOf = (ws: string) => `booking-confirm:${ws}:`;

export async function addConfirmation(c: BookingConfirmation): Promise<boolean> {
  const ws = await workspaceId();
  const store = await getKv();
  if (!ws || !store) return false;
  await store.kv.put(`${prefixOf(ws)}${c.bookingId}:${c.id}`, JSON.stringify(c), { expirationTtl: 60 * 60 * 24 * 90 });
  return true;
}

/** 쌓인 확정을 예약 목록에 합쳐 저장하고, 합친 칸은 지운다. 바뀐 목록을 돌려준다 */
export async function mergeConfirmations(kv: KvLike, ws: string, key: string, list: Booking[]): Promise<Booking[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: prefixOf(ws), cursor });
    keys.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  if (keys.length === 0) return list;
  const found: BookingConfirmation[] = [];
  for (const k of keys) {
    try {
      const c = parseConfirmation(JSON.parse((await kv.get(k)) ?? "null"));
      if (c) found.push(c);
    } catch {
      // 깨진 칸은 버린다
    }
  }
  const { list: next, applied } = applyConfirmations(list, found);
  // 목록에 먼저 쓰고 칸을 지운다 — 중간에 실패해도 확정이 사라지지 않는다 (예약이 지워진 확정도 정리)
  if (applied > 0) await kv.put(key, JSON.stringify(next));
  for (const k of keys) await kv.delete(k);
  return next;
}
