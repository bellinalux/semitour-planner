"use client";

import { ChevronDown } from "lucide-react";
import { OPERATING_MODELS, PRODUCT_TIERS } from "@/lib/packageRules";
import type { OperatingModel, ProductTier, TravelType, TripInput } from "@/types";
import { generalTravelType } from "./PackageKindFields";

interface Chip {
  id: string;
  label: string;
  model: OperatingModel;
  tier: ProductTier;
  travelType?: TravelType;
}

/** 자주 파는 상품 유형 — 운영 방식·등급(·고객 유형)을 한 번에 고른다 */
export const PRODUCT_CHIPS: Chip[] = [
  { id: "semi", label: "세미패키지", model: "semi", tier: "standard" },
  { id: "full", label: "풀패키지", model: "full", tier: "standard" },
  { id: "premium", label: "프리미엄 패키지", model: "full", tier: "premium" },
  { id: "private", label: "단독(프라이빗)", model: "private", tier: "premium" },
  { id: "senior", label: "효도 관광", model: "full", tier: "premium", travelType: "senior" },
  { id: "honeymoon", label: "허니문", model: "private", tier: "premium", travelType: "honeymoon" },
  { id: "small", label: "소규모 그룹", model: "small_group", tier: "standard" },
  { id: "airtel", label: "에어텔", model: "airtel", tier: "standard" },
];

const SPECIAL: TravelType[] = ["senior", "honeymoon"];

/** 지금 입력이 어느 칩과 같은지 (같은 게 없으면 null) */
export function activeChip(input: Pick<TripInput, "operatingModel" | "productTier" | "travelType">): Chip | null {
  return (
    PRODUCT_CHIPS.find(
      (c) =>
        c.model === input.operatingModel &&
        (c.model === "airtel" || c.tier === input.productTier) &&
        (c.travelType ? input.travelType === c.travelType : !SPECIAL.includes(input.travelType)),
    ) ?? null
  );
}

/** 칩을 골랐을 때 바뀌는 값 */
export function chipPatch(c: Chip, input: Pick<TripInput, "travelType">): Partial<TripInput> {
  const travelType = c.travelType ?? (SPECIAL.includes(input.travelType) || input.travelType === "semi" || input.travelType === "package" ? generalTravelType(c.model) : input.travelType);
  return { operatingModel: c.model, productTier: c.tier, travelType };
}

/** 지금 조건 한 줄 — 「해외 · 세미패키지 · 스탠다드」 */
export function conditionLine(input: TripInput): string {
  const model = OPERATING_MODELS.find((m) => m.id === input.operatingModel)?.label ?? "";
  const tier = input.operatingModel === "airtel" ? "" : (PRODUCT_TIERS.find((t) => t.id === input.productTier)?.label ?? "");
  const who = input.travelType === "senior" ? "시니어" : input.travelType === "honeymoon" ? "신혼" : input.travelType === "accessible" ? "무장애" : "";
  return [input.tripScope === "domestic" ? "국내" : "해외", model, tier, who].filter(Boolean).join(" · ");
}

/** 상품 유형 칩 한 줄 + 「조건 바꾸기」(운영 방식·등급·국내/해외·출발지·템플릿 등 자세한 선택) */
export function ProductTypeChips({ input, onChange, open, onToggle }: { input: TripInput; onChange: (patch: Partial<TripInput>) => void; open: boolean; onToggle: () => void }) {
  const on = activeChip(input);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span id="product-type-label" className="text-xs font-semibold text-slate-700">
          상품 유형
        </span>
        <span className="truncate text-[11px] text-slate-500">{conditionLine(input)}</span>
      </div>
      <div role="radiogroup" aria-labelledby="product-type-label" className="flex flex-wrap gap-1.5">
        {PRODUCT_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on?.id === c.id}
            onClick={() => onChange(chipPatch(c, input))}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${on?.id === c.id ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-indigo-400"}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="trip-conditions"
        className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        조건 바꾸기 <span className="font-normal text-slate-500">(운영 방식·등급·국내/해외·출발지·회사 템플릿·테마)</span>
      </button>
    </div>
  );
}
