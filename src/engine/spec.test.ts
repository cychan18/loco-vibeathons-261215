import { describe, expect, it } from "vitest";
import {
  DEFAULT_PARAMS,
  categoryK,
  committedQuantity,
  daysOfCover,
  displayDaysOfCover,
  effectiveInventory,
  fairShareFloor,
  healthRatio,
  healthStatus,
  isSurge,
  reorderOverdue,
  reorderPoint,
  reorderQuantity,
  roundHalfUp,
  roundUp,
  safetyStock,
  suggestedFirstQty,
  suggestKioskTransfer,
  surgeReasons,
  targetMaxStock,
  transferLabel,
  unfulfilledGap,
  type PartCategory,
} from "./index";

const TRANSFER_LABEL = "待補發，可登記站點互調";

type PartRow = {
  partId: string;
  category: PartCategory;
  leadTimeDays: number;
  dailyDemand: number;
  k: number;
  centralPhysical: number;
  inTransit: number;
  safetyStock: number;
  reorderPoint: number;
  targetMax: number;
  pending: number;
  effectiveInventory: number;
  status: "CRITICAL_RISK" | "WARNING_REORDER" | "HEALTHY";
  reorderQuantity: number;
  daysOfCover: string;
  overdue: boolean;
};

const PARTS: PartRow[] = [
  {
    partId: "BP-001",
    category: "standard",
    leadTimeDays: 5,
    dailyDemand: 12.0,
    k: 1.0,
    centralPhysical: 110,
    inTransit: 0,
    safetyStock: 27,
    reorderPoint: 87,
    targetMax: 387,
    pending: 45,
    effectiveInventory: 65,
    status: "WARNING_REORDER",
    reorderQuantity: 322,
    daysOfCover: "5.4167",
    overdue: false,
  },
  {
    partId: "BP-002",
    category: "standard",
    leadTimeDays: 3,
    dailyDemand: 20.0,
    k: 1.0,
    centralPhysical: 80,
    inTransit: 50,
    safetyStock: 35,
    reorderPoint: 95,
    targetMax: 635,
    pending: 60,
    effectiveInventory: 70,
    status: "WARNING_REORDER",
    reorderQuantity: 565,
    daysOfCover: "3.5000",
    overdue: false,
  },
  {
    partId: "BP-003",
    category: "standard",
    leadTimeDays: 7,
    dailyDemand: 8.0,
    k: 1.0,
    centralPhysical: 95,
    inTransit: 0,
    safetyStock: 22,
    reorderPoint: 78,
    targetMax: 262,
    pending: 0,
    effectiveInventory: 95,
    status: "HEALTHY",
    reorderQuantity: 0,
    daysOfCover: "11.8750",
    overdue: false,
  },
  {
    partId: "BP-004",
    category: "special_order",
    leadTimeDays: 21,
    dailyDemand: 3.5,
    k: 2.2,
    centralPhysical: 40,
    inTransit: 0,
    safetyStock: 36,
    reorderPoint: 110,
    targetMax: 141,
    pending: 25,
    effectiveInventory: 15,
    status: "CRITICAL_RISK",
    reorderQuantity: 126,
    daysOfCover: "4.2857",
    overdue: true,
  },
  {
    partId: "BP-005",
    category: "special_order",
    leadTimeDays: 14,
    dailyDemand: 2.5,
    k: 2.2,
    centralPhysical: 20,
    inTransit: 30,
    safetyStock: 21,
    reorderPoint: 56,
    targetMax: 96,
    pending: 15,
    effectiveInventory: 35,
    status: "WARNING_REORDER",
    reorderQuantity: 61,
    daysOfCover: "14.0000",
    overdue: true,
  },
  {
    partId: "BP-006",
    category: "standard",
    leadTimeDays: 4,
    dailyDemand: 6.0,
    k: 1.0,
    centralPhysical: 55,
    inTransit: 0,
    safetyStock: 12,
    reorderPoint: 36,
    targetMax: 192,
    pending: 0,
    effectiveInventory: 55,
    status: "HEALTHY",
    reorderQuantity: 0,
    daysOfCover: "9.1667",
    overdue: false,
  },
  {
    partId: "BP-007",
    category: "special_order",
    leadTimeDays: 18,
    dailyDemand: 2.0,
    k: 2.2,
    centralPhysical: 18,
    inTransit: 0,
    safetyStock: 19,
    reorderPoint: 55,
    targetMax: 79,
    pending: 12,
    effectiveInventory: 6,
    status: "CRITICAL_RISK",
    reorderQuantity: 73,
    daysOfCover: "3.0000",
    overdue: true,
  },
  {
    partId: "BP-008",
    category: "standard",
    leadTimeDays: 5,
    dailyDemand: 5.0,
    k: 1.0,
    centralPhysical: 70,
    inTransit: 0,
    safetyStock: 12,
    reorderPoint: 37,
    targetMax: 162,
    pending: 0,
    effectiveInventory: 70,
    status: "HEALTHY",
    reorderQuantity: 0,
    daysOfCover: "14.0000",
    overdue: false,
  },
  {
    partId: "BP-009",
    category: "special_order",
    leadTimeDays: 25,
    dailyDemand: 1.5,
    k: 2.2,
    centralPhysical: 15,
    inTransit: 20,
    safetyStock: 17,
    reorderPoint: 55,
    targetMax: 62,
    pending: 0,
    effectiveInventory: 35,
    status: "WARNING_REORDER",
    reorderQuantity: 27,
    daysOfCover: "23.3333",
    overdue: true,
  },
  {
    partId: "BP-010",
    category: "special_order",
    leadTimeDays: 15,
    dailyDemand: 3.0,
    k: 2.2,
    centralPhysical: 35,
    inTransit: 0,
    safetyStock: 26,
    reorderPoint: 71,
    targetMax: 116,
    pending: 20,
    effectiveInventory: 15,
    status: "CRITICAL_RISK",
    reorderQuantity: 101,
    daysOfCover: "5.0000",
    overdue: true,
  },
];

