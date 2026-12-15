import { describe, expect, it } from "vitest";
import { purchaseAmounts, type PurchaseAmountOrder } from "./purchaseAmounts";

const HISTORICAL: PurchaseAmountOrder[] = [
  {
    poId: "PO-20261118-01",
    supplierId: "SUP-A",
    supplierName: "供應商 A",
    partId: "BP-001",
    partName: "前煞車線與套管 (Brake Cable)",
    orderedQty: 40,
    receivedQty: 40,
    unitPriceHkd: 25,
    status: "received",
    createdAt: Date.parse("2026-11-18T10:00:00+08:00"),
  },
  {
    poId: "PO-20261120-01",
    supplierId: "SUP-OS",
    supplierName: "海外特約廠",
    partId: "BP-005",
    partName: "變速指撥控制器 (Shifter Grip 3-Speed)",
    orderedQty: 6,
    receivedQty: 0,
    unitPriceHkd: 210,
    status: "cancelled",
    createdAt: Date.parse("2026-11-20T16:00:00+08:00"),
  },
  {
    poId: "PO-20261125-01",
    supplierId: "SUP-A",
    supplierName: "供應商 A",
    partId: "BP-002",
    partName: '內胎 26吋 (Inner Tube 26")',
    orderedQty: 80,
    receivedQty: 80,
    unitPriceHkd: 12,
    status: "received",
    createdAt: Date.parse("2026-11-25T14:30:00+08:00"),
  },
  {
    poId: "PO-20261128-01",
    supplierId: "SUP-OS",
    supplierName: "海外特約廠",
    partId: "BP-004",
    partName: "智能車鎖總成 (Smart Lock Assembly)",
    orderedQty: 10,
    receivedQty: 10,
    unitPriceHkd: 480,
    status: "received",
    createdAt: Date.parse("2026-11-28T09:15:00+08:00"),
  },
];

describe("purchaseAmounts historical orders", () => {
  it("totals 6760 / 6760 / 0 and keeps the cancelled line out of the sums", () => {
    const result = purchaseAmounts(HISTORICAL);

    expect(result.orderedTotal).toBe(6760);
    expect(result.receivedTotal).toBe(6760);
    expect(result.outstandingTotal).toBe(0);
    expect(result.bySupplier).toEqual([
      {
        supplierId: "SUP-OS",
        supplierName: "海外特約廠",
        ordered: 4800,
        received: 4800,
        outstanding: 0,
      },
      {
        supplierId: "SUP-A",
        supplierName: "供應商 A",
        ordered: 1960,
        received: 1960,
        outstanding: 0,
      },
    ]);
    expect(result.byPart).toEqual([
      {
        partId: "BP-004",
        partName: "智能車鎖總成 (Smart Lock Assembly)",
        ordered: 4800,
        received: 4800,
        outstanding: 0,
      },
      {
        partId: "BP-001",
        partName: "前煞車線與套管 (Brake Cable)",
        ordered: 1000,
        received: 1000,
        outstanding: 0,
      },
      {
        partId: "BP-002",
        partName: '內胎 26吋 (Inner Tube 26")',
        ordered: 960,
        received: 960,
        outstanding: 0,
      },
    ]);
    expect(result.lines.map((line) => line.poId)).toEqual([
      "PO-20261118-01",
      "PO-20261120-01",
      "PO-20261125-01",
      "PO-20261128-01",
    ]);
    expect(result.lines.find((line) => line.poId === "PO-20261120-01")).toEqual({
      ...HISTORICAL[1],
      ordered: 1260,
      received: 0,
      outstanding: 1260,
      excluded: true,
    });
    expect(result.byPart.some((part) => part.partId === "BP-005")).toBe(false);
  });

  it("treats a blank from/to as no date bound", () => {
    expect(purchaseAmounts(HISTORICAL, { from: "", to: "  " })).toEqual(
      purchaseAmounts(HISTORICAL),
    );
    expect(purchaseAmounts(HISTORICAL, {})).toEqual(purchaseAmounts(HISTORICAL));
  });

  it("drops one included order outside the window and keeps the in-window cancellation on lines only", () => {
    const result = purchaseAmounts(HISTORICAL, {
      from: "2026-11-20",
      to: "2026-11-28",
    });

    expect(result.orderedTotal).toBe(5760);
    expect(result.receivedTotal).toBe(5760);
    expect(result.outstandingTotal).toBe(0);
    expect(result.lines.map((line) => line.poId)).toEqual([
      "PO-20261120-01",
      "PO-20261125-01",
      "PO-20261128-01",
    ]);
    expect(result.lines.find((line) => line.poId === "PO-20261120-01")?.excluded).toBe(
      true,
    );
    expect(result.bySupplier).toEqual([
      {
        supplierId: "SUP-OS",
        supplierName: "海外特約廠",
        ordered: 4800,
        received: 4800,
        outstanding: 0,
      },
      {
        supplierId: "SUP-A",
        supplierName: "供應商 A",
        ordered: 960,
        received: 960,
        outstanding: 0,
      },
    ]);
    expect(result.byPart.map((part) => part.partId)).toEqual(["BP-004", "BP-002"]);
    expect(result.lines.some((line) => line.poId === "PO-20261118-01")).toBe(false);
  });

  it("keeps a cancellation that is the only order inside the window off the totals", () => {
    const result = purchaseAmounts(HISTORICAL, {
      from: "2026-11-20",
      to: "2026-11-20",
    });

    expect(result.orderedTotal).toBe(0);
    expect(result.receivedTotal).toBe(0);
    expect(result.outstandingTotal).toBe(0);
    expect(result.bySupplier).toEqual([]);
    expect(result.byPart).toEqual([]);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatchObject({
      poId: "PO-20261120-01",
      excluded: true,
      ordered: 1260,
    });
  });

  it("uses the Hong Kong calendar date, including a UTC timestamp after 16:00", () => {
    const edge: PurchaseAmountOrder = {
      poId: "PO-EDGE",
      supplierId: "SUP-A",
      supplierName: "供應商 A",
      partId: "BP-003",
      partName: "外胎",
      orderedQty: 1,
      receivedQty: 1,
      unitPriceHkd: 10,
      status: "received",
      createdAt: Date.parse("2026-11-19T16:00:00.000Z"),
    };

    expect(purchaseAmounts([edge], { from: "2026-11-20", to: "2026-11-20" }).orderedTotal).toBe(
      10,
    );
    expect(purchaseAmounts([edge], { to: "2026-11-19" }).lines).toEqual([]);
  });
});

