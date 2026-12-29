"use client";

import { openManualQuote } from "@/lib/manualQuoteEvent";
import { AlertTriangle, Check, FolderOpen, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCloudPlans } from "@/hooks/useCloudPlans";
import { useSavedPlans } from "@/hooks/useSavedPlans";
import { dayItems } from "@/lib/itinerary";
import { SavedPlanEntry } from "./SavedPlanEntry";
import { CostAuditBox } from "./CostAuditBox";
import { useBookings } from "@/hooks/useBookings";
import { wonByPlanName } from "@/lib/salesStats";
import { buttonClass, SaveCurrentSection, StoreSelector, type StoreKind } from "./saved/SaveSections";
import type { DayPlan, ItineraryItem } from "@/types";
import {
  fileNameFor,
  indexEntryOf,
  MAX_FILE_BYTES,
  newPlanId,
  parsePlanFile,
  serializePlanFile,
  suggestPlanName,
  type PlanIndexEntry,
  type PlanSnapshot,
  type SavedPlan,
} from "@/lib/workspace";

interface Props {
  /** 지금 화면에 있는 작업 전체 */
  snapshot: PlanSnapshot;
  onLoad: (snapshot: PlanSnapshot) => void;
  /** 다른 저장 일정에서 하루만 골라, 지금 만드는 일정의 새 날짜로 가져온다 */
  onImportDay: (items: ItineraryItem[], theme: string) => void;
}

interface Notice {
  kind: "ok" | "error";
  text: string;
}

const STORE_PREF_KEY = "semitour-planner:store:v1";

function readStorePref(): StoreKind {
  try {
    return localStorage.getItem(STORE_PREF_KEY) === "cloud" ? "cloud" : "local";
  } catch {
    return "local";
  }
}

