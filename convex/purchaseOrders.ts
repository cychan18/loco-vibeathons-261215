import { mutation, query } from "./_generated/server";
import type { DatabaseReader, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import {
  committedQuantity,
  effectiveInventory,
  reorderPoint,
  reorderQuantity,
  safetyStock,
  targetMaxStock,
} from "../src/engine";
import { addCalendarDays, hongKongCalendarDate } from "../src/reports/calendar";
import { requireUser, staffLabel } from "./guard";

const CENTRAL_LOCATION_ID = "WH-CENTRAL";

const OPEN_STATUS = new Set(["draft", "sent", "partial"]);

function assertPositiveInt(qty: number, label: string): void {
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error(`${label}必須是正整數`);
  }
}

function nextPoId(existingIds: readonly string[], hongKongDate: string): string {
  const prefix = `PO-${hongKongDate.replaceAll("-", "")}-`;
  let max = 0;
  for (const id of existingIds) {
    if (!id.startsWith(prefix)) continue;
    const suffix = Number(id.slice(prefix.length));
    if (Number.isInteger(suffix) && suffix > max) max = suffix;
  }
  return `${prefix}${String(max + 1).padStart(2, "0")}`;
}

async function findCentral(db: DatabaseReader, partId: string) {
  return await db
    .query("inventory")
    .withIndex("by_location_and_part", (q) =>
      q.eq("location_id", CENTRAL_LOCATION_ID).eq("part_id", partId),
    )
    .unique();
}

async function suggestedReorderQty(
  db: DatabaseReader,
  part: {
    part_id: string;
    category: "standard" | "special_order";
    daily_demand: number;
    lead_time_days: number;
  },
): Promise<number> {
  const central = await findCentral(db, part.part_id);
  const requests = await db
    .query("kiosk_requests")
    .withIndex("by_part", (q) => q.eq("part_id", part.part_id))
    .collect();
  const committed = committedQuantity(
    requests.map((request) => ({
      status: request.status,
      requestedQty: request.requested_qty,
      approvedQty: request.approved_qty,
    })),
  );
  const ei = effectiveInventory(
    central?.physical_qty ?? 0,
    central?.in_transit_qty ?? 0,
    committed,
  );
  const ss = safetyStock(part.category, part.daily_demand, part.lead_time_days);
  const rop = reorderPoint(part.daily_demand, part.lead_time_days, ss);
  const targetMax = targetMaxStock(part.daily_demand, ss);
  return reorderQuantity(ei, rop, targetMax);
}

async function findOrder(ctx: MutationCtx, poId: string) {
  const order = await ctx.db
    .query("purchase_orders")
    .withIndex("by_po_id", (q) => q.eq("po_id", poId))
    .unique();
  if (!order) throw new Error("找不到採購單");
  return order;
}