describe("purchaseAmounts status and sort", () => {
  function order(
    overrides: Partial<PurchaseAmountOrder> & Pick<PurchaseAmountOrder, "poId" | "status">,
  ): PurchaseAmountOrder {
    return {
      supplierId: "SUP-A",
      supplierName: "供應商 A",
      partId: "BP-001",
      partName: "零件",
      orderedQty: 1,
      receivedQty: 0,
      unitPriceHkd: 5,
      createdAt: Date.parse("2026-12-01T00:00:00+08:00"),
      ...overrides,
    };
  }

  it("counts draft, sent, partial, and received, and excludes only cancelled", () => {
    const result = purchaseAmounts([
      order({ poId: "D", status: "draft", orderedQty: 10, receivedQty: 0 }),
      order({ poId: "S", status: "sent", orderedQty: 2, receivedQty: 0 }),
      order({ poId: "P", status: "partial", orderedQty: 10, receivedQty: 4 }),
      order({ poId: "R", status: "received", orderedQty: 1, receivedQty: 1 }),
      order({ poId: "C", status: "cancelled", orderedQty: 9, receivedQty: 0 }),
    ]);

    expect(result.orderedTotal).toBe(115);
    expect(result.receivedTotal).toBe(25);
    expect(result.outstandingTotal).toBe(90);
    expect(result.lines.find((line) => line.poId === "P")).toMatchObject({
      ordered: 50,
      received: 20,
      outstanding: 30,
      excluded: false,
    });
    expect(result.lines.find((line) => line.poId === "C")?.excluded).toBe(true);
    expect(result.byPart[0]?.ordered).toBe(115);
  });

  it("sorts equal ordered amounts by id", () => {
    const result = purchaseAmounts([
      order({
        poId: "1",
        status: "received",
        supplierId: "SUP-B",
        supplierName: "B",
        partId: "BP-010",
        orderedQty: 1,
        receivedQty: 1,
        unitPriceHkd: 10,
      }),
      order({
        poId: "2",
        status: "received",
        supplierId: "SUP-A",
        supplierName: "A",
        partId: "BP-002",
        orderedQty: 1,
        receivedQty: 1,
        unitPriceHkd: 10,
      }),
      order({
        poId: "3",
        status: "received",
        supplierId: "SUP-A",
        supplierName: "A",
        partId: "BP-001",
        orderedQty: 1,
        receivedQty: 1,
        unitPriceHkd: 10,
      }),
    ]);

    expect(result.bySupplier.map((row) => row.supplierId)).toEqual(["SUP-A", "SUP-B"]);
    expect(result.byPart.map((row) => row.partId)).toEqual(["BP-001", "BP-002", "BP-010"]);
  });
});
