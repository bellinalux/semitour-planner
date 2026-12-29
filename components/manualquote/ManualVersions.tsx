"use client";

import { ClipboardCopy, GitCompare, History } from "lucide-react";
import { useState } from "react";
import type { ManualQuote } from "@/lib/manualQuote";
import { changeNoticeText, diffManual } from "@/lib/manualQuoteVersions";

const won = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}원`;
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/**
 * 수기 견적서 버전 기록 — 저장할 때마다 내용이 바뀌었으면 1차·2차…로 남는다.
 * 두 버전을 골라 바뀐 점(합계·인원·항목·호텔·코스)을 보고, 고객 변경 안내 글을 복사하거나 예전 버전으로 되돌린다.
 */
export function ManualVersions({ q, onRestore, notify }: { q: ManualQuote; onRestore: (snap: ManualQuote, n: number) => void; notify: (msg: string) => void }) {
  const versions = q.versions ?? [];
  const last = versions[versions.length - 1];
  const [fromN, setFromN] = useState<number | null>(null);
  const [toN, setToN] = useState<number | null>(null);
  if (versions.length === 0) return null;
  const from = versions.find((v) => v.n === fromN) ?? versions[Math.max(0, versions.length - 2)];
  const to = versions.find((v) => v.n === toN) ?? last;
  const diff = from && to && from.n !== to.n ? diffManual(from.snap, to.snap) : [];

  return (
    <details className="rounded-lg border border-slate-200 p-3">
      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-800">
        <History className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
        버전 기록 {versions.length}개 <span className="font-normal text-slate-500">— 최근 {last.n}차 · {when(last.at)}</span>
      </summary>
      <ol aria-label="수기 견적서 버전" className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-100">
        {[...versions].reverse().map((v) => (
          <li key={v.n} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
            <b className="w-10 tabular-nums">{v.n}차</b>
            <span className="text-slate-500">{when(v.at)}</span>
            {v.by && <span className="text-slate-500">{v.by}</span>}
            <span className="ml-auto tabular-nums text-slate-700">
              합계 {won(v.total)} · 1인 {won(v.perPerson)}
            </span>
            {v.n !== last.n && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`${v.n}차 내용으로 되돌릴까요? (저장하면 새 버전으로 남습니다)`)) onRestore(v.snap, v.n);
                }}
                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-700 hover:bg-slate-50"
              >
                {v.n}차로 되돌리기
              </button>
            )}
          </li>
        ))}
      </ol>
      {versions.length >= 2 && (
        <div className="mt-3 space-y-2">
          <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-700">
            <GitCompare className="h-3.5 w-3.5" aria-hidden />
            비교
            <select aria-label="비교 기준 버전" value={from?.n} onChange={(e) => setFromN(Number(e.target.value))} className="rounded border border-slate-300 px-1 py-0.5">
              {versions.map((v) => (
                <option key={v.n} value={v.n}>
                  {v.n}차
                </option>
              ))}
            </select>
            →
            <select aria-label="비교할 버전" value={to?.n} onChange={(e) => setToN(Number(e.target.value))} className="rounded border border-slate-300 px-1 py-0.5">
              {versions.map((v) => (
                <option key={v.n} value={v.n}>
                  {v.n}차
                </option>
              ))}
            </select>
          </p>
          {from && to && from.n === to.n ? (
            <p className="text-slate-500">서로 다른 두 버전을 고르세요.</p>
          ) : diff.length === 0 ? (
            <p className="text-slate-500">바뀐 점이 없습니다.</p>
          ) : (
            <>
              <ul aria-label="바뀐 점" className="list-disc space-y-0.5 pl-5 text-slate-700">
                {diff.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(changeNoticeText(from.snap, to.snap, from.n, to.n));
                    notify("고객 변경 안내 글을 복사했습니다.");
                  } catch {
                    notify("복사하지 못했습니다.");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-white px-2 py-1 font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden />
                고객 변경 안내 글 복사
              </button>
            </>
          )}
        </div>
      )}
    </details>
  );
}