async function uniqueTxId(ctx: MutationCtx): Promise<string> {
  const stamp = Date.now();
  for (let suffix = 0; suffix < 1000; suffix += 1) {
    const txId = suffix === 0 ? `TX-${stamp}` : `TX-${stamp}-${suffix}`;
    const existing = await ctx.db
      .query("inventory_transactions")
      .withIndex("by_tx_id", (q) => q.eq("tx_id", txId))
      .unique();
    if (!existing) return txId;
  }
  throw new Error("無法產生唯一 tx_id");
}

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const orders = await ctx.db.query("purchase_orders").collect();
    const rows = [];
    for (const order of orders) {
      const supplier = await ctx.db
        .query("suppliers")
        .withIndex("by_supplier_id", (q) => q.eq("supplier_id", order.supplier_id))
        .unique();
      const part = await ctx.db
        .query("parts")
        .withIndex("by_part_id", (q) => q.eq("part_id", order.part_id))
        .unique();
      rows.push({
        po_id: order.po_id,
        supplier_id: order.supplier_id,
        supplier_name: supplier?.name ?? order.supplier_id,
        part_id: order.part_id,
        part_name: part?.name ?? order.part_id,
        ordered_qty: order.ordered_qty,
        unit_price_hkd: order.unit_price_hkd,
        received_qty: order.received_qty,
        outstanding_qty: order.ordered_qty - order.received_qty,
        status: order.status,
        expected_on: order.expected_on,
        created_at: order.created_at,
        sent_at: order.sent_at,
        staff_id: await staffLabel(ctx, order.staff_id),
      });
    }
    rows.sort((a, b) => b.created_at - a.created_at || a.po_id.localeCompare(b.po_id));
    return rows;
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    part_id: v.string(),
    ordered_qty: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const part = await ctx.db
      .query("parts")
      .withIndex("by_part_id", (q) => q.eq("part_id", args.part_id))
      .unique();
    if (!part) throw new Error("找不到零件");

    const partOrders = await ctx.db
      .query("purchase_orders")
      .withIndex("by_part", (q) => q.eq("part_id", args.part_id))
      .collect();
    if (partOrders.some((order) => OPEN_STATUS.has(order.status))) {
      throw new Error("此零件已有草稿、已發出或部分收貨的採購單");
    }

    let orderedQty: number;
    if (args.ordered_qty !== undefined) {
      assertPositiveInt(args.ordered_qty, "訂購數量");
      orderedQty = args.ordered_qty;
    } else {
      orderedQty = await suggestedReorderQty(ctx.db, part);
      if (orderedQty === 0) {
        throw new Error("建議補貨量為 0，請填寫訂購數量");
      }
      assertPositiveInt(orderedQty, "建議補貨量");
    }

    const suppliers = await ctx.db.query("suppliers").collect();
    const supplier = suppliers
      .filter((row) => row.category === part.category)
      .sort((a, b) => a.supplier_id.localeCompare(b.supplier_id))[0];
    if (!supplier) throw new Error("找不到此分類的供應商");

    const quotes = await ctx.db
      .query("part_suppliers")
      .withIndex("by_part", (q) => q.eq("part_id", part.part_id))
      .collect();
    const preferred = quotes
      .filter((quote) => quote.is_preferred)
      .sort((a, b) => a.supplier_id.localeCompare(b.supplier_id))[0];
    const unitPrice = preferred?.unit_price_hkd ?? 0;

    const now = Date.now();
    const today = hongKongCalendarDate(now);
    const existing = await ctx.db.query("purchase_orders").collect();
    const poId = nextPoId(
      existing.map((order) => order.po_id),
      today,
    );

    await ctx.db.insert("purchase_orders", {
      po_id: poId,
      supplier_id: supplier.supplier_id,
      part_id: part.part_id,
      ordered_qty: orderedQty,
      unit_price_hkd: unitPrice,
      received_qty: 0,
      status: "draft",
      expected_on: addCalendarDays(today, part.lead_time_days),
      created_at: now,
      staff_id: user.username,
    });
    return poId;
  },
});

export const updateQty = mutation({
  args: {
    token: v.string(),
    po_id: v.string(),
    ordered_qty: v.number(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    assertPositiveInt(args.ordered_qty, "訂購數量");
    const order = await findOrder(ctx, args.po_id);
    if (order.status !== "draft") {
      throw new Error("只有草稿可以修改訂購數量");
    }
    await ctx.db.patch(order._id, { ordered_qty: args.ordered_qty });
    return order.po_id;
  },
});

export const send = mutation({
  args: { token: v.string(), po_id: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const order = await findOrder(ctx, args.po_id);
    if (order.status !== "draft") {
      throw new Error("只有草稿可以發出");
    }
    const central = await findCentral(ctx.db, order.part_id);
    if (!central) throw new Error(`找不到中央倉 ${order.part_id} 庫存`);
    const now = Date.now();
    await ctx.db.patch(order._id, { status: "sent", sent_at: now });
    await ctx.db.patch(central._id, {
      in_transit_qty: central.in_transit_qty + order.ordered_qty,
      updated_at: now,
    });
    return order.po_id;
  },
});

export const receive = mutation({
  args: {
    token: v.string(),
    po_id: v.string(),
    qty: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    assertPositiveInt(args.qty, "收貨數量");
    const order = await findOrder(ctx, args.po_id);
    if (order.status !== "sent" && order.status !== "partial") {
      throw new Error("只有已發出或部分收貨的採購單可以收貨");
    }
    const outstanding = order.ordered_qty - order.received_qty;
    if (args.qty > outstanding) {
      throw new Error("收貨數量不可超過未收數量");
    }
    const central = await findCentral(ctx.db, order.part_id);
    if (!central) throw new Error(`找不到中央倉 ${order.part_id} 庫存`);

    const now = Date.now();
    const receivedQty = order.received_qty + args.qty;
    await ctx.db.patch(order._id, {
      received_qty: receivedQty,
      status: receivedQty === order.ordered_qty ? "received" : "partial",
    });
    await ctx.db.patch(central._id, {
      in_transit_qty: Math.max(0, central.in_transit_qty - args.qty),
      physical_qty: central.physical_qty + args.qty,
      updated_at: now,
    });
    const txId = await uniqueTxId(ctx);
    await ctx.db.insert("inventory_transactions", {
      tx_id: txId,
      part_id: order.part_id,
      from_location_id: order.supplier_id,
      to_location_id: CENTRAL_LOCATION_ID,
      tx_type: "arrival",
      qty: args.qty,
      staff_id: user.username,
      notes: `採購單 ${order.po_id} 收貨對單`,
      created_at: now,
    });
    return order.po_id;
  },
});
