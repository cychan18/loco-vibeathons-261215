import {
  categoryK,
  type EngineParams,
  DEFAULT_PARAMS,
  type PartCategory,
} from "./params";
import { roundHalfUp, roundUp } from "./round";

export type HealthStatus = "CRITICAL_RISK" | "WARNING_REORDER" | "HEALTHY";

export type RequestStatus =
  | "pending"
  | "approved"
  | "shipped"
  | "in_transit"
  | "received"
  | "rejected"
  | "dispatched";

export type CommitRequest = {
  status: RequestStatus;
  requestedQty: number;
  approvedQty?: number;
};

export function safetyStock(
  category: PartCategory,
  dailyDemand: number,
  leadTimeDays: number,
  params: EngineParams = DEFAULT_PARAMS,
): number {
  const k = categoryK(category, params);
  return roundUp(k * dailyDemand * Math.sqrt(leadTimeDays));
}

export function reorderPoint(
  dailyDemand: number,
  leadTimeDays: number,
  safetyStockQty: number,
): number {
  return roundUp(dailyDemand * leadTimeDays + safetyStockQty);
}

export function targetMaxStock(
  dailyDemand: number,
  safetyStockQty: number,
  params: EngineParams = DEFAULT_PARAMS,
): number {
  return roundUp(dailyDemand * params.TARGET_DAYS + safetyStockQty);
}

/** Pending commits requested_qty. Approved commits approved_qty. Shipped, in transit, received, rejected, and legacy dispatched commit nothing. */
export function committedQuantity(requests: readonly CommitRequest[]): number {
  let total = 0;
  for (const request of requests) {
    if (request.status === "pending") total += request.requestedQty;
    else if (request.status === "approved") total += request.approvedQty ?? 0;
  }
  return total;
}

export function effectiveInventory(
  centralPhysical: number,
  inTransit: number,
  committed: number,
): number {
  return centralPhysical + inTransit - committed;
}

export function reorderQuantity(
  effectiveInventoryQty: number,
  reorderPointQty: number,
  targetMax: number,
): number {
  if (effectiveInventoryQty <= reorderPointQty) {
    return Math.max(0, targetMax - effectiveInventoryQty);
  }
  return 0;
}

export function healthStatus(
  effectiveInventoryQty: number,
  safetyStockQty: number,
  reorderPointQty: number,
): HealthStatus {
  if (effectiveInventoryQty <= safetyStockQty) return "CRITICAL_RISK";
  if (effectiveInventoryQty <= reorderPointQty) return "WARNING_REORDER";
  return "HEALTHY";
}

export function daysOfCover(
  effectiveInventoryQty: number,
  dailyDemand: number,
): number {
  return effectiveInventoryQty / dailyDemand;
}

export function displayDaysOfCover(
  effectiveInventoryQty: number,
  dailyDemand: number,
): number {
  return roundHalfUp(daysOfCover(effectiveInventoryQty, dailyDemand), 4);
}

/** Overdue uses the unrounded EI / D ratio. */
export function reorderOverdue(
  effectiveInventoryQty: number,
  dailyDemand: number,
  leadTimeDays: number,
): boolean {
  return daysOfCover(effectiveInventoryQty, dailyDemand) <= leadTimeDays;
}

export function healthRatio(
  effectiveInventoryQty: number,
  reorderPointQty: number,
): number {
  return roundHalfUp(effectiveInventoryQty / reorderPointQty, 3);
}
