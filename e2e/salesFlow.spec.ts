import { expect, test } from "@playwright/test";
import { mockAi } from "./mocks";

// 3단계 — 견적 진행 보드, 수기 견적서 버전 기록, 상품 템플릿, 고객 링크 「이 견적으로 확정」

const booking = (id: string, name: string, status: string, patch: Record<string, unknown> = {}) => ({
  id,
  customerName: name,
  phone: "",
  email: "",
  destination: "다낭",
  departureDate: "2027-03-10",
  nights: 3,
  days: 5,
  travelers: 4,
  currency: "KRW",
  totalPrice: 4000000,
  depositAmount: 0,
  depositDue: "",
  balanceDue: "",
  paidAmount: 0,
  status,
  planName: "",
  memo: "",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  owner: "김직원",
  ownerId: "",
  history: [],
  ...patch,
});

test("예약 관리 「보드」: 단계별 칸으로 보고, 카드의 단계를 바꾸면 그 칸으로 옮겨지고 이력이 남는다", async ({ page }) => {
  await mockAi(page);
  await page.addInitScript(
    (list) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("semitour-planner:bookings:v1", JSON.stringify(list));
    },
    [booking("b-e2e-aaaa1", "김고객", "quoted"), booking("b-e2e-bbbb2", "이고객", "inquiry"), booking("b-e2e-cccc3", "박고객", "paid")],
  );
  await page.goto("/");
  await page.getByRole("button", { name: "예약 관리", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "예약 관리" });
  await dlg.getByRole("radiogroup", { name: "보기" }).getByRole("radio", { name: "보드" }).click();
  const board = dlg.getByRole("list", { name: "견적 진행 보드" });
  await expect(board.getByRole("listitem", { name: "견적 발송 1건" })).toContainText("김고객");
  await expect(board.getByRole("listitem", { name: "문의 1건" })).toContainText("이고객");

  await board.getByRole("combobox", { name: "김고객 단계" }).selectOption("contracted");
  await expect(dlg.getByRole("status").filter({ hasText: "김고객 —" })).toContainText("김고객 — 견적 발송 → 계약");
  await expect(board.getByRole("listitem", { name: "계약 1건" })).toContainText("김고객");
  await expect(board.getByRole("listitem", { name: "견적 발송 0건" })).not.toContainText("김고객");

  // 보기를 기억한다
  await page.reload();
  await page.getByRole("button", { name: "예약 관리", exact: true }).click();
  await expect(dlg.getByRole("list", { name: "견적 진행 보드" })).toBeVisible();
  // 카드를 누르면 편집, 이력에 단계 변경
  await dlg.getByRole("button", { name: /김고객/ }).first().click();
  await expect(dlg.getByRole("region", { name: "예약 편집" })).toContainText("상태: 견적 발송 → 계약");
});

test("수기 견적서 버전 기록: 저장할 때마다 1차·2차, 바뀐 점·고객 안내 글, 예전 버전으로 되돌리기", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockAi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "새로 만들기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await dlg.getByLabel("받는 분", { exact: true }).fill("박고객");
  // 새 견적에는 항공권 한 줄이 들어 있다
  await dlg.getByLabel("1번 단가").fill("300000");
  await dlg.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dlg.getByText(/버전 기록 1개/)).toBeVisible();

  await dlg.getByLabel("1번 단가").fill("280000");
  await dlg.getByRole("button", { name: "저장", exact: true }).click();
  await dlg.getByText(/버전 기록 2개/).click();
  const versions = dlg.getByRole("list", { name: "수기 견적서 버전" });
  await expect(versions.getByRole("listitem")).toHaveCount(2);
  await expect(dlg.getByRole("list", { name: "바뀐 점" })).toContainText("항공권 단가·수량 300,000원×1 → 280,000원×1");
  await dlg.getByRole("button", { name: "고객 변경 안내 글 복사" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("박고객 고객님, 견적 1차 → 2차");

  // 같은 내용으로 다시 저장하면 버전이 늘지 않는다
  await dlg.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dlg.getByText(/버전 기록 2개/)).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await versions.getByRole("button", { name: "1차로 되돌리기" }).click();
  await expect(dlg.getByLabel("1번 단가")).toHaveValue(/300,000|300000/);
});

