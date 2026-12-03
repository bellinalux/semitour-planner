import { ASK_KIND_LABEL, askLine } from "@/lib/serviceRequest";
import { compactDays, SERVICE_LABEL, STYLES } from "@/lib/publicPlan";
import { getPublicSettings, notifyInquiry, recordStats } from "@/lib/server/publicPlan";
import type { DayPlan } from "@/types";
import { z } from "zod";
import { emailOf, INQUIRY_STATUS, inquirySchema, type Inquiry } from "@/lib/inquiry";
import { isAuthed } from "@/lib/server/access";
import { addInquiry, readInquiries, writeInquiries } from "@/lib/server/inquiryStore";
import { allowPublicWrite } from "@/lib/server/rateLimit";
import { newShareId } from "@/lib/server/shareStore";

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

const read = readInquiries;
const write = writeInquiries;

/** 고객 견적 요청 (공개 폼) — 한 곳에서 1분 5번까지 */
export async function POST(request: Request) {
  if (!allowPublicWrite(request)) return errorResponse("RATE_LIMITED", "잠시 뒤에 다시 보내 주세요.", 429);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("BAD_REQUEST", "요청 형식이 올바르지 않습니다.", 400);
  }
  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) return errorResponse("BAD_REQUEST", parsed.error.issues[0]?.message ?? "입력을 확인해 주세요.", 400);
  const { website: _honeypot, plan, ...data } = parsed.data;
  void _honeypot;
  if ((plan || data.asks) && data.consent !== true) return errorResponse("BAD_REQUEST", "개인정보 수집·이용에 동의해 주세요.", 400);
  const item: Inquiry = {
    ...data,
    id: newShareId(),
    at: new Date().toISOString(),
    done: false,
    ...(plan ? { source: { kind: "plan" as const, title: plan.title, ...(plan.planId ? { planId: plan.planId } : {}) }, planDays: compactDays(plan.days as DayPlan[]), planCities: plan.cities, ...(plan.style ? { planStyle: plan.style } : {}), planServices: plan.services, planTourDays: plan.tourDays } : {}),
  };
  if (!(await addInquiry(item))) return errorResponse("NO_STORE", "지금은 접수할 수 없습니다. 전화로 문의해 주세요.", 503);
  // 고객 코스 통계·새 요청 알림 (실패해도 접수는 그대로)
  if (plan) await recordStats(item.destination, item.planDays ?? [], "requested").catch(() => undefined);
  const settings = await getPublicSettings().catch(() => null);
  if (settings?.notifyEmail) {
    const course = (item.planDays ?? []).map((d) => `DAY ${d.day} ${d.items.filter((i) => !["flight", "hotel", "transfer"].includes(i.type ?? "")).map((i) => i.name).join(" → ")}`).join("\n");
    await notifyInquiry(
      settings.notifyEmail,
      `[${item.asks ? ASK_KIND_LABEL[item.asks.kind] : "견적 요청"}] ${item.name} · ${item.destination} ${item.travelers}명${plan ? " (고객 코스)" : ""}${item.asks ? ` · ${item.asks.items.map((x) => SERVICE_LABEL[x.id]).join("·")}` : ""}`,
      [`이름: ${item.name}`, `연락처: ${item.contact}`, `여행지: ${item.destination}`, `출발: ${item.departure || "미정"} · ${item.nights}박 · ${item.travelers}명`, item.planStyle ? `여행 방식: ${STYLES[item.planStyle].label}${item.planServices?.length ? ` · 맡길 것: ${item.planServices.map((x) => SERVICE_LABEL[x]).join(", ")}` : ""}` : "", item.asks ? `\n${ASK_KIND_LABEL[item.asks.kind]}:\n${item.asks.items.map((x) => `- ${askLine(x)}`).join("\n")}${item.asks.contactHow ? `\n연락: ${item.asks.contactHow}${item.asks.contactWhen ? ` (${item.asks.contactWhen})` : ""}` : ""}` : "", item.requests ? `요청: ${item.requests}` : "", course ? `\n고객이 만든 코스:\n${course}` : "", "\n예약 관리 → 웹 견적 요청에서 확인하세요."].filter(Boolean).join("\n"),
    ).catch(() => false);
  }
  // 고객에게 접수 확인 (연락처가 이메일이고 설정이 켜져 있을 때)
  const to = emailOf(item.contact);
  if (to && settings?.confirmEmail !== false) {
    const what = item.asks ? item.asks.items.map((x) => `- ${askLine(x)}`).join("\n") : plan ? `- ${plan.title} 코스 견적` : "- 여행 견적";
    const how = item.asks?.contactHow || "연락처";
    await notifyInquiry(
      to,
      `[${item.asks ? ASK_KIND_LABEL[item.asks.kind] : "견적 요청"} 접수] ${item.destination} ${item.travelers}명`,
      [`${item.name}님, 요청을 잘 받았습니다.`, "", `여행지: ${item.destination} · ${item.departure || "출발일 미정"} · ${item.nights > 0 ? `${item.nights}박 · ` : ""}${item.travelers}명`, "요청 내용:", what, "", `담당자가 확인 후 ${how}(으)로 연락드리겠습니다. (보통 1영업일 안)`, "이 메일은 보내기 전용입니다."].join("\n"),
    ).catch(() => false);
  }
  return Response.json({ ok: true });
}

/** 접수된 견적 요청 (직원만) */
export async function GET(request: Request) {
  if (!(await isAuthed(request))) return errorResponse("UNAUTHORIZED", "접근 코드가 필요합니다.", 401);
  return Response.json({ inquiries: await read() });
}

/** 처리 상태·완료 표시 (직원만) — status를 주면 예약 확정·종료는 처리 완료로 */
export async function PATCH(request: Request) {
  if (!(await isAuthed(request))) return errorResponse("UNAUTHORIZED", "접근 코드가 필요합니다.", 401);
  const parsed = z.object({ id: z.string().max(60), done: z.boolean().optional(), status: z.enum(INQUIRY_STATUS).optional() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || (parsed.data.done === undefined && !parsed.data.status)) return errorResponse("BAD_REQUEST", "요청 형식이 올바르지 않습니다.", 400);
  const { id, done, status } = parsed.data;
  const list = (await read()).map((i) => {
    if (i.id !== id) return i;
    if (status) return { ...i, status, done: status === "booked" || status === "closed" };
    return { ...i, done: done!, status: done ? ("closed" as const) : ("new" as const) };
  });
  await write(list);
  return Response.json({ inquiries: list });
}
