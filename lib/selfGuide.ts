/**
 * 셀프 코스(자유여행·항공+호텔·배낭) 안내 — 장소 사이 이동 방법, 교통패스 추천, 묵기 좋은 구역 (AI 없음).
 * 시간·요금은 어림값이라 화면에 "출발 전 확인"을 붙인다.
 */
import { km } from "@/lib/courseEngine/time";
import type { DayPlan, ItineraryItem } from "@/types";

const hasXY = (i: Pick<ItineraryItem, "lat" | "lng">) => typeof i.lat === "number" && typeof i.lng === "number";

export interface LegHint {
  mode: "walk" | "transit" | "car";
  text: string;
  link: string;
}

/** 구글 지도 길찾기 (대중교통·도보) — 좌표가 있으면 좌표로 */
export function directionsLink(a: Pick<ItineraryItem, "name" | "lat" | "lng">, b: Pick<ItineraryItem, "name" | "lat" | "lng">, mode: "transit" | "walking" | "driving"): string {
  const at = (x: typeof a) => (hasXY(x) ? `${x.lat},${x.lng}` : x.name);
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(at(a))}&destination=${encodeURIComponent(at(b))}&travelmode=${mode}`;
}

/**
 * 다음 장소까지 — 1.2km 안이면 도보(4.5km/h), 아니면 대중교통(지하철·버스, 평균 18km/h + 대기 8분).
 * guided(패키지·세미·가이드 투어 날)면 전용차량 시간(코스 엔진 값)으로.
 */
export function legHint(a: ItineraryItem, b: ItineraryItem, guided = false): LegHint {
  if (guided) {
    const m = a.travelMinutesToNext ?? (hasXY(a) && hasXY(b) ? Math.round((km({ lat: a.lat!, lng: a.lng! }, { lat: b.lat!, lng: b.lng! }) * 1.3 / 30) * 60 + 5) : 0);
    return { mode: "car", text: m <= 5 ? "바로 옆 (도보)" : `전용차량 약 ${m}분`, link: directionsLink(a, b, "driving") };
  }
  if (hasXY(a) && hasXY(b)) {
    const d = km({ lat: a.lat!, lng: a.lng! }, { lat: b.lat!, lng: b.lng! }) * 1.3;
    if (d < 1.2) return { mode: "walk", text: `도보 약 ${Math.max(3, Math.round((d / 4.5) * 60))}분`, link: directionsLink(a, b, "walking") };
    return { mode: "transit", text: `대중교통 약 ${Math.round((d / 18) * 60 + 8)}분 (지하철·버스 · 택시면 약 ${Math.round((d / 25) * 60 + 5)}분)`, link: directionsLink(a, b, "transit") };
  }
  const m = a.travelMinutesToNext ?? 0;
  return { mode: m <= 10 ? "walk" : "transit", text: m <= 10 ? `도보 약 ${Math.max(3, m)}분` : `대중교통 약 ${m}분`, link: directionsLink(a, b, m <= 10 ? "walking" : "transit") };
}

/** 하루 이동 안내 (관광·식사 사이만, 항공·호텔 줄은 건너뜀) */
export function dayLegs(day: DayPlan, guided = false): { from: ItineraryItem; to: ItineraryItem; hint: LegHint }[] {
  const stops = day.items.filter((i) => !["flight", "hotel"].includes(i.type ?? ""));
  return stops.slice(1).map((to, k) => ({ from: stops[k], to, hint: legHint(stops[k], to, guided) }));
}

/**
 * 꼭 가볼 곳 "가는 방법" — 도심에서 얼마나 걸리는지 (대중교통·택시, 가이드 방식이면 전용차량).
 * 좌표가 없으면 길찾기 링크만.
 */
export function accessHint(center: { lat: number; lng: number } | null, spot: { name: string; lat?: number; lng?: number }, city: string, guided: boolean): { text: string; link: string; airportLink: string } {
  const to = hasXY(spot) ? `${spot.lat},${spot.lng}` : `${spot.name} ${city}`;
  const from = center ? `${center.lat},${center.lng}` : city;
  const link = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=${guided ? "driving" : "transit"}`;
  const airportLink = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${city} 공항`)}&destination=${encodeURIComponent(to)}&travelmode=${guided ? "driving" : "transit"}`;
  if (!center || !hasXY(spot)) return { text: "도심에서 가는 길은 [길찾기]로 확인하세요", link, airportLink };
  const d = km(center, { lat: spot.lat!, lng: spot.lng! }) * 1.3;
  if (d < 1.2) return { text: `도심에서 도보 약 ${Math.max(3, Math.round((d / 4.5) * 60))}분`, link, airportLink };
  const car = Math.round((d / 30) * 60 + 5);
  if (guided) return { text: `도심에서 전용차량 약 ${car}분`, link, airportLink };
  const transit = Math.round((d / (d > 25 ? 40 : 18)) * 60 + 10);
  return { text: `도심에서 대중교통 약 ${transit}분 · 택시 약 ${car}분${d > 25 ? " (근교 — 기차·버스 또는 1일 투어 추천)" : ""}`, link, airportLink };
}

