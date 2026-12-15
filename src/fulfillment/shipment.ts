import type { RequestStatus } from "../engine";

export function approvedQtyError(approvedQty: number, requestedQty: number): string | null {
  if (!Number.isInteger(approvedQty) || approvedQty < 1 || approvedQty > requestedQty) {
    return "批准數量必須是 1 至申請量的整數";
  }
  return null;
}

export function rejectBlock(status: RequestStatus): string | null {
  if (status !== "pending") return "只有待審申請可以拒絕";
  return null;
}

export function shipBlock(input: {
  status: RequestStatus;
  approvedQty: number;
  requestedQty: number;
  centralPhysical: number;
  kioskActive: boolean;
}): string | null {
  if (input.status !== "approved") return "只有已批核的申請可以出貨";
  const qtyError = approvedQtyError(input.approvedQty, input.requestedQty);
  if (qtyError) return qtyError;
  if (!input.kioskActive) return "目的站未啟用，不能出貨";
  if (!Number.isInteger(input.centralPhysical) || input.centralPhysical < input.approvedQty) {
    return "中央倉現貨不足";
  }
  return null;
}

export function transitBlock(status: RequestStatus): string | null {
  if (status !== "shipped") return "只有已出貨的申請可以標為途中";
  return null;
}

export function receiveBlock(input: {
  status: RequestStatus;
  received: boolean;
  kioskMatches: boolean;
  kioskActive: boolean;
}): string | null {
  if (input.status !== "in_transit") return "只有途中的申請可以收貨";
  if (input.received) return "這筆申請已經收貨";
  if (!input.kioskMatches) return "這筆貨不屬於所選站點";
  if (!input.kioskActive) return "目的站未啟用，不能收貨";
  return null;
}
