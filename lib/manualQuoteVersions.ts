import { contentOf, filledStops, MAX_VERSIONS, manualTotals, normalizeManualQuote, type ManualQuote, type ManualQuoteVersion } from "@/lib/manualQuote";

export { contentOf, MAX_VERSIONS, type ManualQuoteVersion } from "@/lib/manualQuote";

/** 내용이 같은지 비교할 지문 (줄 id·빈 줄은 무시) */
export function fingerprint(q: ManualQuote): string {
  const c = contentOf(q);
  const strip = <T extends { id: string }>(xs: T[]) => xs.map(({ id: _id, ...x }) => (void _id, x));
  return JSON.stringify({
    ...c,
    id: "",
    lines: strip(c.lines.filter((l) => l.item.trim() || l.detail.trim() || l.unitPrice)),
    hotels: strip(c.hotels.filter((h) => h.name.trim() || h.rate)),
    days: c.days.map(({ id: _d, ...d }) => (void _d, { ...d, stops: strip(filledStops(d)) })),
  });
}

/** 저장할 때 — 마지막 버전과 내용이 다르면 새 버전을 붙인다 (첫 저장은 1차) */
export function withVersion(q: ManualQuote, by: string, now = new Date().toISOString()): ManualQuote {
  const versions = q.versions ?? [];
  const last = versions[versions.length - 1];
  if (last && fingerprint(last.snap) === fingerprint(q)) return q;
  const { total, perPerson } = manualTotals(q);
  const v: ManualQuoteVersion = { n: (last?.n ?? 0) + 1, at: now, by: by.slice(0, 40), total, perPerson, snap: contentOf(q) };
  return { ...q, versions: [...versions, v].slice(-MAX_VERSIONS) };
}

/** 저장된 버전 목록 읽기 (견적서 읽기와 같은 규칙) */
export function normalizeVersions(v: unknown, id: string): ManualQuoteVersion[] {
  return normalizeManualQuote({ id, versions: v })?.versions ?? [];
}

const wonText = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}원`;

/** 두 버전 사이 바뀐 점 (사람이 읽는 줄) */
export function diffManual(a: ManualQuote, b: ManualQuote): string[] {
  const out: string[] = [];
  const ta = manualTotals(a);
  const tb = manualTotals(b);
  if (ta.total !== tb.total) out.push(`합계 ${wonText(ta.total)} → ${wonText(tb.total)} (${tb.total > ta.total ? "+" : ""}${wonText(tb.total - ta.total)})`);
  if (ta.perPerson !== tb.perPerson) out.push(`1인 요금 ${wonText(ta.perPerson)} → ${wonText(tb.perPerson)}`);
  for (const [k, label] of [
    ["travelers", "인원"],
    ["period", "기간"],
    ["startDate", "출발일"],
    ["destination", "여행지"],
    ["validUntil", "유효기간"],
  ] as const) {
    if (String(a[k]) !== String(b[k])) out.push(`${label} ${a[k] || "없음"} → ${b[k] || "없음"}`);
  }
  // 같은 항목·내용이 여러 줄이면 몇 번째인지로 구분한다
  const keyed = (lines: ManualQuote["lines"]) => {
    const seen = new Map<string, number>();
    return new Map(
      lines
        .filter((l) => l.item.trim())
        .map((l) => {
          const k = `${l.item}|${l.detail}`.trim();
          const n = (seen.get(k) ?? 0) + 1;
          seen.set(k, n);
          return [`${k}#${n}`, l] as const;
        }),
    );
  };
  const la = keyed(a.lines);
  const lb = keyed(b.lines);
  for (const [k, l] of lb) {
    const p = la.get(k);
    if (!p) out.push(`항목 추가: ${l.item}${l.detail ? ` (${l.detail})` : ""}`);
    else if (p.unitPrice !== l.unitPrice || p.qty !== l.qty) out.push(`${l.item} 단가·수량 ${wonText(p.unitPrice)}×${p.qty} → ${wonText(l.unitPrice)}×${l.qty}`);
  }
  for (const [k, l] of la) if (!lb.has(k)) out.push(`항목 뺌: ${l.item}${l.detail ? ` (${l.detail})` : ""}`);
  const ha = new Map(a.hotels.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h]));
  const hb = new Map(b.hotels.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h]));
  for (const [k, h] of hb) {
    const p = ha.get(k);
    if (!p) out.push(`호텔 추가: ${h.name}`);
    else if (p.rate !== h.rate || p.nights !== h.nights || p.rooms !== h.rooms) out.push(`${h.name} ${p.rooms}실 ${p.nights}박 ${wonText(p.rate)} → ${h.rooms}실 ${h.nights}박 ${wonText(h.rate)}`);
  }
  for (const k of ha.keys()) if (!hb.has(k)) out.push(`호텔 뺌: ${k}`);
  if (a.days.length !== b.days.length) out.push(`일정 ${a.days.length}일 → ${b.days.length}일`);
  const n = Math.min(a.days.length, b.days.length);
  for (let i = 0; i < n; i++) {
    const pa = filledStops(a.days[i]).map((s) => s.place.trim()).filter(Boolean);
    const pb = filledStops(b.days[i]).map((s) => s.place.trim()).filter(Boolean);
    const add = pb.filter((p) => !pa.includes(p));
    const del = pa.filter((p) => !pb.includes(p));
    if (add.length || del.length) out.push(`DAY ${i + 1} 코스 ${[add.length ? `추가 ${add.join(", ")}` : "", del.length ? `뺌 ${del.join(", ")}` : ""].filter(Boolean).join(" / ")}`);
    if (a.days[i].hotel !== b.days[i].hotel && (a.days[i].hotel || b.days[i].hotel)) out.push(`DAY ${i + 1} 숙박 ${a.days[i].hotel || "없음"} → ${b.days[i].hotel || "없음"}`);
  }
  if (a.includes.trim() !== b.includes.trim()) out.push("포함 사항이 바뀌었습니다");
  if (a.excludes.trim() !== b.excludes.trim()) out.push("불포함 사항이 바뀌었습니다");
  return out;
}

/** 고객에게 보낼 변경 안내 글 */
export function changeNoticeText(a: ManualQuote, b: ManualQuote, from: number, to: number): string {
  const lines = diffManual(a, b);
  const who = b.customer ? `${b.customer} 고객님, ` : "";
  return [`${who}견적 ${from}차 → ${to}차에서 바뀐 내용을 안내드립니다.`, ...lines.map((l) => `· ${l}`), "", "확인 후 편하게 말씀 주세요."].join("\n");
}
