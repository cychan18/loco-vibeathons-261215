import { describe, expect, it } from "vitest";
import { committedQuantity, effectiveInventory } from "../engine";
import { approvedQtyError, receiveBlock, rejectBlock, shipBlock, transitBlock } from "./shipment";

describe("approved quantity", () => {
  it("accepts an integer from 1 through the requested quantity", () => {
    expect(approvedQtyError(1, 15)).toBeNull();
    expect(approvedQtyError(15, 15)).toBeNull();
  });

  it("rejects zero, fractions, and amounts above the request", () => {
    expect(approvedQtyError(0, 15)).toMatch(/1 至申請量/);
    expect(approvedQtyError(1.5, 15)).toMatch(/1 至申請量/);
    expect(approvedQtyError(16, 15)).toMatch(/1 至申請量/);
  });
});

describe("reject", () => {
  it("allows only a pending request", () => {
    expect(rejectBlock("pending")).toBeNull();
    expect(rejectBlock("approved")).toMatch(/待審/);
    expect(rejectBlock("shipped")).toMatch(/待審/);
    expect(rejectBlock("in_transit")).toMatch(/待審/);
    expect(rejectBlock("received")).toMatch(/待審/);
    expect(rejectBlock("rejected")).toMatch(/待審/);
  });
});

describe("ship", () => {
  const ready = {
    status: "approved" as const,
    approvedQty: 2,
    requestedQty: 15,
    centralPhysical: 40,
    kioskActive: true,
  };

  it("ships the full approved quantity when the kiosk is active and stock is enough", () => {
    expect(shipBlock(ready)).toBeNull();
  });

  it("keeps an approved request when the kiosk is inactive or the warehouse is short", () => {
    expect(shipBlock({ ...ready, kioskActive: false })).toMatch(/未啟用/);
    expect(shipBlock({ ...ready, centralPhysical: 1 })).toMatch(/現貨不足/);
    expect(shipBlock({ ...ready, status: "pending" })).toMatch(/已批核/);
    expect(shipBlock({ ...ready, approvedQty: 0 })).toMatch(/1 至申請量/);
  });

  it("leaves effective inventory unchanged because the commitment and the stock leave together", () => {
    const before = effectiveInventory(
      40,
      0,
      committedQuantity([{ status: "approved", requestedQty: 15, approvedQty: 2 }]),
    );
    const after = effectiveInventory(
      38,
      0,
      committedQuantity([{ status: "shipped", requestedQty: 15, approvedQty: 2 }]),
    );
    expect(before).toBe(38);
    expect(after).toBe(before);
  });
});

describe("in transit", () => {
  it("allows only a shipped request", () => {
    expect(transitBlock("shipped")).toBeNull();
    expect(transitBlock("approved")).toMatch(/已出貨/);
    expect(transitBlock("in_transit")).toMatch(/已出貨/);
  });
});

describe("receive", () => {
  const open = {
    status: "in_transit" as const,
    received: false,
    kioskMatches: true,
    kioskActive: true,
  };

  it("accepts an in-transit shipment for the selected active kiosk", () => {
    expect(receiveBlock(open)).toBeNull();
  });

  it("blocks a skip from shipped, the wrong kiosk, an inactive kiosk, and a second receipt", () => {
    expect(receiveBlock({ ...open, status: "shipped" })).toMatch(/途中/);
    expect(receiveBlock({ ...open, kioskMatches: false })).toMatch(/所選站點/);
    expect(receiveBlock({ ...open, kioskActive: false })).toMatch(/未啟用/);
    expect(receiveBlock({ ...open, received: true })).toMatch(/已經收貨/);
    expect(receiveBlock({ ...open, status: "approved" })).toMatch(/途中/);
  });
});