type RequestRow = {
  requestId: string;
  partId: string;
  kioskId: string;
  kioskDailyAvg: number;
  requestedQty: number;
  surge: boolean;
  reasons: string[];
  requestCount: number;
  fairShare: number;
  suggestedFirstQty: number;
  gap: number;
};

const REQUESTS: RequestRow[] = [
  {
    requestId: "REQ-20261202-001",
    partId: "BP-001",
    kioskId: "KIOSK-ST01",
    kioskDailyAvg: 3.0,
    requestedQty: 35,
    surge: true,
    reasons: [
      "申請量 35 > 中央現存 110 × 0.25",
      "申請量 35 > 站點日均 3.0 × 3",
    ],
    requestCount: 2,
    fairShare: 41,
    suggestedFirstQty: 35,
    gap: 0,
  },
  {
    requestId: "REQ-20261202-002",
    partId: "BP-001",
    kioskId: "KIOSK-TW02",
    kioskDailyAvg: 2.5,
    requestedQty: 10,
    surge: true,
    reasons: ["申請量 10 > 站點日均 2.5 × 3"],
    requestCount: 2,
    fairShare: 41,
    suggestedFirstQty: 10,
    gap: 0,
  },
  {
    requestId: "REQ-20261202-003",
    partId: "BP-002",
    kioskId: "KIOSK-TP03",
    kioskDailyAvg: 5.0,
    requestedQty: 40,
    surge: true,
    reasons: [
      "申請量 40 > 中央現存 80 × 0.25",
      "申請量 40 > 站點日均 5.0 × 3",
    ],
    requestCount: 2,
    fairShare: 22,
    suggestedFirstQty: 22,
    gap: 18,
  },
  {
    requestId: "REQ-20261202-004",
    partId: "BP-002",
    kioskId: "KIOSK-ST01",
    kioskDailyAvg: 4.0,
    requestedQty: 20,
    surge: true,
    reasons: ["申請量 20 > 站點日均 4.0 × 3"],
    requestCount: 2,
    fairShare: 22,
    suggestedFirstQty: 20,
    gap: 0,
  },
  {
    requestId: "REQ-20261202-005",
    partId: "BP-004",
    kioskId: "KIOSK-ST01",
    kioskDailyAvg: 1.0,
    requestedQty: 15,
    surge: true,
    reasons: [
      "申請量 15 > 中央現存 40 × 0.25",
      "申請量 15 > 站點日均 1.0 × 3",
    ],
    requestCount: 2,
    fairShare: 2,
    suggestedFirstQty: 2,
    gap: 13,
  },
  {
    requestId: "REQ-20261202-006",
    partId: "BP-004",
    kioskId: "KIOSK-YL05",
    kioskDailyAvg: 0.8,
    requestedQty: 10,
    surge: true,
    reasons: ["申請量 10 > 站點日均 0.8 × 3"],
    requestCount: 2,
    fairShare: 2,
    suggestedFirstQty: 2,
    gap: 8,
  },
  {
    requestId: "REQ-20261202-007",
    partId: "BP-005",
    kioskId: "KIOSK-MOS04",
    kioskDailyAvg: 0.6,
    requestedQty: 15,
    surge: true,
    reasons: [
      "申請量 15 > 中央現存 20 × 0.25",
      "申請量 15 > 站點日均 0.6 × 3",
    ],
    requestCount: 1,
    fairShare: 0,
    suggestedFirstQty: 1,
    gap: 14,
  },
  {
    requestId: "REQ-20261202-008",
    partId: "BP-007",
    kioskId: "KIOSK-TP03",
    kioskDailyAvg: 0.5,
    requestedQty: 8,
    surge: true,
    reasons: [
      "申請量 8 > 中央現存 18 × 0.25",
      "申請量 8 > 站點日均 0.5 × 3",
    ],
    requestCount: 2,
    fairShare: 0,
    suggestedFirstQty: 1,
    gap: 7,
  },
  {
    requestId: "REQ-20261202-009",
    partId: "BP-007",
    kioskId: "KIOSK-ST01",
    kioskDailyAvg: 0.5,
    requestedQty: 4,
    surge: true,
    reasons: ["申請量 4 > 站點日均 0.5 × 3"],
    requestCount: 2,
    fairShare: 0,
    suggestedFirstQty: 1,
    gap: 3,
  },
  {
    requestId: "REQ-20261202-010",
    partId: "BP-010",
    kioskId: "KIOSK-TW02",
    kioskDailyAvg: 0.8,
    requestedQty: 12,
    surge: true,
    reasons: [
      "申請量 12 > 中央現存 35 × 0.25",
      "申請量 12 > 站點日均 0.8 × 3",
    ],
    requestCount: 2,
    fairShare: 4,
    suggestedFirstQty: 4,
    gap: 8,
  },
  {
    requestId: "REQ-20261202-011",
    partId: "BP-010",
    kioskId: "KIOSK-YL05",
    kioskDailyAvg: 0.8,
    requestedQty: 8,
    surge: true,
    reasons: ["申請量 8 > 站點日均 0.8 × 3"],
    requestCount: 2,
    fairShare: 4,
    suggestedFirstQty: 4,
    gap: 4,
  },
];

