import { expect, test } from "@playwright/test";
import { mockAi } from "./mocks";

const LINE = "[관광지] - 라라포트 후쿠오카 · 2022년 4월 25일에 GRAND OPEN한 미츠이쇼핑파크 라라포트 후쿠오카는 일본 최대급 종합 쇼핑몰입니다.\r\n";

test("업체 코스 원문: 1만 자 넘는 글을 붙여넣어도 한 번에 들어가고, 12,000자 제한·커서 위치를 지킨다", async ({ page }) => {
  await mockAi(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("semitour-planner:input:v1", JSON.stringify({ destination: "후쿠오카", mode: "paste", days: 3, nights: 2 }));
  });
  await page.goto("/");
  const ta = page.locator("#courseText");
  await expect(ta).toHaveAttribute("spellcheck", "false");
  await ta.fill("DAY 1\n끝");
  // "DAY 1\n" 뒤에 커서를 두고 붙여넣기
  await ta.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(6, 6));
  const text = LINE.repeat(200); // 약 2만 자 (\r\n 포함)
  const r = await ta.evaluate((el: HTMLTextAreaElement, s: string) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", s);
    const t0 = performance.now();
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return { took: performance.now() - t0, prevented: ev.defaultPrevented };
  }, text);
  expect(r.prevented).toBe(true);
  expect(r.took).toBeLessThan(1000);
  await expect(page.getByText("12,000 / 12,000자")).toBeVisible();
  const v = await ta.inputValue();
  expect(v.startsWith("DAY 1\n[관광지] - 라라포트")).toBe(true);
  expect(v.endsWith("끝")).toBe(true);
  expect(v).not.toContain("\r");
  // 커서는 넣은 글 끝 (뒤에 남은 "끝" 바로 앞)
  await expect.poll(() => ta.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(v.length - 1);

  // 짧은 글은 브라우저 기본 붙여넣기 (되돌리기 가능)
  const short = await ta.evaluate((el: HTMLTextAreaElement) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "짧은 글");
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(short).toBe(false);
});

test("업체 코스·견적을 고르면 원문 칸·코스표 파일 올리기가 버튼 바로 아래 (스크롤 없이 보인다)", async ({ page }) => {
  await mockAi(page);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/");
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: /업체 코스·견적/ }).click();
  await expect(page.getByRole("button", { name: "코스표 파일 올리기" })).toBeInViewport();
  const y = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y;
  expect(await y("#courseText")).toBeLessThan(await y("text=운영 방식"));
});

test("업체 코스를 새로 올리고 자동 구성하면 예전 코스가 아니라 새 업체 코스로 다시 만든다", async ({ page }) => {
  test.setTimeout(240_000);
  await mockAi(page);
  const place = { name: "옛 업체 장소" };
  const calls: string[] = [];
  await page.route("**/api/parse-course", async (r) => {
    calls.push(place.name);
    const day = (n: number) => ({ day: n, theme: "", kind: "linear", overnightCity: "후쿠오카", amGuided: [], pmFreeOptions: [], items: [{ id: `p${n}`, type: "sightseeing", name: `${place.name} ${n}`, description: "", stayMinutes: 60, travelMinutesToNext: 20, entryFee: 0, mealCost: 0, isEstimated: true }] });
    await r.fulfill({ json: { days: [day(1), day(2), day(3)], nights: 2, totalDays: 3, meta: { packageName: "", cities: ["후쿠오카"], noShopping: false, noOption: false, hotelGrade: "", highlights: [] } } });
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("semitour-planner:input:v1", JSON.stringify({ destination: "후쿠오카", mode: "paste", days: 3, nights: 2, courseText: "DAY 1 옛 코스\nDAY 2\nDAY 3" }));
  });
  await page.goto("/");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "자동 구성", exact: true }).click();
  await expect(page.locator("#day-1")).toContainText("옛 업체 장소 1", { timeout: 30_000 });
  await expect(page.getByRole("status").filter({ hasText: "자동 구성 끝" })).toBeVisible({ timeout: 60_000 });

  // 다른 업체 코스로 바꾸고 다시 자동 구성
  place.name = "새 업체 장소";
  await page.keyboard.press("Escape");
  if (!(await page.locator("#courseText").isVisible())) await page.getByRole("button", { name: /1\. 여행 기본/ }).click();
  await page.locator("#courseText").fill("DAY 1 새 업체 코스\nDAY 2\nDAY 3");
  await page.getByRole("button", { name: "자동 구성", exact: true }).click();
  await expect(page.locator("#day-1")).toContainText("새 업체 장소 1", { timeout: 30_000 });
  expect(calls).toEqual(["옛 업체 장소", "새 업체 장소"]);
});
