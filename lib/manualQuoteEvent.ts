import type { ManualSeed } from "./manualQuote";

/** 다른 화면(웹 견적 요청 등)에서 수기 견적서를 새로 열 때 보내는 이벤트 */
export const MANUAL_QUOTE_EVENT = "semitour:manual-quote";

export function openManualQuote(seed: ManualSeed) {
  window.dispatchEvent(new CustomEvent<ManualSeed>(MANUAL_QUOTE_EVENT, { detail: seed }));
}
