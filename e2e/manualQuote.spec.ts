import { expect, test } from "@playwright/test";
import { mockAi } from "./mocks";

test("수기 견적서: 항목·금액을 직접 적으면 합계·1인 요금, 저장·불러오기, 회사 양식으로 인쇄", async ({ page }) => {
  await mockAi(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("semitour-planner:welcomeSeen", "1");
    localStorage.setItem("semitour-planner:input:v1", JSON.stringify({ destination: "후쿠오카", days: 3, nights: 2, travelers: 4, customerName: "김철수" }));
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => void ((window as unknown as { __printed: number }).__printed += 1);
  });
  await page.goto("/");
  await page.getByRole("button", { name: "더보기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await expect(dlg).toBeVisible();
  // 지금 입력의 고객·여행지·인원으로 시작
  await expect(dlg.getByLabel("받는 분")).toHaveValue("김철수");
  await expect(dlg.getByLabel("여행지")).toHaveValue("후쿠오카");
  await expect(dlg.getByLabel("인원")).toHaveValue("4");

  await dlg.getByLabel("견적 제목 (상품명)").fill("후쿠오카 골프 2박 3일");
  await dlg.getByLabel("1번 단가").fill("35만");
  await dlg.getByLabel("1번 수량").fill("4");
  await dlg.getByLabel("2번 내용").fill("2인 1실 2박");
  await dlg.getByLabel("2번 단가").fill("120,000");
  await dlg.getByLabel("2번 수량").fill("4");
  await dlg.getByRole("button", { name: "+ 할인" }).click();
  await dlg.getByLabel("3번 단가").fill("-2만");
  await expect(dlg.getByLabel("1번 금액")).toHaveText("1,400,000원");
  const sum = dlg.getByRole("status", { name: "견적 합계" });
  await expect(sum).toContainText("합계 1,860,000원");
  await expect(sum).toContainText("1인 465,000원");
  await dlg.getByLabel("포함 (한 줄에 하나)", { exact: true }).fill("왕복 항공권\n호텔 2박");

  // 저장 → 새로 → 불러오기
  await dlg.getByRole("button", { name: "저장" }).click();
  await expect(dlg).toContainText("저장했습니다");
  await dlg.getByRole("button", { name: "새로" }).click();
  await expect(dlg.getByLabel("견적 제목 (상품명)")).toHaveValue("");
  await dlg.getByText(/저장한 수기 견적서 1장/).click();
  await dlg.getByRole("list", { name: "저장한 수기 견적서" }).getByRole("button", { name: /후쿠오카 골프 2박 3일/ }).first().click();
  await expect(sum).toContainText("합계 1,860,000원");

  // 인쇄 — 회사 견적서 양식
  await dlg.getByRole("button", { name: "견적서 인쇄 (PDF)" }).click();
  const doc = page.locator('.print-root[data-doc="manual-quote"]');
  await expect(doc).toContainText("견적서");
  await expect(doc).toContainText("김철수 귀하");
  await expect(doc).toContainText("1,860,000원");
  await expect(doc).toContainText("465,000원");
  await expect(doc).toContainText("호텔 2박");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(doc).toHaveCount(0);
});
