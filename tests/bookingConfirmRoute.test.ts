import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getBookings, PUT as putBooking } from "@/app/api/bookings/route";
import { POST as confirm } from "@/app/api/share/[id]/confirm/route";
import { loginCookie, workspaceId } from "@/lib/server/access";
import { getKv } from "@/lib/server/planStore";
import { newShareId, putShared } from "@/lib/server/shareStore";
import { sharedItinerarySchema } from "@/lib/shareItinerary";
import { blankManualQuote } from "@/lib/manualQuote";
import { bookingFromManual } from "@/lib/manualQuoteLinks";
import { sharedFromManual } from "@/lib/manualQuoteLinks";
import type { Booking } from "@/lib/bookings";

const CODE = "booking-confirm-admin-code";
const env = { ...process.env };
const cookie = async () => (await loginCookie(new Request("http://localhost"), CODE))!.cookie.split(";")[0];
let ip = 10;
const post = (id: string, body: unknown) =>
  confirm(new Request(`http://localhost/api/share/${id}/confirm`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `198.51.100.${ip++}` }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });

beforeEach(async () => {
  process.env.APP_ACCESS_CODE = CODE;
  process.env.APP_WORKSPACE_ID = "bookingconfirmtestws";
  await (await getKv())!.kv.delete(`bookings:${await workspaceId()}`);
});
afterEach(() => {
  process.env = { ...env };
});

describe("고객 웹 링크 「이 견적으로 확정」", () => {
  it("예약에 연결된 링크에서 확정하면 직원이 예약 목록을 열 때 「계약」이 된다", async () => {
    const c = await cookie();
    const q = { ...blankManualQuote({ customer: "김고객", travelers: 4 }), title: "다낭 3박5일" };
    const draft = bookingFromManual(q, null, "b-confirm-test1", "");
    const res = (await putBooking(new Request("http://localhost/api/bookings", { method: "PUT", headers: { cookie: c, "content-type": "application/json" }, body: JSON.stringify({ booking: draft }) })))!;
    expect(res.status).toBe(200);
    const shareId = newShareId();
    await putShared(shareId, sharedItinerarySchema.parse(sharedFromManual({ ...q, bookingId: "b-confirm-test1" }, { name: "회사", phone: "", email: "" } as never)));

    // 동의 체크가 없으면 거절
    expect((await post(shareId, { name: "김고객", contact: "010-1234-5678", travelers: 5 })).status).toBe(400);
    expect((await post(shareId, { name: "김고객", contact: "010-1234-5678", travelers: 5, agree: true })).status).toBe(200);

    const list = ((await (await getBookings(new Request("http://localhost/api/bookings", { headers: { cookie: c } })))!.json()) as { bookings: Booking[] }).bookings;
    const b = list.find((x) => x.id === "b-confirm-test1")!;
    expect(b.status).toBe("contracted");
    expect(b.travelers).toBe(5);
    expect(b.history[0].by).toBe("고객(웹 링크)");
    // 한 번 합친 확정은 다시 합치지 않는다
    const again = ((await (await getBookings(new Request("http://localhost/api/bookings", { headers: { cookie: c } })))!.json()) as { bookings: Booking[] }).bookings;
    expect(again.find((x) => x.id === "b-confirm-test1")!.history.filter((h) => h.by === "고객(웹 링크)")).toHaveLength(1);
  });

  it("예약에 연결되지 않은 링크는 확정을 받지 않는다", async () => {
    const shareId = newShareId();
    await putShared(shareId, sharedItinerarySchema.parse(sharedFromManual(blankManualQuote({ customer: "a" }), { name: "회사", phone: "", email: "" } as never)));
    expect((await post(shareId, { name: "a", contact: "010-1234-5678", travelers: 1, agree: true })).status).toBe(403);
  });
});
