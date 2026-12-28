import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { Field, inputClass } from "@/components/ui/Field";
import {
  COURSE_FILE_ACCEPT,
  COURSE_FILE_TYPES_LABEL,
  MAX_COURSE_FILE_BYTES,
  isSupportedCourseFile,
  mimeTypeForCourseFile,
  type CourseFile,
} from "@/lib/courseFile";
import { fastPaste } from "@/lib/fastPaste";

interface Props {
  value: string;
  onChange: (value: string) => void;
  file: CourseFile | null;
  onFileChange: (file: CourseFile | null) => void;
}

const MAX_LENGTH = 12000;

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // "data:image/png;base64,AAAA..." 에서 base64 부분만 뗀다
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** 올린 파일 → 업체 코스 파일 (지원 형식·크기 확인) */
export async function fileToCourseFile(picked: File): Promise<{ file?: CourseFile; error?: string }> {
  if (!isSupportedCourseFile(picked.name)) return { error: `${COURSE_FILE_TYPES_LABEL} 파일만 올릴 수 있습니다.` };
  if (picked.size > MAX_COURSE_FILE_BYTES) return { error: `파일이 너무 큽니다. (최대 ${Math.floor(MAX_COURSE_FILE_BYTES / 1024 / 1024)}MB)` };
  try {
    return { file: { name: picked.name, mimeType: mimeTypeForCourseFile(picked.name, picked.type), data: await readAsBase64(picked) } };
  } catch {
    return { error: "파일을 읽지 못했습니다. 다시 시도해 주세요." };
  }
}

/** 업체 코스 원문을 텍스트로 붙여넣거나, 코스표 사진·PDF 파일을 올린다. */
export function CoursePasteField({ value, onChange, file, onFileChange }: Props) {
  const length = value.length;
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pickFile = async (picked: File | undefined) => {
    if (!picked) return;
    setError("");
    if (!isSupportedCourseFile(picked.name)) {
      setError(`${COURSE_FILE_TYPES_LABEL} 파일만 올릴 수 있습니다.`);
      return;
    }
    if (picked.size > MAX_COURSE_FILE_BYTES) {
      setError(`파일이 너무 큽니다. (최대 ${Math.floor(MAX_COURSE_FILE_BYTES / 1024 / 1024)}MB)`);
      return;
    }
    setLoading(true);
    try {
      const data = await readAsBase64(picked);
      onFileChange({ name: picked.name, mimeType: mimeTypeForCourseFile(picked.name, picked.type), data });
    } catch {
      setError("파일을 읽지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Field
      htmlFor="courseText"
      label="업체 코스·견적서 원문"
      hint="DAY 1, DAY 2처럼 일차가 구분된 코스를 그대로 붙여넣거나, 업체가 보내온 코스표·견적서 파일(사진·PDF·한글·워드·엑셀·텍스트)을 올리세요. 요금이 적혀 있으면 1인 요금·인원 기준·싱글차지·포함/불포함도 읽어 견적서의 ‘업체 견적 검증’에서 목표 원가와 비교합니다."
    >
      <textarea
        id="courseText"
        rows={file ? 4 : 10}
        value={value}
        maxLength={MAX_LENGTH}
        placeholder={
          file
            ? "파일 내용에 참고할 설명이 있으면 적어 주세요 (선택)"
            : "예)\nDAY 1\n✈️ 인천 출발\n↓\n방콕 도착\n↓\n🏨 파타야 5성급 리조트 체크인\n\nDAY 2\n🏝️ ① 산호섬\n↓\n🛕 ② 진리의 성전"
        }
        onChange={(e) => onChange(e.target.value)}
        // 긴 원문은 붙여넣기를 직접 받아 한 번에 넣는다 (브라우저 기본 붙여넣기는 1만 자에 수 초 멈춤) · 원문이라 맞춤법 검사 끔
        onPaste={fastPaste(onChange, { maxLength: MAX_LENGTH })}
        spellCheck={false}
        className={`${inputClass} resize-y font-mono text-xs leading-5`}
      />
      <p className="mt-1 text-right text-[11px] tabular-nums text-slate-400">
        {length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}자
      </p>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={COURSE_FILE_ACCEPT}
          className="hidden"
          aria-label="코스표 파일 선택"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            void pickFile(picked);
          }}
        />
        {file ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700">
            <FileText className="h-3.5 w-3.5" aria-hidden />
            {file.name}
            <button type="button" onClick={() => onFileChange(null)} aria-label="첨부 파일 제거" className="rounded p-0.5 hover:bg-indigo-100">
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Paperclip className="h-3.5 w-3.5" aria-hidden />}
            {loading ? "읽는 중..." : "코스표 파일 올리기"}
          </button>
        )}
      </div>
      {!file && <p className="mt-1 text-[11px] text-slate-400">{COURSE_FILE_TYPES_LABEL} 올릴 수 있습니다 (최대 {Math.floor(MAX_COURSE_FILE_BYTES / 1024 / 1024)}MB).</p>}
      {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
    </Field>
  );
}
