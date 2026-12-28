import { expect, test } from "@playwright/test";
import { mockAi } from "./mocks";

// 입력 화면 개편 — 홈, 붙여넣어 시작(한 칸), 상품 유형 칩, 지난번 조건, 목적별 상단 메뉴

test("홈: 코스를 만들기 전엔 빠른 시작·오늘 할 일·최근 저장 일정이 보이고, 추천·할 일은 비어 있다", async ({ page }) => {
  await mockAi(page);
  await page.route("**/api/inquiry", (r) =>
    r.fulfill({ json: { inquiries: [{ id: "q1", at: "2026-12-01T00:00:00.000Z", done: false, name: "김고객", contact: "010", destination: "다낭", departure: "", nights: 3, travelers: 4, budget: 0, style: "unsure", requests: "" }] } }),
  );
  await page.goto("/");
  const home = page.getByRole("region", { name: "홈" });
  await expect(home.getByRole("heading", { name: "무엇을 만들까요?" })).toBeVisible();
  await expect(home.getByRole("list", { name: "오늘 할 일" })).toContainText("새 웹 견적 요청 1건");
  await expect(home).toContainText("아직 저장한 일정이 없습니다");
  // 빈 결과 카드 대신 홈 — 경고(지금 할 일)는 코스를 만든 뒤에만
  await expect(page.getByText("아직 생성된 일정이 없습니다")).toHaveCount(0);
  await expect(page.getByText("지금 할 일", { exact: true })).toHaveCount(0);

  // 빠른 시작 → 수기 견적서
  await home.getByRole("button", { name: /견적서 직접 쓰기/ }).click();
  await expect(page.getByRole("dialog", { name: "수기 견적서" })).toBeVisible();
  await page.getByRole("dialog", { name: "수기 견적서" }).getByRole("button", { name: "닫기" }).first().click();

  // 「코스 + 견적 만들기」 → 여행지 칸으로
  await home.getByRole("button", { name: /코스 \+ 견적 만들기/ }).click();
  await expect(page.getByLabel("여행지", { exact: true })).toBeFocused();
});

test("붙여넣어 시작: 한 줄 요청은 입력칸을 채우고, 여러 줄 일정표는 업체 코스로 넣는다", async ({ page }) => {
  await mockAi(page);
  await page.route("**/api/parse-request", (r) =>
    r.fulfill({
      json: {
        result: { destination: "다낭, 베트남", days: 5, nights: 3, travelers: 6, departureDate: "", originCity: "", packageType: "unknown", tripScope: "unknown", travelType: "unknown", targetMarginRate: 0, themes: [], notes: "" },
      },
    }),
  );
  await page.goto("/");
  const box = page.getByRole("region", { name: "빠른 시작" });
  const paste = box.getByRole("textbox", { name: "붙여넣기" });

  await paste.fill("다낭 3박5일 6명");
  await box.getByRole("button", { name: "한 줄 요청으로 읽기" }).click();
  await expect(box.getByRole("status")).toContainText("여행지, 일수, 숙박, 인원");
  await expect(page.getByLabel("여행지", { exact: true })).toHaveValue("다낭, 베트남");
  await expect(page.locator("#travelers")).toHaveValue("6");

  await paste.fill("DAY 1 인천 출발 - 다낭 도착\nDAY 2 바나힐 - 골든브릿지\nDAY 3 호이안 올드타운");
  await expect(box.getByRole("button", { name: "업체 일정표로 읽기" })).toBeVisible();
  await box.getByRole("button", { name: "업체 일정표로 읽기" }).click();
  await expect(page.getByRole("radio", { name: /업체 코스·견적/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#courseText")).toHaveValue(/DAY 2 바나힐/);
});

test("상품 유형 칩 하나로 운영 방식·등급·고객 유형이 바뀌고, 자세한 건 「조건 바꾸기」에 있다", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  const chips = page.getByRole("radiogroup", { name: "상품 유형" });
  await chips.getByRole("radio", { name: "효도 관광" }).click();
  await expect(chips.getByRole("radio", { name: "효도 관광" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("해외 · 풀패키지 · 프리미엄 · 시니어")).toBeVisible();

  // 운영 방식·등급은 접혀 있다가 「조건 바꾸기」로 연다
  await expect(page.getByRole("radiogroup", { name: "운영 방식" })).toBeHidden();
  await page.getByRole("button", { name: /조건 바꾸기/ }).click();
  await expect(page.getByRole("radiogroup", { name: "운영 방식" }).getByRole("radio", { name: /풀패키지/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radiogroup", { name: "상품 등급" }).getByRole("radio", { name: /^프리미엄/ })).toHaveAttribute("aria-checked", "true");

  // 자세한 칸에서 등급을 바꾸면 칩은 꺼진다 (같은 칩이 없음)
  await page.getByRole("radiogroup", { name: "상품 등급" }).getByRole("radio", { name: /^실속/ }).click();
  await expect(chips.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("지난번과 같은 조건: 코스를 만들 때 쓴 조건을 남겨 두었다가 버튼 하나로 다시 채운다", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  await page.getByLabel("여행지", { exact: true }).fill("후쿠오카, 일본");
  await page.getByRole("radiogroup", { name: "상품 유형" }).getByRole("radio", { name: "세미패키지" }).click();
  await page.getByRole("button", { name: "코스만" }).click();
  await expect(page.locator("#day-1")).toBeVisible();

  // 새 견적: 초기화 → 「지난번과 같은 조건」
  await page.getByRole("button", { name: "초기화" }).click();
  await page.getByRole("alertdialog", { name: "초기화 확인" }).getByRole("button", { name: /초기화/ }).click();
  await expect(page.getByLabel("여행지", { exact: true })).toHaveValue("");
  await page.reload();
  const again = page.getByRole("button", { name: /지난번과 같은 조건/ });
  await expect(again).toContainText("후쿠오카, 일본");
  await again.click();
  await expect(page.getByLabel("여행지", { exact: true })).toHaveValue("후쿠오카, 일본");
  await expect(again).toBeHidden();
});

test("상단 메뉴는 목적별로 — 새로 만들기 / 자료 / 더보기", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "새로 만들기" }).click();
  for (const name of ["근교 투어", "수기 견적서", "고객 코스 만들기"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "자료" }).click();
  for (const name of ["가이드 해설집", "지식 창고", "요금표", "이력·백업"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
});
