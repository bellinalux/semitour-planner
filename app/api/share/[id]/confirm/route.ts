import { z } from "zod";
import { bookRequestSchema, type Inquiry } from "@/lib/inquiry";
import { addConfirmation } from "@/lib/server/bookingConfirmStore";
import { addInquiry } from "@/lib/server/inquiryStore";
import { allowPublicWrite } from "@/lib/server/rateLimit";
import { getShared, newShareId } from "@/lib/server/shareStore";

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

const confirmSchema = bookRequestSchema.extend({
  /** 견적 내용·취소 규정을 확인했다는 체크 */
  agree: z.literal(true, { message: "견적 내용과 취소 규정을 확인해 주세요." }),
});

/**
 * 고객 웹 일정표의 [이 견적으로 확정] (공개 — 링크를 받은 고객). 한 곳에서 1분 5번까지.
 * 예약 관리에 등록된 견적 링크만 받는다. 확정은 따로 칸에 넣어 두었다가 직원이 예약 목록을 열 때 「계약」으로 바꾸고,
 * 웹 견적 요청함에도 한 건 넣어 담당자가 바로 알게 한다.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const it = await getShared(id).catch(() => null);
  if (!it) return errorResponse("NOT_FOUND", "일정표를 찾을 수 없습니다.", 404);
  if (!it.bookable || !it.bookingId) return errorResponse("NOT_ALLOWED", "이 일정표는 웹 확정을 받지 않습니다. 예약 요청으로 보내 주세요.", 403);
  if (!allowPublicWrite(request)) return errorResponse("RATE_LIMITED", "잠시 뒤에 다시 보내 주세요.", 429);
  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("BAD_REQUEST", parsed.error.issues[0]?.message ?? "입력을 확인해 주세요.", 400);
  const b = parsed.data;
  const allowed = new Set(it.options.map((o) => o.name));
  const options = b.options.filter((o) => allowed.has(o));
  const at = new Date().toISOString();
  const ok = await addConfirmation({ id: newShareId(), bookingId: it.bookingId, shareId: id, at, name: b.name, contact: b.contact, travelers: b.travelers, options, message: b.message, title: it.title.slice(0, 120) });
  if (!ok) return errorResponse("NO_STORE", "지금은 접수할 수 없습니다. 전화로 문의해 주세요.", 503);
  const item: Inquiry = {
    id: newShareId(),
    at,
    done: false,
    name: b.name,
    contact: b.contact,
    destination: it.destination.slice(0, 60),
    departure: "",
    nights: 0,
    travelers: b.travelers,
    budget: 0,
    style: "unsure",
    requests: [`[견적 확정] ${it.title}`, options.length ? `선택관광: ${options.join(", ")}` : "", b.message].filter(Boolean).join(" · ").slice(0, 500),
    source: { kind: "share", shareId: id, title: it.title.slice(0, 120), period: it.period.slice(0, 80), options },
  };
  // 요청함 알림은 실패해도 확정은 이미 남았다
  await addInquiry(item).catch(() => false);
  return Response.json({ ok: true });
}