test("상품 템플릿: 수기 견적 템플릿을 한곳에서 보고 「이 상품으로 시작」·이름 바꾸기·지우기", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "새로 만들기" }).click();
  await page.getByRole("button", { name: "수기 견적서" }).click();
  const dlg = page.getByRole("dialog", { name: "수기 견적서" });
  await dlg.getByLabel("여행지", { exact: true }).fill("후쿠오카");
  await dlg.getByLabel("1번 단가").fill("350000");
  page.once("dialog", (d) => void d.accept("후쿠오카 골프 기본"));
  await dlg.getByRole("button", { name: "템플릿으로 저장" }).click();
  await expect(dlg.getByRole("status", { name: "알림" })).toContainText("템플릿 「후쿠오카 골프 기본」");
  await dlg.getByRole("button", { name: "닫기" }).first().click();

  await page.getByRole("button", { name: "자료" }).click();
  await page.getByRole("button", { name: "상품 템플릿", exact: true }).click();
  const pt = page.getByRole("dialog", { name: "상품 템플릿" });
  const list = pt.getByRole("list", { name: "수기 견적 템플릿" });
  await expect(list).toContainText("후쿠오카 골프 기본");
  await expect(list).toContainText("합계 350,000원");

  page.once("dialog", (d) => void d.accept("후쿠오카 골프 2박"));
  await list.getByRole("button", { name: "후쿠오카 골프 기본 이름 바꾸기" }).click();
  await expect(list).toContainText("후쿠오카 골프 2박");

  // 수기 견적서에 저장 안 한 내용이 있으면 바꿀지 묻는다
  page.once("dialog", (d) => void d.accept());
  await list.getByRole("button", { name: "이 상품으로 시작" }).click();
  await expect(pt).toBeHidden();
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole("status", { name: "알림" })).toContainText("템플릿 「후쿠오카 골프 2박」으로 새 견적");
  await expect(dlg.getByLabel("1번 단가")).toHaveValue(/350,000|350000/);
});

test("고객 링크: 예약에 연결된 견적이면 「이 견적으로 확정」(동의 체크) — 예약 요청과 고를 수 있다", async ({ page }) => {
  const res = await page.request.post("/api/share", {
    data: {
      itinerary: {
        title: "다낭 3박5일 가족여행",
        destination: "다낭",
        period: "2027.03.10 (3박 5일)",
        travelers: 4,
        priceLine: "1인 1,000,000원",
        days: [{ day: 1, date: "", theme: "다낭 도착", hotel: "", meals: "", items: [{ time: "10:00", name: "미케 비치", kind: "sight", note: "" }] }],
        included: ["숙박"],
        excluded: [],
        notices: [],
        company: { name: "스케치북트래블", phone: "", email: "" },
        updatedAt: "2026-12-28",
        bookable: true,
        bookingId: "b-e2e-confirm1",
      },
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { path } = (await res.json()) as { path: string };
  let sent: Record<string, unknown> | null = null;
  await page.route("**/api/share/*/confirm", async (r) => {
    sent = r.request().postDataJSON() as Record<string, unknown>;
    await r.fulfill({ json: { ok: true } });
  });
  await page.goto(path);
  const pick = page.getByRole("radiogroup", { name: /이 견적으로 확정/ });
  await expect(pick.getByRole("radio", { name: "이 견적으로 확정" })).toHaveAttribute("aria-checked", "true");
  const form = page.getByRole("region", { name: "이 견적으로 확정" });
  await form.getByLabel("이름 *").fill("김고객");
  await form.getByLabel(/연락처/).fill("010-1234-5678");
  const send = form.getByRole("button", { name: "이 견적으로 확정하기" });
  await expect(send).toBeDisabled();
  await form.getByLabel(/취소 규정을 확인했습니다/).check();
  await send.click();
  await expect(page.getByText("확정을 받았습니다")).toBeVisible();
  expect(sent).toMatchObject({ name: "김고객", agree: true, travelers: 4 });

  // 문의·예약 요청으로 바꿀 수도 있다
  await page.reload();
  await page.getByRole("radio", { name: "문의·예약 요청" }).click();
  await expect(page.getByRole("region", { name: "이 일정으로 예약 요청" })).toBeVisible();
});
