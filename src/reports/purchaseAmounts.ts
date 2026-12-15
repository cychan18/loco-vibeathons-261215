import { hongKongCalendarDate } from "./calendar";

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "partial"
  | "received"
  | "cancelled";

export type PurchaseAmountOrder = {
  poId: string;
  supplierId: string;
  supplierName: string;
  partId: string;
  partName: string;
  orderedQty: number;
  receivedQty: number;
  unitPriceHkd: number;
  status: PurchaseOrderStatus;
  createdAt: number;
};

export type PurchaseAmountRange = {
  from?: string;
  to?: string;
};

export type PurchaseAmountLine = PurchaseAmountOrder & {
  ordered: number;
  received: number;
  outstanding: number;
  excluded: boolean;
};

export type SupplierAmount = {
  supplierId: string;
  supplierName: string;
  ordered: number;
  received: number;
  outstanding: number;
};

export type PartAmount = {
  partId: string;
  partName: string;
  ordered: number;
  received: number;
  outstanding: number;
};

export type PurchaseAmounts = {
  orderedTotal: number;
  receivedTotal: number;
  outstandingTotal: number;
  bySupplier: SupplierAmount[];
  byPart: PartAmount[];
  lines: PurchaseAmountLine[];
};

type Money = {
  ordered: number;
  received: number;
  outstanding: number;
};

function bound(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function inRange(createdAt: number, range: PurchaseAmountRange | undefined): boolean {
  if (!range) return true;
  const date = hongKongCalendarDate(createdAt);
  const from = bound(range.from);
  const to = bound(range.to);
  if (from !== undefined && date < from) return false;
  if (to !== undefined && date > to) return false;
  return true;
}

function lineMoney(order: PurchaseAmountOrder): Money {
  return {
    ordered: order.orderedQty * order.unitPriceHkd,
    received: order.receivedQty * order.unitPriceHkd,
    outstanding: (order.orderedQty - order.receivedQty) * order.unitPriceHkd,
  };
}

function compareOrderedThenId(
  a: { ordered: number; id: string },
  b: { ordered: number; id: string },
): number {
  if (b.ordered !== a.ordered) return b.ordered - a.ordered;
  return a.id.localeCompare(b.id);
}

export function purchaseAmounts(
  orders: readonly PurchaseAmountOrder[],
  range?: PurchaseAmountRange,
): PurchaseAmounts {
  let orderedTotal = 0;
  let receivedTotal = 0;
  let outstandingTotal = 0;
  const suppliers = new Map<string, SupplierAmount>();
  const parts = new Map<string, PartAmount>();
  const lines: PurchaseAmountLine[] = [];

  for (const order of orders) {
    if (!inRange(order.createdAt, range)) continue;
    const money = lineMoney(order);
    const excluded = order.status === "cancelled";
    lines.push({ ...order, ...money, excluded });
    if (excluded) continue;

    orderedTotal += money.ordered;
    receivedTotal += money.received;
    outstandingTotal += money.outstanding;

    const supplier = suppliers.get(order.supplierId) ?? {
      supplierId: order.supplierId,
      supplierName: order.supplierName,
      ordered: 0,
      received: 0,
      outstanding: 0,
    };
    supplier.supplierName = order.supplierName;
    supplier.ordered += money.ordered;
    supplier.received += money.received;
    supplier.outstanding += money.outstanding;
    suppliers.set(order.supplierId, supplier);

    const part = parts.get(order.partId) ?? {
      partId: order.partId,
      partName: order.partName,
      ordered: 0,
      received: 0,
      outstanding: 0,
    };
    part.partName = order.partName;
    part.ordered += money.ordered;
    part.received += money.received;
    part.outstanding += money.outstanding;
    parts.set(order.partId, part);
  }

  return {
    orderedTotal,
    receivedTotal,
    outstandingTotal,
    bySupplier: [...suppliers.values()].sort((a, b) =>
      compareOrderedThenId(
        { ordered: a.ordered, id: a.supplierId },
        { ordered: b.ordered, id: b.supplierId },
      ),
    ),
    byPart: [...parts.values()].sort((a, b) =>
      compareOrderedThenId(
        { ordered: a.ordered, id: a.partId },
        { ordered: b.ordered, id: b.partId },
      ),
    ),
    lines,
  };
}
