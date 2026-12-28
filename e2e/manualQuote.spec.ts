import { expect, test } from "@playwright/test";
import { mockAi } from "./mocks";

test.beforeEach(async ({ page }) => {
  await mockAi(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("semitour-planner:welcomeSeen", "1");
    localStorage.setItem("semitour-planner:input:v1", JSON.stringify({ destination: "후쿠오카", days: 3, nights: 2, travelers: 4, customerName: "김철수" }));
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => void ((window as unknown as { __printed: number }).__printed += 1);
  });
});

const openManual = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "더보기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await expect(dlg).toBeVisible();
  return dlg;
};

test("수기 견적서: 일정·호텔·비용을 직접 적으면 합계·1인 요금, 저장·불러오기, 회사 양식으로 인쇄", async ({ page }) => {
  const dlg = await openManual(page);
  // 지금 입력의 고객·여행지·인원·일수로 시작 — 3일 일정, 2박·2실 호텔 한 줄
  await expect(dlg.getByLabel("받는 분")).toHaveValue("김철수");
  await expect(dlg.getByLabel("여행지")).toHaveValue("후쿠오카");
  await expect(dlg.getByLabel("인원")).toHaveValue("4");
  await expect(dlg.getByRole("listitem", { name: /^DAY \d$/ })).toHaveCount(3);
  await expect(dlg.getByLabel("호텔 1 박수")).toHaveValue("2");
  await expect(dlg.getByLabel("호텔 1 객실 수")).toHaveValue("2");

  await dlg.getByLabel("견적 제목 (상품명)").fill("후쿠오카 골프 2박 3일");
  // 일정
  await dlg.getByLabel("DAY 1 지역·제목").fill("인천 → 후쿠오카");
  await dlg.getByLabel("DAY 1 일정").fill("후쿠오카 공항 도착\n다자이후 텐만구");
  await dlg.getByLabel("DAY 1 중식").fill("현지식");
  await dlg.getByLabel("DAY 1 숙박").fill("하카타 그린 호텔");
  await dlg.getByLabel("DAY 2 숙박").fill("하카타 그린 호텔");
  await dlg.getByLabel("DAY 3 지역·제목").fill("후쿠오카 → 인천");
  // 호텔 — 일정의 숙박으로 채우기 (2박), 1실 1박 요금
  await dlg.getByRole("button", { name: "일정의 숙박으로 채우기" }).click();
  await expect(dlg.getByLabel("호텔 1 이름")).toHaveValue("하카타 그린 호텔");
  await expect(dlg.getByLabel("호텔 1 박수")).toHaveValue("2");
  await dlg.getByLabel("호텔 1 1실 1박 요금").fill("12만");
  await expect(dlg.getByLabel("호텔 1 금액")).toHaveText("480,000원");
  // 비용 항목
  await dlg.getByLabel("1번 단가").fill("35만");
  await dlg.getByLabel("1번 수량").fill("4");
  await dlg.getByRole("button", { name: "+ 할인" }).click();
  await dlg.getByLabel("2번 단가").fill("-2만");
  await expect(dlg.getByLabel("1번 금액")).toHaveText("1,400,000원");
  const sum = dlg.getByRole("status", { name: "견적 합계" });
  await expect(sum).toContainText("호텔 480,000원 + 비용 1,380,000원");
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
  await expect(dlg.getByLabel("DAY 1 일정")).toHaveValue("후쿠오카 공항 도착\n다자이후 텐만구");

  // 인쇄 — 회사 견적서 양식 (일정·호텔·내역)
  await dlg.getByRole("button", { name: "견적서 인쇄 (PDF)" }).click();
  const doc = page.locator('.print-root[data-doc="manual-quote"]');
  await expect(doc).toContainText("김철수 귀하");
  await expect(doc).toContainText("1,860,000원");
  await expect(doc).toContainText("465,000원");
  await expect(doc).toContainText("DAY 1");
  await expect(doc).toContainText("다자이후 텐만구");
  await expect(doc).toContainText("중 현지식");
  await expect(doc).toContainText("하카타 그린 호텔");
  await expect(doc).toContainText("120,000원");
  await expect(doc).toContainText("호텔 2박");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(doc).toHaveCount(0);
});

test("수기 견적서: 항목 없이 전체 금액(총액·1인 요금)만 적어 견적서를 낸다", async ({ page }) => {
  const dlg = await openManual(page);
  await dlg.getByLabel("1번 단가").fill("35만");
  await dlg.getByRole("radiogroup", { name: "금액 내는 방법" }).getByRole("radio", { name: "전체 금액만" }).click();
  await expect(dlg.getByLabel("1번 단가")).toHaveCount(0);
  const sum = dlg.getByRole("status", { name: "견적 합계" });
  await expect(sum).toContainText("총 금액 0원");
  await dlg.getByLabel("전체 금액", { exact: true }).fill("189만");
  await expect(sum).toContainText("총 금액 1,890,000원");
  await expect(sum).toContainText("1인 472,500원");
  await dlg.getByRole("radiogroup", { name: "적는 금액" }).getByRole("radio", { name: "1인 요금" }).click();
  await dlg.getByLabel("1인 요금 금액").fill("45만");
  await expect(sum).toContainText("총 금액 1,800,000원");
  await expect(sum).toContainText("1인 450,000원");

  await dlg.getByRole("button", { name: "견적서 인쇄 (PDF)" }).click();
  const doc = page.locator('.print-root[data-doc="manual-quote"]');
  await expect(doc).toContainText("총 금액 (4명)");
  await expect(doc).toContainText("1,800,000원");
  await expect(doc).not.toContainText("견적 내역");
  await expect(doc).not.toContainText("350,000원");

  // 다시 항목별로 바꾸면 적어 둔 항목이 그대로 남아 있다
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await dlg.getByRole("radiogroup", { name: "금액 내는 방법" }).getByRole("radio", { name: "호텔·비용 항목별로" }).click();
  await expect(dlg.getByLabel("1번 단가")).toHaveValue("350,000");
});
