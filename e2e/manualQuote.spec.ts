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
  await page.getByRole("button", { name: "새로 만들기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await expect(dlg).toBeVisible();
  return dlg;
};

test("수기 견적서: 일정·호텔·비용을 직접 적으면 합계·1인 요금, 저장·불러오기, 회사 양식으로 인쇄", async ({ page }) => {
  const dlg = await openManual(page);
  // 지금 입력의 고객·여행지·인원·일수로 시작 — 3일 일정, 2박·2실 호텔 한 줄
  await expect(dlg.getByLabel("받는 분", { exact: true })).toHaveValue("김철수");
  await expect(dlg.getByLabel("여행지")).toHaveValue("후쿠오카");
  await expect(dlg.getByLabel("인원", { exact: true })).toHaveValue("4");
  await expect(dlg.getByRole("listitem", { name: /^DAY \d$/ })).toHaveCount(3);
  await expect(dlg.getByLabel("호텔 1 박수")).toHaveValue("2");
  await expect(dlg.getByLabel("호텔 1 객실 수")).toHaveValue("2");

  await dlg.getByLabel("견적 제목 (상품명)").fill("후쿠오카 골프 2박 3일");
  // 일정 — 날짜별 세부 코스 (구분·시간·장소·설명·교통편), 식사·숙박
  await dlg.getByLabel("DAY 1 지역·제목").fill("인천 → 후쿠오카");
  await dlg.getByRole("button", { name: "DAY 1에 항공 추가" }).click();
  await dlg.getByLabel("DAY 1 1번 시간").fill("09:00");
  await dlg.getByLabel("DAY 1 1번 장소").fill("인천공항 출발");
  await dlg.getByLabel("DAY 1 1번 교통편").fill("KE787");
  await dlg.getByRole("button", { name: "DAY 1에 관광지 추가" }).click();
  await dlg.getByLabel("DAY 1 2번 시간").fill("13:00");
  // 꼭 가볼 곳 자동 완성 — 이름을 고르면 설명이 한 줄 들어간다
  await dlg.getByLabel("DAY 1 2번 장소").fill("다자이후 텐만구");
  await expect(dlg.getByLabel("DAY 1 2번 설명")).toHaveValue(/학문의 신/);
  await expect(dlg.getByLabel("DAY 1 2번 교통편")).toHaveValue("전용차량");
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
  await dlg.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dlg).toContainText("저장했습니다");
  await dlg.getByRole("button", { name: "새로" }).click();
  await expect(dlg.getByLabel("견적 제목 (상품명)")).toHaveValue("");
  // 위쪽 「불러오기」 버튼 — 저장한 견적 목록이 펼쳐진다
  await dlg.getByRole("button", { name: "불러오기 (1)" }).click();
  await expect(dlg.getByRole("region", { name: "수기 견적서 불러오기" })).toBeInViewport();
  const panel = dlg.getByRole("region", { name: "수기 견적서 불러오기" });
  await expect(panel).toContainText("저장한 수기 견적서 1장");
  await panel.getByLabel("수기 견적서 찾기").fill("없는 이름");
  await expect(panel.getByRole("list", { name: "저장한 수기 견적서" }).getByRole("listitem")).toHaveCount(0);
  await panel.getByLabel("수기 견적서 찾기").fill("김철수");
  await panel.getByRole("list", { name: "저장한 수기 견적서" }).getByRole("button", { name: /후쿠오카 골프 2박 3일/ }).first().click();
  await expect(panel).toBeHidden();
  await expect(sum).toContainText("합계 1,860,000원");
  await expect(dlg.getByLabel("DAY 1 2번 장소")).toHaveValue("다자이후 텐만구");

  // 인쇄 — 회사 견적서 양식 (일정·호텔·내역)
  await dlg.getByRole("button", { name: "견적서 인쇄 (PDF)" }).click();
  const doc = page.locator('.print-root[data-doc="manual-quote"]');
  await expect(doc).toContainText("김철수 귀하");
  await expect(doc).toContainText("1,860,000원");
  await expect(doc).toContainText("465,000원");
  // 하루 한 줄 일정표 — 일자 | 지역 | 세부 일정(시간·장소·교통편) | 식사
  await expect(doc.locator("th", { hasText: "세부 일정" })).toHaveCount(1);
  await expect(doc).toContainText("제1일");
  await expect(doc).toContainText("KE787");
  await expect(doc).toContainText("다자이후 텐만구");
  await expect(doc).toContainText("중: 현지식");
  await expect(doc).toContainText("HOTEL: 하카타 그린 호텔");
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

test("수기 견적서: 업체 일정표 글을 붙여 넣으면 날짜별 코스로 나누고, 출발일로 날짜·기간이 맞춰진다", async ({ page }) => {
  const dlg = await openManual(page);
  await dlg.getByLabel("출발일").fill("2027-01-09");
  await expect(dlg.getByLabel("여행 기간")).toHaveValue(/2027\.01\.09~01\.11 \(2박 3일\)/);
  await dlg.getByRole("button", { name: "업체 일정표 붙여넣기" }).click();
  await dlg
    .getByLabel("업체 일정표 글")
    .fill(["DAY 1 인천 → 후쿠오카", "09:00 인천공항 출발 (KE787)", "다자이후 텐만구 - 학문의 신 (전용차량)", "중식: 현지식 / 석식: 호텔식", "호텔: 하카타 그린 호텔", "제2일 유후인", "유후인 마을 산책", "제3일 후쿠오카 → 인천", "후쿠오카 공항 출발", "제4일 예비일"].join("\n"));
  page.once("dialog", (d) => void d.accept());
  await dlg.getByRole("button", { name: "날짜별로 나누기" }).click();
  await expect(dlg.getByRole("listitem", { name: /^DAY \d$/ })).toHaveCount(4);
  await expect(dlg.getByLabel("DAY 1 1번 시간")).toHaveValue("09:00");
  await expect(dlg.getByLabel("DAY 1 1번 교통편")).toHaveValue("KE787");
  await expect(dlg.getByLabel("DAY 1 2번 설명")).toHaveValue("학문의 신");
  await expect(dlg.getByLabel("DAY 1 석식")).toHaveValue("호텔식");
  await expect(dlg.getByLabel("DAY 1 숙박")).toHaveValue("하카타 그린 호텔");
  await expect(dlg.getByLabel("DAY 2 지역·제목")).toHaveValue("유후인");
  // 4일이 되었으니 기간도 3박 4일, DAY 옆에 날짜
  await expect(dlg.getByLabel("여행 기간")).toHaveValue(/2027\.01\.09~01\.12 \(3박 4일\)/);
  await expect(dlg.getByRole("listitem", { name: "DAY 2" })).toContainText("1/10(일)");
  // 하루 빼면 다시 2박 3일
  await dlg.getByRole("button", { name: "DAY 4 빼기" }).click();
  await expect(dlg.getByLabel("여행 기간")).toHaveValue(/2박 3일/);
});

test("수기 견적서: 원가·외화·인원별 요금표, 내부 검토서, 템플릿, 고객 링크·예약 등록", async ({ page }) => {
  let shared: unknown = null;
  let booked: Record<string, unknown> | null = null;
  await page.route("**/api/share", async (route) => {
    shared = route.request().postDataJSON();
    await route.fulfill({ json: { id: "abcdefghij1234567890", path: "/t/abcdefghij1234567890" } });
  });
  await page.route("**/api/bookings", async (route) => {
    if (route.request().method() === "PUT") booked = (route.request().postDataJSON() as { booking: Record<string, unknown> }).booking;
    await route.fulfill({ json: route.request().method() === "PUT" ? { booking: booked } : { bookings: booked ? [booked] : [] } });
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const dlg = await openManual(page);
  await dlg.getByLabel("견적 제목 (상품명)").fill("후쿠오카 단체");
  await dlg.getByLabel("받는 분 연락처").fill("010-1234-5678");
  await dlg.getByLabel("호텔 1 1실 1박 요금").fill("10만");
  await dlg.getByLabel("1번 단가").fill("30만");
  await dlg.getByLabel("1번 수량").fill("4");

  // 원가·마진
  await dlg.getByLabel("원가·마진 (내부)").check();
  await dlg.getByLabel("1번 원가").fill("25만");
  await dlg.getByLabel("호텔 1 원가").fill("8만");
  const sum = dlg.getByRole("status", { name: "견적 합계" });
  await expect(sum).toContainText("합계 1,600,000원");
  await expect(sum).toContainText("원가 1,320,000원 · 마진 280,000원 (17.5%)");

  // 외화 — 엔화 입장료, 환율을 넣어야 금액에 들어간다
  await dlg.getByLabel("외화 단가").check();
  await dlg.getByRole("button", { name: "+ 입장료" }).click();
  await dlg.getByLabel("2번 통화").selectOption("JPY");
  await dlg.getByLabel("2번 단가").fill("1000");
  await dlg.getByLabel("2번 수량").fill("4");
  await expect(dlg.getByRole("alert")).toContainText("JPY 환율을 넣어야");
  await dlg.getByLabel("JPY 환율").fill("9.5");
  await expect(dlg.getByLabel("2번 금액")).toHaveText("38,000원");
  await expect(sum).toContainText("합계 1,638,000원");
  await expect(sum).toContainText("원가 빈 줄 1개");

  // 인원별 요금표 · 아동 · 싱글 차지
  await dlg.getByLabel("인원별 요금표 인원").fill("4, 8");
  const tiers = dlg.getByRole("table", { name: "인원별 1인 요금" });
  await expect(tiers).toContainText("8명");
  await expect(tiers).toContainText("409,500원");
  await dlg.getByLabel("싱글 차지").fill("15만");

  // 내부 검토서 인쇄 — 원가·마진
  await dlg.getByRole("button", { name: "내부 검토서 인쇄" }).click();
  const review = page.locator('.print-root[data-doc="manual-quote-review"]');
  await expect(review).toContainText("사내용");
  await expect(review).toContainText("318,000원");
  await expect(review).toContainText("원가를 안 적은 줄 1개");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  // 고객 견적서에는 원가가 없고 싱글 차지·인원별 요금·환율이 있다
  await dlg.getByRole("button", { name: "견적서 인쇄 (PDF)" }).click();
  const doc = page.locator('.print-root[data-doc="manual-quote"]');
  await expect(doc).toContainText("싱글 차지(1인 1실) 150,000원 추가");
  await expect(doc).toContainText("인원별 1인 요금");
  await expect(doc).toContainText("1 JPY = 9.5원");
  await expect(doc).not.toContainText("1,320,000");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  // 고객 링크 — 공유 형식으로 보내고 주소를 복사
  await dlg.getByRole("button", { name: "고객 링크 만들기" }).click();
  await expect(dlg.getByRole("status", { name: "알림" })).toContainText("/t/abcdefghij1234567890");
  expect(JSON.stringify(shared)).toContain("1인 409,500원");
  expect(JSON.stringify(shared)).not.toContain("250000");
  await expect(dlg.getByRole("button", { name: "고객 링크 고치기" })).toBeVisible();

  // 예약 관리에 등록 — 견적 발송, 연락처·금액
  await dlg.getByRole("button", { name: "예약 관리에 등록" }).click();
  await expect(dlg.getByRole("status", { name: "알림" })).toContainText("예약 관리에 「견적 발송」으로 등록했습니다");
  expect(booked).toMatchObject({ customerName: "김철수", phone: "010-1234-5678", totalPrice: 1_638_000, travelers: 4, status: "quoted" });
  await expect(dlg.getByRole("button", { name: "예약 금액 고치기" })).toBeVisible();

  // 템플릿으로 저장 → 템플릿으로 새 견적 (고객은 지금 입력, 일정·금액은 그대로)
  page.once("dialog", (d) => void d.accept("후쿠오카 단체 기본"));
  await dlg.getByRole("button", { name: "템플릿으로 저장" }).click();
  await expect(dlg.getByRole("status", { name: "알림" })).toContainText("템플릿 「후쿠오카 단체 기본」을 저장했습니다");
  await dlg.getByText(/^템플릿 1개/).click();
  await dlg.getByRole("list", { name: "템플릿" }).getByRole("button", { name: /후쿠오카 단체 기본.*이 템플릿으로 새 견적/ }).click();
  await expect(dlg.getByLabel("견적 제목 (상품명)")).toHaveValue("후쿠오카 단체 기본");
  await expect(dlg.getByLabel("받는 분 연락처")).toHaveValue("");
  await expect(sum).toContainText("합계 1,638,000원");
  await expect(dlg.getByRole("button", { name: "고객 링크 만들기" })).toBeVisible();
});

test("웹 견적 요청에서 「수기 견적 시작」 — 고객·연락처·여행지가 채워진 수기 견적서", async ({ page }) => {
  await mockAi(page);
  await page.route("**/api/inquiry**", (route) =>
    route.fulfill({ json: { inquiries: [{ id: "q1", at: "2027-01-01T00:00:00.000Z", done: false, name: "박민수", contact: "010-9999-0000", destination: "오사카", departure: "2027-03-02", nights: 3, travelers: 6, budget: 900000, style: "semi", requests: "온천 꼭" }] } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /예약 관리/ }).click();
  const start = page.getByRole("button", { name: "수기 견적 시작" });
  await start.click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByLabel("받는 분", { exact: true })).toHaveValue("박민수");
  await expect(dlg.getByLabel("받는 분 연락처")).toHaveValue("010-9999-0000");
  await expect(dlg.getByLabel("여행지")).toHaveValue("오사카");
  await expect(dlg.getByLabel("인원", { exact: true })).toHaveValue("6");
  await expect(dlg.getByLabel("출발일")).toHaveValue("2027-03-02");
  await expect(dlg.getByRole("listitem", { name: /^DAY \d$/ })).toHaveCount(4);
  await expect(dlg.getByLabel("안내 (선택)")).toHaveValue(/온천 꼭/);
});

test("수기 견적서 불러오기: 저장한 게 없으면 안내가 보이고, 「저장·불러오기」 창에서도 수기 견적서 목록을 연다", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "새로 만들기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  // 아래쪽 버튼 줄의 「불러오기」 — 스크롤을 내려 둔 상태에서도 목록이 화면에 보인다
  await dlg.getByRole("button", { name: "불러오기", exact: true }).last().click();
  await expect(dlg.getByRole("region", { name: "수기 견적서 불러오기" })).toBeInViewport();
  await expect(dlg.getByRole("region", { name: "수기 견적서 불러오기" })).toContainText("아직 저장한 수기 견적서가 없습니다");
  await dlg.getByLabel("받는 분", { exact: true }).fill("최고객");
  await dlg.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dlg.getByRole("button", { name: "불러오기 (1)" })).toBeVisible();
  await dlg.getByRole("button", { name: "닫기" }).first().click();

  await page.getByRole("button", { name: "저장·불러오기" }).click();
  await page.getByRole("button", { name: "수기 견적서 불러오기" }).click();
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole("region", { name: "수기 견적서 불러오기" }).getByRole("list", { name: "저장한 수기 견적서" })).toContainText("최고객");
});
