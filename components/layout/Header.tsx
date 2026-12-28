import Image from "next/image";
import { DEFAULT_LOGO } from "@/lib/company";
import { APP_VERSION } from "@/lib/version";
import { StudioSwitcher } from "./StudioSwitcher";

export function Header({ actions }: { actions?: React.ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <span className="flex h-10 w-[3.25rem] shrink-0 items-center justify-center">
          <Image src={DEFAULT_LOGO} alt="스케치북트래블 로고" width={160} height={121} className="h-10 w-auto object-contain" priority />
        </span>
        {/* 좁은 화면(휴대폰)에서는 제목·버전을 숨기고 로고만 둔다 — 오른쪽 메뉴 자리를 위해 */}
        <div className="hidden leading-tight sm:block">
          <h1 className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-slate-900">
            세미투어 플래너
            <span
              className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-indigo-700 tabular-nums"
              title="마지막 수정 날짜와 번호"
            >
              {APP_VERSION}
            </span>
          </h1>
          <p className="hidden text-[11px] text-slate-500 sm:block">기획 · 견적 자동화</p>
        </div>
        {/* 우리가 만든 다른 스튜디오(상세페이지·쇼츠)로 바로 가기 */}
        <StudioSwitcher />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {actions}
        <span className="hidden rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 sm:inline">MVP</span>
      </div>
    </header>
  );
}