function partById(partId: string): PartRow {
  const part = PARTS.find((row) => row.partId === partId);
  if (!part) throw new Error(`missing part ${partId}`);
  return part;
}

describe("global defaults", () => {
  it("matches SPEC 2.1", () => {
    expect(DEFAULT_PARAMS).toEqual({
      TARGET_DAYS: 30,
      K_NORMAL: 1.0,
      K_SPECIAL: 2.2,
      ALPHA_SPIKE: 0.25,
      BETA_SPIKE: 3.0,
    });
    expect(categoryK("standard")).toBe(DEFAULT_PARAMS.K_NORMAL);
    expect(categoryK("special_order")).toBe(DEFAULT_PARAMS.K_SPECIAL);
  });
});

describe("SPEC 6.1 replenishment", () => {
  it.each(PARTS)(
    "$partId SS, ROP, M, EI, status, ROQ, days of cover, overdue",
    (part) => {
      expect(categoryK(part.category)).toBe(part.k);

      const ss = safetyStock(part.category, part.dailyDemand, part.leadTimeDays);
      const rop = reorderPoint(part.dailyDemand, part.leadTimeDays, ss);
      const maxStock = targetMaxStock(part.dailyDemand, ss);
      expect(ss).toBe(part.safetyStock);
      expect(rop).toBe(part.reorderPoint);
      expect(maxStock).toBe(part.targetMax);

      const rows = REQUESTS.filter((request) => request.partId === part.partId);
      const pendingSum = rows.reduce((sum, request) => sum + request.requestedQty, 0);
      expect(pendingSum).toBe(part.pending);
      const committed = committedQuantity(
        rows.map((request) => ({
          status: "pending" as const,
          requestedQty: request.requestedQty,
        })),
      );
      expect(committed).toBe(part.pending);

      const ei = effectiveInventory(part.centralPhysical, part.inTransit, committed);
      expect(ei).toBe(part.effectiveInventory);
      expect(healthStatus(ei, ss, rop)).toBe(part.status);
      expect(reorderQuantity(ei, rop, maxStock)).toBe(part.reorderQuantity);
      expect(displayDaysOfCover(ei, part.dailyDemand).toFixed(4)).toBe(part.daysOfCover);
      expect(reorderOverdue(ei, part.dailyDemand, part.leadTimeDays)).toBe(part.overdue);
    },
  );

  it("displays the cited cover ratios at 4 decimals", () => {
    expect(displayDaysOfCover(65, 12)).toBe(5.4167);
    expect(displayDaysOfCover(15, 3.5)).toBe(4.2857);
    expect(displayDaysOfCover(35, 1.5)).toBe(23.3333);
  });

  it("health ratio 15/110 is 0.136", () => {
    expect(healthRatio(15, 110)).toBe(0.136);
    const lock = partById("BP-004");
    expect(healthRatio(lock.effectiveInventory, lock.reorderPoint)).toBe(0.136);
  });

  it("overdue compares the unrounded ratio", () => {
    expect(daysOfCover(35, 2.5)).toBe(14);
    expect(reorderOverdue(35, 2.5, 14)).toBe(true);
    expect(displayDaysOfCover(5.00001, 1).toFixed(4)).toBe("5.0000");
    expect(reorderOverdue(5.00001, 1, 5)).toBe(false);
    expect(displayDaysOfCover(4.99999, 1).toFixed(4)).toBe("5.0000");
    expect(reorderOverdue(4.99999, 1, 5)).toBe(true);
  });
});