/** 여행지별 교통패스·교통카드 추천 (대표적인 것만 — 일정에 따라 다르니 확인 필요) */
const PASSES: { re: RegExp; text: string }[] = [
  { re: /후쿠오카|규슈|큐슈|벳푸|유후인|나가사키|구마모토|기타큐슈/, text: "JR 규슈 레일패스(북규슈·전규슈) — 도시 사이를 기차로 여러 번 이동할 때 유리 · 시내는 교통카드(스이카 등) 충전" },
  { re: /오사카|교토|고베|나라|간사이/, text: "간사이 지역 패스·간사이 레일웨이 패스 비교 · 시내는 ICOCA(교통카드), 오사카 시내만이면 1일 승차권" },
  { re: /도쿄|요코하마|하코네|닛코/, text: "Suica·PASMO 교통카드 기본, 지하철 위주면 도쿄 서브웨이 티켓(24·48·72시간)" },
  { re: /삿포로|홋카이도|오타루|하코다테/, text: "JR 홋카이도 레일패스(지역별) · 삿포로 시내는 지하철 1일권" },
  { re: /오키나와|나하/, text: "렌터카가 일반적 · 나하 시내는 유이레일 1·2일 승차권" },
  { re: /다낭|호이안|나트랑|호치민|하노이|푸꾸옥|베트남/, text: "그랩(Grab) 앱 택시가 가장 편리 · 호이안 구시가는 도보" },
  { re: /방콕|치앙마이|푸켓|파타야|태국/, text: "방콕 시내는 BTS·MRT(래빗카드) + 그랩 · 섬·근교는 투어 차량" },
  { re: /타이베이|대만|타이중|가오슝/, text: "이지카드(悠遊卡) 교통카드 · 근교(지우펀·예류)는 버스나 1일 투어" },
  { re: /홍콩|마카오/, text: "옥토퍼스 카드 · 마카오는 무료 호텔 셔틀 활용" },
  { re: /세부|보라카이|필리핀/, text: "그랩 택시 · 호핑·섬 이동은 투어 차량" },
  { re: /싱가포르/, text: "교통카드 없이 신용카드 터치(SimplyGo) · MRT 중심" },
  { re: /파리|런던|로마|바르셀로나|유럽|프라하|비엔나/, text: "도시 사이는 기차(유레일 패스 또는 구간권 비교) · 시내는 1일권·교통카드" },
];
export function passAdvice(destination: string): string {
  return PASSES.find((p) => p.re.test(destination))?.text ?? "현지 교통카드와 구글 지도 대중교통 길찾기를 쓰면 편합니다";
}

