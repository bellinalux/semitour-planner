import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DELETE, GET, PUT } from "@/app/api/manual-quotes/route";
import { loginCookie, workspaceId } from "@/lib/server/access";
import { getKv } from "@/lib/server/planStore";
import { blankManualQuote } from "@/lib/manualQuote";

const CODE = "manual-quotes-admin-code";
const env = { ...process.env };
const cookie = async () => (await loginCookie(new Request("http://localhost"), CODE))!.cookie.split(";")[0];
const req = (c: string, method: string, body?: unknown, qs = "") =>
  new Request(`http://localhost/api/manual-quotes${qs}`, { method, headers: { cookie: c, "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" }, body: body === undefined ? undefined : JSON.stringify(body) });

beforeEach(async () => {
  process.env.APP_ACCESS_CODE = CODE;
  process.env.APP_WORKSPACE_ID = "manualquotetestws1";
  await (await getKv())!.kv.delete(`manualQuotes:${await workspaceId()}`);
});
afterEach(() => {
  process.env = { ...env };
});

describe("수기 견적서 서버 저장 (팀 공용)", () => {
  it("접근 코드가 없으면 서버 저장을 쓰지 않는다 (화면은 이 브라우저에 저장)", async () => {
    process.env.APP_ACCESS_CODE = "";
    expect((await GET(req("", "GET"))).status).toBe(403);
  });
  it("로그인하지 않으면 401", async () => {
    expect((await GET(req("", "GET"))).status).toBe(401);
  });
  it("저장·덮어쓰기·목록·삭제, 저장한 사람은 서버가 적는다", async () => {
    const c = await cookie();
    const a = { ...blankManualQuote({ customer: "김철수" }), title: "A", savedBy: "가짜" };
    const b = { ...blankManualQuote(), title: "B" };
    let res = await PUT(req(c, "PUT", { quotes: [a, b] }));
    expect(res.status).toBe(200);
    res = await PUT(req(c, "PUT", { quotes: [{ ...a, title: "A2" }] }));
    const list = ((await (await GET(req(c, "GET"))).json()) as { quotes: { id: string; title: string; savedBy?: string }[] }).quotes;
    expect(list.map((x) => x.title)).toEqual(["A2", "B"]);
    expect(list[0].savedBy).not.toBe("가짜");
    res = await DELETE(req(c, "DELETE", undefined, `?id=${b.id}`));
    expect(((await res.json()) as { quotes: unknown[] }).quotes).toHaveLength(1);
    expect((await DELETE(req(c, "DELETE", undefined, "?id=mq-none"))).status).toBe(404);
  });
  it("번호가 이상하거나 비어 있으면 400", async () => {
    const c = await cookie();
    expect((await PUT(req(c, "PUT", { quotes: [{ ...blankManualQuote(), id: "../x" }] }))).status).toBe(400);
    expect((await PUT(req(c, "PUT", { quotes: [] }))).status).toBe(400);
  });
});