describe("committed requests", () => {
  it("an approved request commits approved_qty", () => {
    const committed = committedQuantity([
      { status: "pending", requestedQty: 10, approvedQty: 99 },
      { status: "approved", requestedQty: 15, approvedQty: 2 },
    ]);
    expect(committed).toBe(12);
    expect(effectiveInventory(40, 0, committed)).toBe(28);
  });

  it("shipped, in-transit, received, and rejected requests do not reduce EI", () => {
    const committed = committedQuantity([
      { status: "shipped", requestedQty: 8, approvedQty: 8 },
      { status: "in_transit", requestedQty: 3, approvedQty: 3 },
      { status: "received", requestedQty: 2, approvedQty: 2 },
      { status: "rejected", requestedQty: 4, approvedQty: 4 },
    ]);
    expect(committed).toBe(0);
    expect(effectiveInventory(40, 5, committed)).toBe(45);
  });
});

describe("rounding guards", () => {
  it("ceil treats a value within 1e-8 of an integer as that integer", () => {
    expect(roundUp(10)).toBe(10);
    expect(roundUp(10 + 1e-9)).toBe(10);
    expect(roundUp(10 - 1e-9)).toBe(10);
    expect(roundUp(10 + 1e-6)).toBe(11);
    expect(roundUp(10.1)).toBe(11);
    expect(safetyStock("standard", 1, 1, { ...DEFAULT_PARAMS, K_NORMAL: 10 + 1e-9 })).toBe(10);
    expect(reorderPoint(1, 10 + 1e-9, 0)).toBe(10);
    expect(
      targetMaxStock(1, 0, { ...DEFAULT_PARAMS, TARGET_DAYS: 10 + 1e-9 }),
    ).toBe(10);
  });

  it("half-up rounds 0.5 away from zero", () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(1.225, 2)).toBe(1.23);
    expect(roundHalfUp(2.5, 0)).toBe(3);
  });

  it("J snaps toward zero and is 0 when N is 0", () => {
    expect(fairShareFloor(100, 10, 0)).toBe(0);
    expect(fairShareFloor(22 - 1e-9, 0, 1)).toBe(22);
    expect(fairShareFloor(22 - 1e-6, 0, 1)).toBe(21);
  });
});