/** 도시마다 묵기 좋은 구역 — 그날들 장소의 가운데에 가장 가까운 장소 이름 ("○○ 주변") */
export function hotelAreas(days: DayPlan[]): { city: string; near: string }[] {
  const byCity = new Map<string, ItineraryItem[]>();
  for (const d of days) {
    const city = (d.overnightCity ?? "").trim();
    if (!city) continue;
    const pts = d.items.filter((i) => hasXY(i) && !["flight", "hotel"].includes(i.type ?? ""));
    byCity.set(city, [...(byCity.get(city) ?? []), ...pts]);
  }
  const out: { city: string; near: string }[] = [];
  for (const [city, pts] of byCity) {
    if (pts.length < 2) continue;
    const c = { lat: pts.reduce((s, p) => s + p.lat!, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng!, 0) / pts.length };
    const near = pts.reduce((best, p) => (km(c, { lat: p.lat!, lng: p.lng! }) < km(c, { lat: best.lat!, lng: best.lng! }) ? p : best));
    out.push({ city, near: near.name });
  }
  return out;
}

/** 공항 ↔ 시내 대표 교통 (셀프 방식) — 시간은 보통 기준 */
const AIRPORT: { re: RegExp; text: string }[] = [
  { re: /후쿠오카|하카타/, text: "공항선 지하철로 하카타역 약 5분 · 텐진 약 11분" },
  { re: /오사카|난바|우메다/, text: "간사이공항 → 난카이 라피트로 난바 약 40분 (JR 하루카·리무진 버스도 있음)" },
  { re: /교토/, text: "간사이공항 → JR 하루카로 교토역 약 80분" },
  { re: /도쿄|신주쿠|시부야|긴자/, text: "하네다 → 게이큐·모노레일 약 20~30분 / 나리타 → 나리타 익스프레스 약 60분" },
  { re: /삿포로|홋카이도/, text: "신치토세공항 → JR 쾌속 에어포트로 삿포로역 약 37분" },
  { re: /오키나와|나하/, text: "나하공항 → 유이레일로 국제거리(현청앞) 약 12분" },
  { re: /호이안/, text: "다낭공항 → 차량·그랩으로 호이안 약 45분" },
  { re: /다낭/, text: "공항이 시내와 가까워 택시·그랩으로 약 10~15분" },
  { re: /나트랑|냐짱/, text: "깜란공항 → 택시·공항버스로 시내 약 40분" },
  { re: /방콕/, text: "수완나품 → 공항철도로 시내 약 30분 (돈므앙은 택시·버스)" },
  { re: /치앙마이/, text: "공항 → 택시·그랩으로 올드시티 약 15분" },
  { re: /타이베이|대만|타이페이/, text: "타오위안공항 → 공항 MRT로 타이베이역 약 40분 (쑹산공항은 시내 MRT)" },
  { re: /홍콩/, text: "공항 고속철도(AEL)로 홍콩역 약 25분" },
  { re: /세부|막탄/, text: "막탄공항 → 택시·그랩으로 세부 시내 약 40분" },
  { re: /싱가포르/, text: "창이공항 → MRT 약 30분 · 택시 약 25분" },
  { re: /괌/, text: "공항 → 투몬 호텔 거리 택시 약 15분" },
];

/** 도착 뒤 "공항 → 시내" 한 줄 — 픽업을 맡겼거나 가이드 방식이면 전용차량 */
export function airportAccess(destination: string, withPickup: boolean): string {
  if (withPickup) return "전용차량 픽업으로 시내 이동 (기사가 입국장에서 이름표를 들고 기다립니다)";
  const hit = AIRPORT.find((a) => a.re.test(destination));
  return hit ? `공항 → 시내: ${hit.text}` : "공항 → 시내: 공항철도·버스·택시 (구글 지도로 확인)";
}

/** 그날 앞 항목보다 시각이 이르면 다음날 (자정 넘김) — "01:20" → "+1" 표시용 */
export function nextDayMarks(items: { id: string }[], times: Map<string, string>): Set<string> {
  const out = new Set<string>();
  let prev = -1;
  let rolled = false;
  for (const i of items) {
    const t = times.get(i.id);
    const m = t && /^\d{1,2}:\d{2}$/.test(t) ? Number(t.slice(0, -3)) * 60 + Number(t.slice(-2)) : null;
    if (m === null) continue;
    if (prev >= 0 && m < prev - 30) rolled = true;
    if (rolled) out.add(i.id);
    prev = m;
  }
  return out;
}
