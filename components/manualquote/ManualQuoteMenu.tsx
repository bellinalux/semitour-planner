"use client";

import { BookmarkPlus, CalendarCheck, Copy, FilePen, FolderOpen, Link2, Printer, Save, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { blankManualQuote, copyManualQuote, deleteManualQuote, loadManualQuotes, manualQuoteText, manualTotals, quoteFromTemplate, saveManualQuote, syncPeriod, templateFrom, won, type ManualDay, type ManualQuote, type ManualSeed } from "@/lib/manualQuote";
import { MANUAL_QUOTE_EVENT } from "@/lib/manualQuoteEvent";
import { bookingFromManual, sharedFromManual } from "@/lib/manualQuoteLinks";
import { deleteServerManualQuote, putManualQuotes, syncManualQuotes } from "@/lib/manualQuoteStore";
import { newBookingId, type Booking } from "@/lib/bookings";
import { starterSpotsFor } from "@/lib/starterSpots";
import type { CompanyProfile } from "@/types";
import { ManualDaysEditor } from "./ManualDaysEditor";
import { ManualPriceEditor, field } from "./ManualPriceEditor";
import { ManualQuotePrint, type ManualPrintKind } from "./ManualQuotePrint";
import { ManualVersions } from "./ManualVersions";
import { withVersion } from "@/lib/manualQuoteVersions";

interface Props {
  company: CompanyProfile;
  /** 새로 만들 때 채울 값 (지금 입력의 고객·여행지·기간·인원·일수) */
  seed: () => ManualSeed;
  /** 플래너에서 만든 일정 → 수기 견적서 날짜별 코스 (없으면 null) */
  plannerDays: () => ManualDay[] | null;
}

const small = "text-[11px] text-slate-500";
const footBtn = "inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40";

type WithError<T> = T & { error?: { message?: string } };
async function json<T>(res: Response): Promise<WithError<T>> {
  try {
    return (await res.json()) as WithError<T>;
  } catch {
    return {} as WithError<T>;
  }
}

/** 더보기 → [수기 견적서] — 일정·호텔·비용을 직접 적거나 전체 금액만 적어 견적서를 만들고 인쇄(PDF)·저장·링크·예약 등록 */
export function ManualQuoteMenu({ company, seed, plannerDays }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState<ManualQuote>(() => blankManualQuote());
  const [saved, setSaved] = useState<ManualQuote[]>([]);
  const [cloud, setCloud] = useState<boolean | null>(null);
  const [notice, setNotice] = useState("");
  const [printing, setPrinting] = useState<ManualPrintKind | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  // 닫혀 있을 때는 내용을 그리지 않는다 (입력 화면의 「여행지」·「인원」 칸과 이름이 겹치지 않게)
  const [shown, setShown] = useState(false);
  /** 「불러오기」 목록 펼침 */
  const [listOpen, setListOpen] = useState(false);
  const [find, setFind] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  /** 목록을 펼치면 창 맨 위로 올려 바로 보이게 */
  const openList = (open = true) => {
    setListOpen(open);
    if (open) requestAnimationFrame(() => bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" }));
  };
  const totals = manualTotals(q);
  const templates = saved.filter((x) => x.isTemplate);
  const quotes = saved.filter((x) => !x.isTemplate);
  const places = starterSpotsFor(q.destination).map((s) => ({ name: s.name, why: s.why }));

  const set = (patch: Partial<ManualQuote>) => {
    setQ((x) => ({ ...x, ...patch }));
    setDirty(true);
    setNotice("");
  };

  const refresh = async () => {
    const server = await syncManualQuotes();
    setCloud(server !== null);
    if (server) setSaved(server);
  };

  const show = (next?: ManualQuote) => {
    setSaved(loadManualQuotes());
    if (next) {
      setQ(next);
      setDirty(true);
    } else if (!dirty && !q.savedAt) {
      // 처음 열 때는 지금 입력의 고객·여행지·기간·인원·일수로 시작
      setQ(blankManualQuote(seed()));
    }
    setShown(true);
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    void refresh();
  };

  // 웹 견적 요청의 「수기 견적 시작」 등 다른 화면에서 열기
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<ManualSeed>).detail ?? {};
      // 「저장·불러오기」·검색의 「수기 견적서 불러오기」 — 지금 견적은 그대로 두고 목록을 펼친다
      if (detail.openList) {
        show();
        openList();
        return;
      }
      if (dirty && !window.confirm("저장하지 않은 수기 견적서가 있습니다. 새 견적으로 바꿀까요?")) {
        show();
        return;
      }
      // 상품 템플릿 화면의 「이 상품으로 시작」
      const template = detail.templateId ? loadManualQuotes().find((x) => x.id === detail.templateId && x.isTemplate) : undefined;
      if (template) {
        show(quoteFromTemplate(template, seed()));
        setNotice(`템플릿 「${template.title}」으로 새 견적을 시작했습니다.`);
        return;
      }
      show(blankManualQuote(detail));
      setNotice(`${detail.customer || "고객"}님 요청으로 새 수기 견적서를 시작했습니다.`);
    };
    window.addEventListener(MANUAL_QUOTE_EVENT, onOpen);
    return () => window.removeEventListener(MANUAL_QUOTE_EVENT, onOpen);
  });

  const startNew = () => {
    if (dirty && !window.confirm("저장하지 않은 내용이 있습니다. 새로 시작할까요?")) return;
    setQ(blankManualQuote(seed()));
    setDirty(false);
    setNotice("");
  };

  /** 저장 — 이 브라우저 + (되면) 회사 서버 */
  const persist = async (x: ManualQuote, msg: string) => {
    // 내용이 바뀌었으면 버전(1차·2차…)을 하나 남긴다 (템플릿은 버전 없이)
    const stamped = { ...(x.isTemplate ? x : withVersion(x, x.staff)), savedAt: new Date().toISOString() };
    setSaved(saveManualQuote(stamped));
    const server = cloud === false ? null : await putManualQuotes([stamped]);
    if (server) setSaved(server);
    if (cloud === null) setCloud(server !== null);
    setNotice(`${msg} (${server ? "회사 서버 · 팀 공용" : "이 브라우저"})`);
    return stamped;
  };

  const save = async () => {
    const x = await persist(q, "저장했습니다");
    setQ(x);
    setDirty(false);
  };

  const saveTemplate = async () => {
    const name = window.prompt("템플릿 이름 (예: 후쿠오카 골프 2박 3일 기본)", q.title || `${q.destination} 기본`);
    if (name === null) return;
    await persist(templateFrom(q, name), `템플릿 「${name || q.title}」을 저장했습니다`);
  };

  const load = (x: ManualQuote) => {
    if (dirty && x.id !== q.id && !window.confirm("저장하지 않은 내용이 있습니다. 불러올까요?")) return;
    if (x.isTemplate) {
      setQ(quoteFromTemplate(x, seed()));
      setDirty(true);
      setNotice(`템플릿 「${x.title}」으로 새 견적을 시작했습니다.`);
      setListOpen(false);
      return;
    }
    setQ(x);
    setDirty(false);
    setListOpen(false);
    setNotice(`「${x.title || x.customer || "제목 없음"}」을 불러왔습니다.`);
  };

  const remove = async (x: ManualQuote) => {
    if (!window.confirm(`${x.isTemplate ? "이 템플릿" : "이 수기 견적서"}를 지울까요?`)) return;
    setSaved(deleteManualQuote(x.id));
    if (cloud) {
      const server = await deleteServerManualQuote(x.id);
      if (server) setSaved(server);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(manualQuoteText(q, company.name));
      setNotice("견적 내용을 글로 복사했습니다 (카톡·문자에 붙여넣기).");
    } catch {
      setNotice("복사하지 못했습니다. 브라우저 권한을 확인하세요.");
    }
  };

  /** 고객 웹 링크 (/t/아이디) — 같은 견적은 같은 링크를 고쳐 쓴다 */
  const shareLink = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(q.shareId ? { id: q.shareId } : {}), itinerary: sharedFromManual(q, company) }) });
      const body = await json<{ id?: string; path?: string }>(res);
      if (!res.ok || !body.id || !body.path) throw new Error(body.error?.message || "링크를 만들지 못했습니다.");
      const url = `${window.location.origin}${body.path}`;
      setQ(await persist({ ...q, shareId: body.id }, "고객 링크를 만들었습니다"));
      setDirty(false);
      try {
        await navigator.clipboard.writeText(url);
        setNotice(`고객 링크를 복사했습니다: ${url}`);
      } catch {
        setNotice(`고객 링크: ${url}`);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "링크를 만들지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  /** 예약 관리에 등록 (견적 발송 단계) — 이미 등록했으면 금액·인원만 고친다 */
  const registerBooking = async () => {
    if (!q.customer.trim()) {
      setNotice("「받는 분」을 먼저 적어 주세요.");
      return;
    }
    setBusy(true);
    try {
      let prev: Booking | null = null;
      if (q.bookingId) {
        const res = await fetch("/api/bookings", { cache: "no-store" });
        const body = await json<{ bookings?: Booking[] }>(res);
        if (!res.ok) throw new Error(body.error?.message || "예약 목록을 읽지 못했습니다.");
        prev = body.bookings?.find((b) => b.id === q.bookingId) ?? null;
      }
      const booking = bookingFromManual(q, prev, prev?.id ?? newBookingId(), "");
      const res = await fetch("/api/bookings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ booking, ...(prev ? { baseUpdatedAt: prev.updatedAt } : {}) }) });
      const body = await json<{ booking?: Booking }>(res);
      if (!res.ok || !body.booking) throw new Error(body.error?.message || "예약으로 등록하지 못했습니다.");
      const linked = { ...q, bookingId: body.booking.id };
      // 고객 링크가 있으면 그 링크에도 예약 번호를 넣는다 — 고객이 링크에서 「이 견적으로 확정」을 누를 수 있게
      if (q.shareId && q.bookingId !== body.booking.id)
        await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: q.shareId, itinerary: sharedFromManual(linked, company) }) }).catch(() => null);
      setQ(await persist(linked, prev ? "예약 관리의 금액·인원을 고쳤습니다" : "예약 관리에 「견적 발송」으로 등록했습니다"));
      setDirty(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "예약으로 등록하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const donePrint = useCallback(() => setPrinting(null), []);

  const savedList = (list: ManualQuote[], label: string, template: boolean) =>
    list.length > 0 && (
      <details className="rounded-lg border border-slate-200 p-2">
        <summary className="flex cursor-pointer flex-wrap items-center gap-1 font-medium text-slate-700">
          {template ? <BookmarkPlus className="h-3.5 w-3.5" aria-hidden /> : <FolderOpen className="h-3.5 w-3.5" aria-hidden />}
          {label} {list.length}
          {template ? "개" : "장"}
          <span className="ml-1 text-[11px] font-normal text-slate-400">{cloud ? "회사 서버 · 팀 공용" : cloud === false ? "이 브라우저에만 저장" : ""}</span>
        </summary>
        <ul aria-label={label} className="mt-2 divide-y divide-slate-100">
          {list.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <button type="button" onClick={() => load(x)} className="min-w-0 flex-1 text-left hover:underline">
                <b>{x.title || x.customer || "제목 없음"}</b>
                <span className="ml-1 text-slate-500">{[template ? "" : x.customer, x.destination, won(manualTotals(x).total), x.savedBy, x.savedAt?.slice(0, 10)].filter(Boolean).join(" · ")}</span>
                {template && <span className="ml-1 text-[11px] text-indigo-700">→ 이 템플릿으로 새 견적</span>}
              </button>
              <button type="button" aria-label={`${x.title || x.customer || "제목 없음"} 삭제`} onClick={() => void remove(x)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </details>
    );

  return (
    <>
      <button type="button" onClick={() => show()} aria-haspopup="dialog" className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50">
        <FilePen className="h-3.5 w-3.5" aria-hidden />
        수기 견적서
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="manual-quote-title"
        onClose={() => setShown(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
        className="m-auto w-[calc(100%-1rem)] max-w-5xl rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        {shown && (
          <div className="flex max-h-[92dvh] flex-col">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <h2 id="manual-quote-title" className="text-sm font-semibold text-slate-900">
                  수기 견적서
                </h2>
                <p className="mt-0.5 text-pretty text-[11px] text-slate-500">날짜별 세부 코스·호텔·비용을 직접 적거나 전체 금액만 적어 견적서를 만듭니다. 인쇄(PDF)·글 복사·고객 링크로 보내고, 예약 관리에 등록합니다.</p>
              </div>
              <button
                type="button"
                onClick={() => openList(!listOpen)}
                aria-expanded={listOpen}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-300 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                불러오기{quotes.length > 0 ? ` (${quotes.length})` : ""}
              </button>
              <button type="button" onClick={() => dialogRef.current?.close()} aria-label="닫기" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </header>

            <div ref={bodyRef} className="space-y-4 overflow-y-auto p-4 text-xs">
              {listOpen && (
                <section aria-label="수기 견적서 불러오기" className="space-y-2 rounded-lg border-2 border-indigo-200 bg-indigo-50/40 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="inline-flex items-center gap-1 text-slate-800">
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                      저장한 수기 견적서 {quotes.length}장
                    </b>
                    <span className="text-[11px] text-slate-500">{cloud ? "회사 서버 · 팀 공용" : cloud === false ? "이 브라우저에만 저장" : "불러오는 중..."}</span>
                    {quotes.length > 0 && (
                      <input
                        aria-label="수기 견적서 찾기"
                        value={find}
                        onChange={(e) => setFind(e.target.value)}
                        placeholder="고객·제목·여행지로 찾기"
                        className="ml-auto w-48 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-indigo-500"
                      />
                    )}
                    <button type="button" onClick={() => setListOpen(false)} className={`${quotes.length > 0 ? "" : "ml-auto "}rounded-md px-2 py-1 text-slate-500 underline`}>
                      닫기
                    </button>
                  </div>
                  {quotes.length === 0 ? (
                    <p className="text-slate-500">아직 저장한 수기 견적서가 없습니다. 견적을 적고 아래 「저장」을 누르면 여기에 쌓입니다.</p>
                  ) : (
                    <ul aria-label="저장한 수기 견적서" className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white">
                      {[...quotes]
                        .sort((a, b) => (b.savedAt ?? "").localeCompare(a.savedAt ?? ""))
                        .filter((x) => {
                          const k = find.trim().toLowerCase();
                          return !k || [x.title, x.customer, x.destination, x.contact, x.savedBy].join(" ").toLowerCase().includes(k);
                        })
                        .map((x) => (
                          <li key={x.id} className={`flex flex-wrap items-center gap-2 px-2 py-1.5 ${x.id === q.id ? "bg-indigo-50" : ""}`}>
                            <button type="button" onClick={() => load(x)} className="min-w-0 flex-1 text-left hover:underline">
                              <b>{x.title || x.customer || "제목 없음"}</b>
                              <span className="ml-1 text-slate-500">{[x.customer, x.destination, won(manualTotals(x).total), x.savedBy, x.savedAt?.slice(0, 10)].filter(Boolean).join(" · ")}</span>
                              {x.id === q.id && <span className="ml-1 text-[11px] font-semibold text-indigo-700">지금 보는 견적</span>}
                            </button>
                            <button type="button" aria-label={`${x.title || x.customer || "제목 없음"} 삭제`} onClick={() => void remove(x)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              )}
              {savedList(templates, "템플릿", true)}

              <section aria-label="견적 기본" className="grid gap-3 sm:grid-cols-4">
                <label className="grid gap-1 sm:col-span-2">
                  <span className={small}>견적 제목 (상품명)</span>
                  <input className={field} value={q.title} onChange={(e) => set({ title: e.target.value })} placeholder="예) 후쿠오카 골프 2박 3일" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>받는 분</span>
                  <input className={field} value={q.customer} onChange={(e) => set({ customer: e.target.value })} placeholder="예) ○○산악회 김철수" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>받는 분 연락처</span>
                  <input className={field} value={q.contact} onChange={(e) => set({ contact: e.target.value })} placeholder="전화 또는 이메일" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>여행지</span>
                  <input className={field} value={q.destination} onChange={(e) => set({ destination: e.target.value })} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>출발일</span>
                  <input type="date" aria-label="출발일" className={field} value={q.startDate} onChange={(e) => set({ startDate: e.target.value, period: syncPeriod(q.period, q.days.length, e.target.value) })} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>여행 기간</span>
                  <input className={field} value={q.period} onChange={(e) => set({ period: e.target.value })} placeholder="예) 2027.01.10~01.12 (2박 3일)" />
                </label>
                <label className="grid gap-1">
                  <span className={small}>인원</span>
                  <input type="number" min={1} aria-label="인원" className={`${field} tabular-nums`} value={q.travelers} onChange={(e) => set({ travelers: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>견적 유효기간</span>
                  <input type="date" aria-label="견적 유효기간" className={field} value={q.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
                </label>
                <label className="grid gap-1 sm:col-span-3">
                  <span className={small}>담당자·연락처</span>
                  <input className={field} value={q.staff} onChange={(e) => set({ staff: e.target.value })} placeholder="예) 홍길동 과장 010-0000-0000" />
                </label>
              </section>

              <ManualDaysEditor q={q} set={set} notify={setNotice} plannerDays={plannerDays} places={places} />
              <ManualPriceEditor q={q} set={set} notify={setNotice} />
              <ManualVersions
                q={q}
                notify={setNotice}
                onRestore={(snap, n) => {
                  setQ((cur) => ({ ...snap, id: cur.id, versions: cur.versions, shareId: cur.shareId, bookingId: cur.bookingId, savedBy: cur.savedBy, savedAt: cur.savedAt }));
                  setDirty(true);
                  setNotice(`${n}차 내용으로 되돌렸습니다. 저장하면 새 버전으로 남습니다.`);
                }}
              />

              <section aria-label="포함·불포함·안내" className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1">
                  <span className={small}>포함 (한 줄에 하나)</span>
                  <textarea rows={3} className={field} value={q.includes} onChange={(e) => set({ includes: e.target.value })} placeholder={"왕복 항공권\n호텔 2박 (2인 1실)\n전용 차량"} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>불포함 (한 줄에 하나)</span>
                  <textarea rows={3} className={field} value={q.excludes} onChange={(e) => set({ excludes: e.target.value })} placeholder={"개인 경비\n가이드·기사 팁"} />
                </label>
                <label className="grid gap-1">
                  <span className={small}>안내 (선택)</span>
                  <textarea rows={3} className={field} value={q.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={"계약금 10% 입금 시 예약 확정\n항공 좌석은 발권 전까지 변동될 수 있습니다"} />
                </label>
              </section>
            </div>

            <footer className="space-y-2 border-t border-slate-100 px-4 py-3 text-xs">
              {notice && (
                <p role="status" aria-label="알림" className="break-all text-emerald-700">
                  {notice}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={startNew} className={footBtn}>
                  새로
                </button>
                <button type="button" onClick={() => openList()} className={footBtn}>
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                  불러오기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQ(copyManualQuote(q));
                    setDirty(true);
                    setNotice("사본을 만들었습니다. 고친 뒤 저장하세요.");
                  }}
                  className={footBtn}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                  사본
                </button>
                <button type="button" onClick={() => void saveTemplate()} className={footBtn}>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden />
                  템플릿으로 저장
                </button>
                <button type="button" onClick={() => void copyText()} className={footBtn}>
                  글로 복사
                </button>
                <button type="button" disabled={busy} onClick={() => void shareLink()} className={footBtn}>
                  <Link2 className="h-3.5 w-3.5" aria-hidden />
                  {q.shareId ? "고객 링크 고치기" : "고객 링크 만들기"}
                </button>
                <button type="button" disabled={busy || totals.total === 0} onClick={() => void registerBooking()} className={footBtn}>
                  <CalendarCheck className="h-3.5 w-3.5" aria-hidden />
                  {q.bookingId ? "예약 금액 고치기" : "예약 관리에 등록"}
                </button>
                <span className="ml-auto" />
                <button type="button" onClick={() => void save()} className="inline-flex items-center gap-1 rounded-md border border-indigo-300 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50">
                  <Save className="h-3.5 w-3.5" aria-hidden />
                  저장
                </button>
                {q.showCost && (
                  <button type="button" onClick={() => setPrinting("review")} disabled={totals.total === 0} className={footBtn}>
                    <Printer className="h-3.5 w-3.5" aria-hidden />
                    내부 검토서 인쇄
                  </button>
                )}
                <button type="button" onClick={() => setPrinting("customer")} disabled={totals.total === 0} className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300">
                  <Printer className="h-3.5 w-3.5" aria-hidden />
                  견적서 인쇄 (PDF)
                </button>
              </div>
            </footer>
          </div>
        )}
      </dialog>
      {printing && <ManualQuotePrint q={q} company={company} kind={printing} onDone={donePrint} />}
    </>
  );
}