describe("SPEC 6.3 surge allocation", () => {
  it.each(REQUESTS)(
    "$requestId surge, reasons, N, J, suggested first, gap",
    (request) => {
      const part = partById(request.partId);
      const samePart = REQUESTS.filter((row) => row.partId === request.partId);
      expect(samePart).toHaveLength(request.requestCount);

      const reasons = surgeReasons(
        request.requestedQty,
        part.centralPhysical,
        request.kioskDailyAvg,
      );
      expect(
        isSurge(request.requestedQty, part.centralPhysical, request.kioskDailyAvg),
      ).toBe(request.surge);
      expect(reasons).toEqual(request.reasons);

      const ss = safetyStock(part.category, part.dailyDemand, part.leadTimeDays);
      const fairShare = fairShareFloor(part.centralPhysical, ss, request.requestCount);
      expect(fairShare).toBe(request.fairShare);

      const suggested = suggestedFirstQty(request.surge, request.requestedQty, fairShare);
      expect(suggested).toBe(request.suggestedFirstQty);
      const gap = unfulfilledGap(request.requestedQty, suggested);
      expect(gap).toBe(request.gap);
      expect(transferLabel(gap)).toBe(request.gap > 0 ? TRANSFER_LABEL : null);
    },
  );

  it("J = 0 still suggests 1 on REQ-20261202-007, 008, and 009", () => {
    for (const requestId of [
      "REQ-20261202-007",
      "REQ-20261202-008",
      "REQ-20261202-009",
    ]) {
      const request = REQUESTS.find((row) => row.requestId === requestId);
      if (!request) throw new Error(requestId);
      expect(request.fairShare).toBe(0);
      expect(request.surge).toBe(true);
      expect(suggestedFirstQty(true, request.requestedQty, 0)).toBe(1);
    }
  });

  it("a non-surge request suggests the full quantity", () => {
    expect(isSurge(5, 1000, 10)).toBe(false);
    expect(surgeReasons(5, 1000, 10)).toEqual([]);
    expect(suggestedFirstQty(false, 5, 1)).toBe(5);
    expect(unfulfilledGap(5, 5)).toBe(0);
    expect(transferLabel(0)).toBeNull();
  });

  it("surge thresholds come from parameters", () => {
    const centralOnly = { ...DEFAULT_PARAMS, BETA_SPIKE: 100 };
    expect(isSurge(15, 40, 1, centralOnly)).toBe(true);
    expect(surgeReasons(15, 40, 1, centralOnly)).toEqual([
      "申請量 15 > 中央現存 40 × 0.25",
    ]);

    const dailyOnly = { ...DEFAULT_PARAMS, ALPHA_SPIKE: 1 };
    expect(surgeReasons(15, 40, 1, dailyOnly)).toEqual([
      "申請量 15 > 站點日均 1.0 × 3",
    ]);

    const neither = { ...DEFAULT_PARAMS, ALPHA_SPIKE: 1, BETA_SPIKE: 100 };
    expect(isSurge(15, 40, 1, neither)).toBe(false);
    expect(surgeReasons(15, 40, 1, neither)).toEqual([]);
  });

  it("equal to a threshold does not fire that clause", () => {
    expect(surgeReasons(20, 80, 4)).toEqual(["申請量 20 > 站點日均 4.0 × 3"]);
    expect(surgeReasons(10, 40, 0.8)).toEqual(["申請量 10 > 站點日均 0.8 × 3"]);
  });
});

describe("kiosk transfer suggestion", () => {
  it("REQ-20261202-005 suggests 6 from Yuen Long to Sha Tin", () => {
    expect(
      suggestKioskTransfer("KIOSK-ST01", 13, [
        { locationId: "KIOSK-YL05", physicalQty: 6 },
        { locationId: "KIOSK-ST01", physicalQty: 7 },
      ]),
    ).toEqual({
      fromLocationId: "KIOSK-YL05",
      toLocationId: "KIOSK-ST01",
      qty: 6,
    });
  });

  it("breaks a quantity tie by smaller location_id", () => {
    expect(
      suggestKioskTransfer("KIOSK-ST01", 13, [
        { locationId: "KIOSK-YL05", physicalQty: 6 },
        { locationId: "KIOSK-TP03", physicalQty: 2 },
        { locationId: "KIOSK-MOS04", physicalQty: 6 },
      ]),
    ).toEqual({
      fromLocationId: "KIOSK-MOS04",
      toLocationId: "KIOSK-ST01",
      qty: 6,
    });
  });

  it("returns null when no other location has stock", () => {
    expect(
      suggestKioskTransfer("KIOSK-ST01", 13, [
        { locationId: "KIOSK-ST01", physicalQty: 7 },
        { locationId: "KIOSK-YL05", physicalQty: 0 },
      ]),
    ).toBeNull();
    expect(
      suggestKioskTransfer("KIOSK-ST01", 0, [
        { locationId: "KIOSK-YL05", physicalQty: 6 },
      ]),
    ).toBeNull();
  });
});
