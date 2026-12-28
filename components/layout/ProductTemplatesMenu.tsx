"use client";

import { LayoutTemplate, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { deleteManualQuote, loadManualQuotes, manualTotals, saveManualQuote, type ManualQuote } from "@/lib/manualQuote";
import { openManualQuote } from "@/lib/manualQuoteEvent";
import { deleteServerManualQuote, putManualQuotes, syncManualQuotes } from "@/lib/manualQuoteStore";
import { parseStudioProduct, productToInputPatch } from "@/lib/studioProduct";
import type { TripInput } from "@/types";

interface CompanyTemplate {
  id: string;
  title: string;
  region: string;
  summary: string;
  savedBy: string;
  savedAt: string;
  usable: boolean;
}

interface Props {
  input: Pick<TripInput, "travelers">;
  /** 회사 코스 템플릿 → 플래너 입력칸 */
  onApply: (patch: Partial<TripInput>) => void;
  buttonClassName?: string;
}

const won = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}원`;

/**
 * 상품 템플릿 관리 — 자주 파는 상품을 한곳에서 보고 「이 상품으로 시작」 한 번에 만든다.
 *  - 회사 코스 템플릿: 팀 보관함에서 승인된 상품 → 플래너 입력(코스 원문·여행지·일수)
 *  - 수기 견적 템플릿: 수기 견적서에서 「템플릿으로 저장」한 것 → 새 수기 견적 (이름 바꾸기·삭제)
 */
export function ProductTemplatesMenu({ input, onApply, buttonClassName }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [company, setCompany] = useState<{ status: "loading" | "done" | "error"; list: CompanyTemplate[]; note?: string }>({ status: "loading", list: [] });
  const [manual, setManual] = useState<ManualQuote[] | null>(null);
  const [cloud, setCloud] = useState(false);
  const [notice, setNotice] = useState("");

  const refreshManual = async () => {
    const server = await syncManualQuotes();
    setCloud(server !== null);
    setManual((server ?? loadManualQuotes()).filter((q) => q.isTemplate));
  };

  const open = () => {
    setNotice("");
    dialogRef.current?.showModal();
    setCompany((c) => ({ ...c, status: "loading" }));
    fetch("/api/templates")
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { templates?: CompanyTemplate[]; note?: string; error?: { message?: string } } | null;
        if (!r.ok) throw new Error(j?.error?.message ?? "불러오지 못했습니다.");
        setCompany({ status: "done", list: j?.templates ?? [], note: j?.note });
      })
      .catch((e: unknown) => setCompany({ status: "error", list: [], note: e instanceof Error ? e.message : "불러오지 못했습니다." }));
    void refreshManual();
  };

  const startCompany = async (t: CompanyTemplate) => {
    try {
      const r = await fetch(`/api/templates?id=${encodeURIComponent(t.id)}`);
      const j = (await r.json()) as { product?: unknown; error?: { message?: string } };
      if (!r.ok) throw new Error(j?.error?.message ?? "불러오지 못했습니다.");
      const product = parseStudioProduct(j.product);
      if (!product) throw new Error("템플릿 형식이 올바르지 않습니다.");
      onApply(productToInputPatch(product, input));
      dialogRef.current?.close();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "적용하지 못했습니다.");
    }
  };

  const startManual = (t: ManualQuote) => {
    dialogRef.current?.close();
    openManualQuote({ templateId: t.id });
  };

  const rename = async (t: ManualQuote) => {
    const name = window.prompt("템플릿 이름", t.title);
    if (name === null || !name.trim()) return;
    const next = { ...t, title: name.trim().slice(0, 80), savedAt: new Date().toISOString() };
    saveManualQuote(next);
    if (cloud) await putManualQuotes([next]);
    setNotice(`「${next.title}」로 바꿨습니다.`);
    await refreshManual();
  };

  const remove = async (t: ManualQuote) => {
    if (!window.confirm(`템플릿 「${t.title}」을 지울까요?`)) return;
    deleteManualQuote(t.id);
    if (cloud) await deleteServerManualQuote(t.id);
    setNotice(`「${t.title}」을 지웠습니다.`);
    await refreshManual();
  };

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className={buttonClassName ?? "flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"}>
        <LayoutTemplate className="h-4 w-4" aria-hidden />
        <span>상품 템플릿</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="product-templates-title"
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        <div className="flex max-h-[90dvh] flex-col text-xs">
          <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 id="product-templates-title" className="text-sm font-semibold text-slate-900">
                상품 템플릿
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">자주 파는 상품을 골라 「이 상품으로 시작」 — 조건·코스·금액이 채워진 채로 시작합니다.</p>
            </div>
            <button type="button" onClick={() => dialogRef.current?.close()} aria-label="닫기" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </header>
          <div className="space-y-5 overflow-y-auto p-4">
            {notice && (
              <p role="status" className="rounded-md bg-indigo-50 px-2.5 py-2 text-indigo-900">
                {notice}
              </p>
            )}
            <section aria-labelledby="pt-company" className="space-y-2">
              <h3 id="pt-company" className="text-sm font-semibold text-slate-800">
                회사 코스 템플릿 <span className="font-normal text-slate-500">— 팀 보관함에서 승인된 상품 · 플래너 입력을 채웁니다</span>
              </h3>
              {company.status === "loading" ? (
                <p className="flex items-center gap-1.5 text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  불러오는 중…
                </p>
              ) : company.list.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-500">{company.note || "승인된 회사 템플릿이 아직 없습니다. 상세페이지 스튜디오에서 상품을 승인하면 여기에 나옵니다."}</p>
              ) : (
                <ul aria-label="회사 코스 템플릿" className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {company.list.map((t) => (
                    <li key={t.id} className="flex items-start gap-3 p-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-800">{t.title}</span>
                        <span className="block text-[11px] text-slate-500">{[t.region, t.summary, t.savedBy && `승인 ${t.savedBy}`].filter(Boolean).join(" · ")}</span>
                      </span>
                      <button type="button" disabled={!t.usable} onClick={() => void startCompany(t)} className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300">
                        이 상품으로 시작
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="pt-manual" className="space-y-2">
              <h3 id="pt-manual" className="text-sm font-semibold text-slate-800">
                수기 견적 템플릿 <span className="font-normal text-slate-500">— 수기 견적서의 「템플릿으로 저장」 · {cloud ? "팀 공용" : "이 브라우저"}</span>
              </h3>
              {manual === null ? (
                <p className="text-slate-500">불러오는 중…</p>
              ) : manual.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-500">아직 없습니다. 새로 만들기 → 수기 견적서에서 견적을 쓰고 「템플릿으로 저장」을 누르세요.</p>
              ) : (
                <ul aria-label="수기 견적 템플릿" className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {manual.map((t) => {
                    const { total, perPerson } = manualTotals(t);
                    return (
                      <li key={t.id} className="flex flex-wrap items-start gap-2 p-3">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-slate-800">{t.title || "제목 없음"}</span>
                          <span className="block text-[11px] text-slate-500">
                            {[t.destination, t.days.length ? `${t.days.length}일 일정` : "", total ? `합계 ${won(total)} · 1인 ${won(perPerson)}` : "", t.savedBy].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button type="button" onClick={() => startManual(t)} className="rounded-md bg-indigo-600 px-2.5 py-1.5 font-semibold text-white hover:bg-indigo-700">
                            이 상품으로 시작
                          </button>
                          <button type="button" onClick={() => void rename(t)} aria-label={`${t.title} 이름 바꾸기`} className="rounded-md border border-slate-300 px-2 py-1.5 text-slate-700 hover:bg-slate-50">
                            이름
                          </button>
                          <button type="button" onClick={() => void remove(t)} aria-label={`${t.title} 지우기`} className="rounded-md border border-slate-300 px-2 py-1.5 text-rose-700 hover:bg-rose-50">
                            지우기
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </dialog>
    </>
  );
}
