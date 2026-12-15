import { mutation, query } from "./_generated/server";
import type { DatabaseReader, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { locationStatus } from "../src/access/rules";
import { requireUser } from "./guard";
import {
  committedQuantity,
  displayDaysOfCover,
  effectiveInventory,
  healthRatio,
  healthStatus,
  reorderOverdue,
  reorderPoint,
  reorderQuantity,
  safetyStock,
  targetMaxStock,
  type HealthStatus,
} from "../src/engine";

const CENTRAL_LOCATION_ID = "WH-CENTRAL";

const STATUS_RANK: Record<HealthStatus, number> = {
  CRITICAL_RISK: 0,
  WARNING_REORDER: 1,
  HEALTHY: 2,
};

function isVirtualLocation(locationId: string): boolean {
  return locationId === "SUPPLIER" || locationId === "REPAIRED_BIKE";
}

function assertPositiveInt(qty: number): void {
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error("qty 必須是正整數");
  }
}

async function findInventory(
  db: DatabaseReader,
  locationId: string,
  partId: string,
) {
  return await db
    .query("inventory")
    .withIndex("by_location_and_part", (q) =>
      q.eq("location_id", locationId).eq("part_id", partId),
    )
    .unique();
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

async function takeFromSource(
  ctx: MutationCtx,
  locationId: string,
  partId: string,
  qty: number,
) {
  const row = await findInventory(ctx.db, locationId, partId);
  const physical = row?.physical_qty ?? 0;
  if (!row || physical < qty) {
    throw new Error(`來源 ${locationId} 的 ${partId} 現貨 ${physical} 少於 ${qty}`);
  }
  await ctx.db.patch(row._id, {
    physical_qty: physical - qty,
    updated_at: Date.now(),
  });
}

async function addToDestination(
  ctx: MutationCtx,
  locationId: string,
  partId: string,
  qty: number,
) {
  if (isVirtualLocation(locationId)) return;
  const row = await findInventory(ctx.db, locationId, partId);
  const now = Date.now();
  if (!row) {
    await ctx.db.insert("inventory", {
      location_id: locationId,
      part_id: partId,
      physical_qty: qty,
      in_transit_qty: 0,
      updated_at: now,
    });
    return;
  }
  await ctx.db.patch(row._id, {
    physical_qty: row.physical_qty + qty,
    updated_at: now,
  });
}

export const radar = query({
  args: {
    token: v.string(),
    category: v.optional(
      v.union(v.literal("standard"), v.literal("special_order")),
    ),
    status: v.optional(
      v.union(
        v.literal("CRITICAL_RISK"),
        v.literal("WARNING_REORDER"),
        v.literal("HEALTHY"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const parts = await ctx.db.query("parts").collect();
    const pending = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
    const pendingSurgeRequests = pending.filter((request) => request.is_surge).length;

    const items = [];
    let inTransitSkuCount = 0;

    for (const part of parts) {
      const central = await findInventory(ctx.db, CENTRAL_LOCATION_ID, part.part_id);
      const centralPhysical = central?.physical_qty ?? 0;
      const inTransitQty = central?.in_transit_qty ?? 0;
      if (inTransitQty > 0) inTransitSkuCount += 1;

      const requests = await ctx.db
        .query("kiosk_requests")
        .withIndex("by_part", (q) => q.eq("part_id", part.part_id))
        .collect();

      let pendingRequests = 0;
      for (const request of requests) {
        if (request.status === "pending") pendingRequests += request.requested_qty;
      }

      const committed = committedQuantity(
        requests.map((request) => ({
          status: request.status,
          requestedQty: request.requested_qty,
          approvedQty: request.approved_qty,
        })),
      );
      const ei = effectiveInventory(centralPhysical, inTransitQty, committed);
      const ss = safetyStock(part.category, part.daily_demand, part.lead_time_days);
      const rop = reorderPoint(part.daily_demand, part.lead_time_days, ss);
      const targetMax = targetMaxStock(part.daily_demand, ss);
      const status = healthStatus(ei, ss, rop);

      items.push({
        part_id: part.part_id,
        name: part.name,
        category: part.category,
        lead_time_days: part.lead_time_days,
        daily_demand: part.daily_demand,
        central_physical: centralPhysical,
        in_transit_qty: inTransitQty,
        pending_requests: pendingRequests,
        effective_inventory: ei,
        safety_stock: ss,
        reorder_point: rop,
        target_max_stock: targetMax,
        health_ratio: healthRatio(ei, rop),
        days_of_cover: displayDaysOfCover(ei, part.daily_demand),
        reorder_overdue: reorderOverdue(ei, part.daily_demand, part.lead_time_days),
        status,
        suggested_reorder_qty: reorderQuantity(ei, rop, targetMax),
      });
    }

    items.sort((a, b) => {
      const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (byStatus !== 0) return byStatus;
      return a.part_id.localeCompare(b.part_id);
    });

    const summary = {
      critical_count: items.filter((item) => item.status === "CRITICAL_RISK").length,
      warning_count: items.filter((item) => item.status === "WARNING_REORDER").length,
      healthy_count: items.filter((item) => item.status === "HEALTHY").length,
      pending_surge_requests: pendingSurgeRequests,
      in_transit_sku_count: inTransitSkuCount,
    };

    const visible = items.filter((item) => {
      if (args.category !== undefined && item.category !== args.category) return false;
      if (args.status !== undefined && item.status !== args.status) return false;
      return true;
    });

    return {
      timestamp: new Date().toISOString(),
      summary,
      items: visible,
    };
  },
});

async function assertActiveKiosk(ctx: MutationCtx, locationId: string) {
  const location = await ctx.db
    .query("locations")
    .withIndex("by_location_id", (q) => q.eq("location_id", locationId))
    .unique();
  if (!location || location.type !== "repair_kiosk" || locationStatus(location.status) !== "active") {
    throw new Error("請選擇啟用中的站點");
  }
}

export const transact = mutation({
  args: {
    token: v.string(),
    part_id: v.string(),
    from_location_id: v.string(),
    to_location_id: v.string(),
    tx_type: v.union(
      v.literal("arrival"),
      v.literal("transfer"),
      v.literal("repair_consumed"),
      v.literal("kiosk_to_kiosk"),
    ),
    qty: v.number(),
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    assertPositiveInt(args.qty);
    if (args.tx_type === "repair_consumed") {
      if (args.to_location_id !== "REPAIRED_BIKE") throw new Error("維修核銷只能記入已維修單車");
      await assertActiveKiosk(ctx, args.from_location_id);
    } else if (args.tx_type === "transfer") {
      if (args.from_location_id !== CENTRAL_LOCATION_ID) throw new Error("到貨點收只能由中央倉調入");
      await assertActiveKiosk(ctx, args.to_location_id);
    } else if (user.role === "technician") {
      throw new Error("沒有權限");
    }

    if (args.tx_type === "arrival") {
      await addToDestination(ctx, args.to_location_id, args.part_id, args.qty);
    } else if (args.tx_type === "transfer" || args.tx_type === "kiosk_to_kiosk") {
      await takeFromSource(ctx, args.from_location_id, args.part_id, args.qty);
      await addToDestination(ctx, args.to_location_id, args.part_id, args.qty);
    } else {
      await takeFromSource(ctx, args.from_location_id, args.part_id, args.qty);
    }

    const txId = await uniqueTxId(ctx);
    await ctx.db.insert("inventory_transactions", {
      tx_id: txId,
      part_id: args.part_id,
      from_location_id: args.from_location_id,
      to_location_id: args.to_location_id,
      tx_type: args.tx_type,
      qty: args.qty,
      staff_id: user.username,
      notes: args.notes,
      created_at: Date.now(),
    });
    return txId;
  },
});

export const kioskStock = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const locations = await ctx.db.query("locations").collect();
    const kiosks = locations
      .filter((location) => location.type === "repair_kiosk" && locationStatus(location.status) !== "deleted")
      .sort((a, b) => a.location_id.localeCompare(b.location_id));

    const rows = [];
    for (const kiosk of kiosks) {
      const stocks = await ctx.db
        .query("inventory")
        .withIndex("by_location", (q) => q.eq("location_id", kiosk.location_id))
        .collect();
      stocks.sort((a, b) => a.part_id.localeCompare(b.part_id));
      for (const stock of stocks) {
        const part = await ctx.db
          .query("parts")
          .withIndex("by_part_id", (q) => q.eq("part_id", stock.part_id))
          .unique();
        rows.push({
          location_id: kiosk.location_id,
          location_name: kiosk.name,
          district: kiosk.district,
          status: locationStatus(kiosk.status),
          part_id: stock.part_id,
          part_name: part?.name ?? stock.part_id,
          physical_qty: stock.physical_qty,
        });
      }
    }
    return rows;
  },
});
