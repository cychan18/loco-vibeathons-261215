import { DEFAULT_PARAMS, type EngineParams } from "./params";
import { roundTowardZero } from "./round";

function formatPlain(value: number): string {
  const nearest = Math.round(value);
  if (Math.abs(value - nearest) <= 1e-8) return String(nearest);
  for (let places = 1; places <= 8; places += 1) {
    const factor = 10 ** places;
    const scaled = value * factor;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) <= 1e-8 * factor) {
      return (rounded / factor).toFixed(places);
    }
  }
  return String(value);
}

/** One decimal when the average itself lands on a tenth, including `1.0`. */
function formatDailyAvg(value: number): string {
  const factor = 10;
  const scaled = value * factor;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) <= 1e-8 * factor) {
    return (rounded / factor).toFixed(1);
  }
  return formatPlain(value);
}

export function surgeReasons(
  requestedQty: number,
  centralPhysical: number,
  kioskDailyAvg: number,
  params: EngineParams = DEFAULT_PARAMS,
): string[] {
  const alpha = params.ALPHA_SPIKE;
  const beta = params.BETA_SPIKE;
  const reasons: string[] = [];
  if (requestedQty > alpha * centralPhysical) {
    reasons.push(
      `申請量 ${formatPlain(requestedQty)} > 中央現存 ${formatPlain(centralPhysical)} × ${formatPlain(alpha)}`,
    );
  }
  if (requestedQty > beta * kioskDailyAvg) {
    reasons.push(
      `申請量 ${formatPlain(requestedQty)} > 站點日均 ${formatDailyAvg(kioskDailyAvg)} × ${formatPlain(beta)}`,
    );
  }
  return reasons;
}

export function isSurge(
  requestedQty: number,
  centralPhysical: number,
  kioskDailyAvg: number,
  params: EngineParams = DEFAULT_PARAMS,
): boolean {
  const alpha = params.ALPHA_SPIKE;
  const beta = params.BETA_SPIKE;
  return (
    requestedQty > alpha * centralPhysical ||
    requestedQty > beta * kioskDailyAvg
  );
}

/** J. N is the caller-supplied count of existing request rows for the part. N = 0 yields 0. */
export function fairShareFloor(
  centralPhysical: number,
  safetyStockQty: number,
  requestCount: number,
): number {
  if (requestCount === 0) return 0;
  const share = (centralPhysical - safetyStockQty) / requestCount;
  return Math.max(0, roundTowardZero(share));
}

export function suggestedFirstQty(
  surge: boolean,
  requestedQty: number,
  fairShare: number,
): number {
  if (!surge) return requestedQty;
  return Math.min(requestedQty, Math.max(1, fairShare));
}

export function unfulfilledGap(requestedQty: number, suggestedQty: number): number {
  return requestedQty - suggestedQty;
}

export function transferLabel(gap: number): string | null {
  if (gap > 0) return "待補發，可登記站點互調";
  return null;
}