function download(plan: SavedPlan) {
  const url = URL.createObjectURL(new Blob([serializePlanFile(plan)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFor(plan.name);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SavedPlansMenu({ snapshot, onLoad, onImportDay }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const local = useSavedPlans();
  const cloud = useCloudPlans();
  const [open, setOpen] = useState(false);
  const [preferred, setPreferred] = useState<StoreKind>("local");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  /** 마지막으로 저장하거나 불러온 시점의 작업 지문. 이후 바뀌었으면 "저장 안 된 변경"으로 본다. */
  const [baseline, setBaseline] = useState<string | null>(null);
  /** 불러온 직후 화면 상태가 반영되면 그 시점을 기준선으로 삼는다 */
  const syncBaselineRef = useRef(false);
  /** 불러오기·삭제 확인을 기다리는 항목 */
  const [pending, setPending] = useState<{ id: string; action: "load" | "delete" } | null>(null);
  /** 서버와 통신 중인 작업 (중복 클릭 방지) */
  const [busy, setBusy] = useState(false);
  /** "날짜만 가져오기"를 펼쳐 둔 항목과, 그 항목의 날짜 목록(불러온 뒤 캐시) */
  const [importOpenId, setImportOpenId] = useState<string | null>(null);
  const [importDays, setImportDays] = useState<Record<string, { theme: string; items: ItineraryItem[] }[]>>({});
  const [importLoadingId, setImportLoadingId] = useState<string | null>(null);

  const bookings = useBookings("");
  const store: StoreKind = preferred === "cloud" && cloud.status !== "unavailable" ? "cloud" : "local";
  // 성약(예약 관리에서 계약 이후)이 많은 일정 = 잘 팔린 코스를 위로
  const won = useMemo(() => wonByPlanName(bookings.list ?? []), [bookings.list]);
  const entries: PlanIndexEntry[] = useMemo(() => {
    const list = store === "cloud" ? cloud.plans : local.plans.map(indexEntryOf);
    return [...list].sort((a, b) => (won.get(b.name) ?? 0) - (won.get(a.name) ?? 0));
  }, [store, cloud.plans, local.plans, won]);

  const currentKey = useMemo(() => JSON.stringify(snapshot), [snapshot]);
  const hasWork = snapshot.days.length > 0;
  const dirty = hasWork && currentKey !== baseline;

  useEffect(() => {
    if (!syncBaselineRef.current) return;
    syncBaselineRef.current = false;
    setBaseline(currentKey);
  }, [currentKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const chooseStore = (next: StoreKind) => {
    setPreferred(next);
    setNotice(null);
    setPending(null);
    try {
      localStorage.setItem(STORE_PREF_KEY, next);
    } catch {
      // 저장소를 쓸 수 없으면 이번 화면에서만 기억한다
    }
  };

  const openDialog = () => {
    setName((prev) => prev || suggestPlanName(snapshot.input, snapshot.meta));
    setNotice(null);
    setPending(null);
    setPreferred(readStorePref());
    void cloud.refresh();
    void bookings.refresh();
    setOpen(true);
  };

  const trimmed = name.trim();
  const sameName = entries.find((p) => p.name === trimmed);
  const where = store === "cloud" ? "서버" : "이 브라우저";

  /** 현재 저장소에 한 건을 저장한다. 성공하면 null, 실패하면 오류 문장. */
  const persist = async (plan: { id: string; name: string; snapshot: PlanSnapshot }): Promise<string | null> => {
    if (store === "cloud") return cloud.save(plan.id, plan.name, plan.snapshot);
    const result = local.save(plan);
    return result.ok ? null : result.error;
  };

  const getFull = async (id: string): Promise<{ plan: SavedPlan } | { error: string }> => {
    if (store === "cloud") return cloud.fetchPlan(id);
    const plan = local.plans.find((p) => p.id === id);
    return plan ? { plan } : { error: "저장된 일정을 찾지 못했습니다." };
  };

  const handleSave = async () => {
    if (!trimmed || busy) return;
    setBusy(true);
    const error = await persist({ id: sameName?.id ?? newPlanId(), name: trimmed, snapshot });
    setBusy(false);
    if (error) {
      setNotice({ kind: "error", text: error });
      return;
    }
    setBaseline(currentKey);
    setNotice({
      kind: "ok",
      text: `"${trimmed}"${sameName ? "에 덮어썼습니다" : "로 저장했습니다"} (${where}${store === "cloud" ? " · 다른 기기에서도 보입니다" : ""}).`,
    });
  };

  const handleExportCurrent = () => {
    download({ id: newPlanId(), name: trimmed || suggestPlanName(snapshot.input, snapshot.meta), savedAt: new Date().toISOString(), snapshot });
  };

  const handleDownload = async (id: string) => {
    const res = await getFull(id);
    if ("error" in res) setNotice({ kind: "error", text: res.error });
    else download(res.plan);
  };

  const handleLoad = async (id: string) => {
    if (busy) return;
    setBusy(true);
    const res = await getFull(id);
    setBusy(false);
    if ("error" in res) {
      setNotice({ kind: "error", text: res.error });
      setPending(null);
      return;
    }
    onLoad(res.plan.snapshot);
    syncBaselineRef.current = true;
    setName(res.plan.name);
    setPending(null);
    setNotice(null);
    setOpen(false);
  };

  const toggleImport = async (entry: PlanIndexEntry) => {
    if (importOpenId === entry.id) {
      setImportOpenId(null);
      return;
    }
    setImportOpenId(entry.id);
    if (importDays[entry.id]) return;
    setImportLoadingId(entry.id);
    const res = await getFull(entry.id);
    setImportLoadingId(null);
    if ("error" in res) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    const { days, pmChoice } = res.plan.snapshot;
    const preview = days.map((d: DayPlan) => ({ theme: `DAY ${d.day} · ${d.theme}`, items: dayItems(d, pmChoice) }));
    setImportDays((prev) => ({ ...prev, [entry.id]: preview }));
  };

  const handleImportDay = (theme: string, items: ItineraryItem[]) => {
    onImportDay(items, theme);
    setNotice({ kind: "ok", text: `"${theme}"을(를) 지금 일정의 새 날짜로 가져왔습니다.` });
    setImportOpenId(null);
  };

  const handleDelete = async (entry: PlanIndexEntry) => {
    if (busy) return;
    setBusy(true);
    let error: string | null = null;
    if (store === "cloud") error = await cloud.remove(entry.id);
    else local.remove(entry.id);
    setBusy(false);
    setPending(null);
    setNotice(error ? { kind: "error", text: error } : { kind: "ok", text: `"${entry.name}"을(를) 삭제했습니다.` });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setNotice({ kind: "error", text: "파일이 너무 큽니다 (5MB 이하만 가져올 수 있어요)." });
      return;
    }
    const parsed = parsePlanFile(await file.text());
    if ("error" in parsed) {
      setNotice({ kind: "error", text: parsed.error });
      return;
    }
    // 같은 id가 이미 있으면 덮어쓰지 않고 새 항목으로 들여온다
    setBusy(true);
    const error = await persist({ id: newPlanId(), name: parsed.plan.name, snapshot: parsed.plan.snapshot });
    setBusy(false);
    setNotice(
      error
        ? { kind: "error", text: error }
        : { kind: "ok", text: `"${parsed.plan.name}"을(를) 가져왔습니다. 아래 목록에서 불러오기를 눌러 여세요.` },
    );
  };

  return (
    <>
      <button type="button" onClick={openDialog} className={buttonClass} aria-haspopup="dialog">
        <FolderOpen className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">저장·불러오기</span>
        {dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="저장하지 않은 변경이 있습니다" aria-label="저장하지 않은 변경 있음" />}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="saved-plans-title"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false); // 바깥(배경)을 누르면 닫는다
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 id="saved-plans-title" className="text-sm font-semibold text-slate-900">
              일정 저장·불러오기
            </h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="닫기" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </header>

          <div className="space-y-4 overflow-y-auto p-4">
            <p className="flex flex-wrap items-center gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              수기 견적서는 따로 저장됩니다.
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openManualQuote({ openList: true });
                }}
                className="font-semibold text-indigo-700 underline"
              >
                수기 견적서 불러오기
              </button>
            </p>
            <StoreSelector store={store} preferred={preferred} cloud={cloud} onChoose={chooseStore} />

            <SaveCurrentSection
              where={where}
              name={name}
              onName={setName}
              busy={busy}
              sameName={Boolean(sameName)}
              hasWork={hasWork}
              onSave={() => void handleSave()}
              onExport={handleExportCurrent}
              onFile={(file) => void handleFile(file)}
            />

            {notice && (
              <p
                role={notice.kind === "error" ? "alert" : "status"}
                className={`flex items-start gap-1.5 rounded-md px-2.5 py-2 text-[11px] leading-4 ${
                  notice.kind === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {notice.kind === "error" ? <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> : <Check className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />}
                {notice.text}
              </p>
            )}

            {entries.length > 0 && (
              <CostAuditBox
                plans={entries.map((e) => ({ id: e.id, name: e.name }))}
                loadInput={async (id) => {
                  const r = await getFull(id);
                  return "plan" in r ? r.plan.snapshot.input : null;
                }}
              />
            )}

            <section aria-label="저장된 일정" className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-700">
                저장된 일정 ({entries.length}) · {where}
              </h3>
              {entries.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-6 text-center text-xs text-slate-500">
                  저장된 일정이 없습니다. 위에서 이름을 정해 저장하세요.
                </p>
              ) : (
                <ul className="space-y-2">
                  {entries.map((entry) => (
                    <SavedPlanEntry
                      key={entry.id}
                      entry={entry}
                      won={won.get(entry.name) ?? 0}
                      confirming={pending?.id === entry.id ? pending.action : null}
                      busy={busy}
                      dirty={dirty}
                      isCloud={store === "cloud"}
                      importDays={importOpenId === entry.id ? importDays[entry.id] : undefined}
                      importLoading={importLoadingId === entry.id}
                      onAsk={(action) => setPending({ id: entry.id, action })}
                      onCancel={() => setPending(null)}
                      onLoad={() => void handleLoad(entry.id)}
                      onDelete={() => void handleDelete(entry)}
                      onDownload={() => void handleDownload(entry.id)}
                      onToggleImport={() => void toggleImport(entry)}
                      onImportDay={handleImportDay}
                    />
                  ))}
                </ul>
              )}
            </section>

            <p className="text-[11px] leading-4 text-slate-400">
              {store === "cloud"
                ? "서버 저장은 같은 접속 코드를 쓰는 모든 사람이 함께 보고 고칠 수 있는 공용 보관함입니다."
                : "이 브라우저 저장은 이 기기의 이 브라우저에서만 보입니다. 다른 기기에서 쓰려면 서버 저장을 쓰거나 파일로 내려받으세요."}
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
