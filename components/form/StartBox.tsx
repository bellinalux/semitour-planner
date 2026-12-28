"use client";

import { ClipboardPaste, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { postJson } from "@/lib/api";
import type { CourseFile } from "@/lib/courseFile";
import { COURSE_FILE_ACCEPT } from "@/lib/courseFile";
import type { ProductImportResponse } from "@/lib/schemas/productImport";
import { toInputPatch, type RequestParseResult } from "@/lib/schemas/requestParse";
import type { TripInput } from "@/types";
import { fileToCourseFile } from "./CoursePasteField";
import { ProductLinkImport } from "./ProductLinkImport";

/** 붙여 넣은 글이 무엇인지 — 상품 링크 / 업체 일정표 / 한 줄 요청 */
export type StartKind = "link" | "course" | "request";
export function startKind(text: string): StartKind | null {
  const t = text.trim();
  if (t.length < 2) return null;
  if (/^https?:\/\/\S+\.\S+$/.test(t)) return "link";
  const lines = t.split(/\r?\n/).filter((l) => l.trim()).length;
  if (lines >= 3 || /(?:^|\n)\s*(?:DAY|Day|D)\s*-?\s*\d|제\s*\d+\s*일|\d+\s*일차/.test(t) || t.length > 160) return "course";
  return "request";
}

const READ_LABEL: Record<StartKind, string> = { link: "상품 링크로 읽기", course: "업체 일정표로 읽기", request: "한 줄 요청으로 읽기" };

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface Props {
  input: TripInput;
  onChange: (patch: Partial<TripInput>) => void;
  /** 상품 링크에서 [이 상품으로 만들기] — 바로 만들지 여부 */
  onApplyLink: (patch: Partial<TripInput>, generate: boolean) => void;
  onCourseFileChange: (file: CourseFile | null) => void;
}

/**
 * 빠른 시작 — 칸 하나에 무엇이든 붙여 넣으면 알아서 읽는다.
 *  링크(https://…) → 다른 여행사 상품 읽기 / 여러 줄·DAY 1 → 업체 코스 / 짧은 글 → 한 줄 요청(여행지·기간·인원…)
 *  코스표 파일(사진·PDF·한글·워드·엑셀)은 끌어다 놓거나 [파일]로.
 */
export function StartBox({ input, onChange, onApplyLink, onCourseFileChange }: Props) {
  const [text, setText] = useState("");
  const [state, setState] = useState<{ status: "idle" | "loading" | "error" | "done"; message?: string }>({ status: "idle" });
  const [link, setLink] = useState<{ url: string; r: ProductImportResponse; n: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const kind = startKind(text);

  const takeFile = async (f: File | undefined) => {
    if (!f) return;
    const { file, error } = await fileToCourseFile(f);
    if (!file) {
      setState({ status: "error", message: error });
      return;
    }
    onCourseFileChange(file);
    onChange({ mode: "paste" });
    setState({ status: "done", message: `「${f.name}」을 업체 코스로 올렸습니다. 아래 「1. 여행 기본」에서 확인한 뒤 자동 구성을 누르세요.` });
  };

  const read = async () => {
    if (!kind) return;
    setLink(null);
    if (kind === "course") {
      onChange({ mode: "paste", courseText: text.trim().slice(0, 12000) });
      setState({ status: "done", message: "업체 일정표로 넣었습니다. 아래 「1. 여행 기본」의 원문을 확인한 뒤 자동 구성을 누르세요." });
      setText("");
      return;
    }
    setState({ status: "loading" });
    try {
      if (kind === "link") {
        const r = await postJson<ProductImportResponse>("/api/import-product", { url: text.trim(), currency: input.currency });
        setLink((p) => ({ url: text.trim(), r, n: (p?.n ?? 0) + 1 }));
        setState({ status: "idle" });
        return;
      }
      const res = await postJson<{ result: RequestParseResult }>("/api/parse-request", { text: text.trim(), today: todayIso() });
      const { patch, filled } = toInputPatch(res.result, input);
      if (filled.length > 0) onChange({ ...patch, mode: "ai" });
      setState(
        filled.length > 0
          ? { status: "done", message: `${filled.join(", ")}을(를) 채웠습니다. 아래 칸을 확인하세요.${filled.includes("일수") && !filled.includes("숙박") ? " 숙박 수는 항공편을 고르면 출국·귀국 시각으로 다시 맞춰집니다." : ""}` }
          : { status: "error", message: "읽어낼 수 있는 값이 없었습니다. 여행지·기간·인원을 넣어 다시 써 주세요." },
      );
    } catch (e) {
      setState({ status: "error", message: e instanceof Error ? e.message : "읽지 못했습니다." });
    }
  };

  return (
    <section
      aria-label="빠른 시작"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void takeFile(e.dataTransfer.files[0]);
      }}
      className={`space-y-2 rounded-xl border p-3 text-xs ${drag ? "border-indigo-500 bg-indigo-100" : "border-indigo-200 bg-indigo-50/50"}`}
    >
      <label htmlFor="startBox" className="flex items-center gap-1.5 text-sm font-semibold text-indigo-950">
        <ClipboardPaste className="h-4 w-4" aria-hidden />
        붙여넣어 시작 <span className="text-xs font-normal text-indigo-800/70">(선택)</span>
      </label>
      <textarea
        id="startBox"
        aria-label="붙여넣기"
        rows={text.includes("\n") ? 5 : 2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !text.includes("\n")) {
            e.preventDefault();
            if (kind && state.status !== "loading") void read();
          }
        }}
        placeholder={"상품 링크, 업체 일정표, 한 줄 요청 아무거나\n예) 다낭 3박5일 6명 11월 10일 출발 풀패키지"}
        className="block w-full resize-y rounded-md border border-indigo-200 bg-white px-2.5 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void read()}
          disabled={!kind || state.status === "loading"}
          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {state.status === "loading" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          {kind ? READ_LABEL[kind] : "읽기"}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1.5 text-indigo-800 hover:bg-indigo-50">
          <Upload className="h-3.5 w-3.5" aria-hidden />
          코스표 파일
        </button>
        <input ref={fileRef} type="file" accept={COURSE_FILE_ACCEPT} aria-label="코스표 파일 고르기" className="hidden" onChange={(e) => void takeFile(e.target.files?.[0])} />
        <span className="text-[11px] text-slate-500">파일은 끌어다 놓아도 됩니다</span>
      </div>
      {state.status === "loading" && <p className="text-slate-500">{kind === "link" ? "상품 페이지를 읽는 중입니다 (30초~1분)…" : "요청을 읽는 중…"}</p>}
      {state.status === "error" && (
        <p role="alert" className="text-rose-700">
          {state.message}
        </p>
      )}
      {state.status === "done" && (
        <p role="status" className="text-indigo-800">
          {state.message}
        </p>
      )}
      {link && <ProductLinkImport key={link.n} input={input} onApply={onApplyLink} initialUrl={link.url} preloaded={link.r} />}
    </section>
  );
}
