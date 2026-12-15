import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { locationStatus } from "../src/access/rules";
import { requireUser } from "./guard";
import {
  fairShareFloor,
  safetyStock,
  suggestedFirstQty,
  suggestKioskTransfer,
  surgeReasons,
  transferLabel,
  unfulfilledGap,
} from "../src/engine";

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

async function moveKioskStock(
  ctx: MutationCtx,
  partId: string,
  fromKioskId: string,
  toKioskId: string,
  qty: number,
  requestId: string,
  staffId: string,
) {
  const source = await ctx.db
    .query("inventory")
    .withIndex("by_location_and_part", (q) =>
      q.eq("location_id", fromKioskId).eq("part_id", partId),
    )
    .unique();
  const physical = source?.physical_qty ?? 0;
  if (!source || physical < qty) {
    throw new Error(`來源 ${fromKioskId} 的 ${partId} 現貨 ${physical} 少於 ${qty}`);
  }

  const now = Date.now();
  await ctx.db.patch(source._id, {
    physical_qty: physical - qty,
    updated_at: now,
  });

  const destination = await ctx.db
    .query("inventory")
    .withIndex("by_location_and_part", (q) =>
      q.eq("location_id", toKioskId).eq("part_id", partId),
    )
    .unique();
  if (!destination) {
    await ctx.db.insert("inventory", {
      location_id: toKioskId,
      part_id: partId,
      physical_qty: qty,
      in_transit_qty: 0,
      updated_at: now,
    });
  } else if (destination._id === source._id) {
    await ctx.db.patch(destination._id, {
      physical_qty: physical,
      updated_at: now,
    });
  } else {
    await ctx.db.patch(destination._id, {
      physical_qty: destination.physical_qty + qty,
      updated_at: now,
    });
  }

  const txId = await uniqueTxId(ctx);
  await ctx.db.insert("inventory_transactions", {
    tx_id: txId,
    part_id: partId,
    from_location_id: fromKioskId,
    to_location_id: toKioskId,
    tx_type: "kiosk_to_kiosk",
    qty,
    staff_id: staffId,
    notes: `批准 ${requestId} 的站點互調`,
    created_at: now,
  });
}

export const surgeAlerts = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const pending = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
    const surges = pending
      .filter((request) => request.is_surge)
      .sort((a, b) => a.request_id.localeCompare(b.request_id));

    const locations = await ctx.db.query("locations").collect();
    const locationById = new Map(
      locations.map((location) => [location.location_id, location]),
    );
    const kiosks = locations
      .filter((location) => location.type === "repair_kiosk" && locationStatus(location.status) !== "deleted")
      .sort((a, b) => a.location_id.localeCompare(b.location_id));

    const parts = await ctx.db.query("parts").collect();
    const partById = new Map(parts.map((part) => [part.part_id, part]));

    const alerts = [];
    for (const request of surges) {
      const part = partById.get(request.part_id);
      if (!part) throw new Error(`找不到零件 ${request.part_id}`);
      const kiosk = locationById.get(request.kiosk_id);

      const central = await ctx.db
        .query("inventory")
        .withIndex("by_location_and_part", (q) =>
          q.eq("location_id", "WH-CENTRAL").eq("part_id", request.part_id),
        )
        .unique();
      const centralPhysical = central?.physical_qty ?? 0;

      const partRequests = await ctx.db
        .query("kiosk_requests")
        .withIndex("by_part", (q) => q.eq("part_id", request.part_id))
        .collect();

      const ss = safetyStock(part.category, part.daily_demand, part.lead_time_days);
      const floor = fairShareFloor(centralPhysical, ss, partRequests.length);
      const suggested = suggestedFirstQty(
        request.is_surge,
        request.requested_qty,
        floor,
      );
      const gap = unfulfilledGap(request.requested_qty, suggested);

      const kioskStocks = [];
      const engineStocks = [];
      for (const site of kiosks) {
        const row = await ctx.db
          .query("inventory")
          .withIndex("by_location_and_part", (q) =>
            q.eq("location_id", site.location_id).eq("part_id", request.part_id),
          )
          .unique();
        const physicalQty = row?.physical_qty ?? 0;
        kioskStocks.push({
          location_id: site.location_id,
          name: site.name,
          status: locationStatus(site.status),
          physical_qty: physicalQty,
        });
        engineStocks.push({ locationId: site.location_id, physicalQty });
      }

      const suggestion = suggestKioskTransfer(request.kiosk_id, gap, engineStocks);

      alerts.push({
        request_id: request.request_id,
        kiosk_id: request.kiosk_id,
        kiosk_name: kiosk?.name ?? request.kiosk_id,
        part_id: request.part_id,
        part_name: part.name,
        requested_qty: request.requested_qty,
        kiosk_daily_avg: request.kiosk_daily_avg,
        central_physical: centralPhysical,
        active_requesting_kiosks: partRequests.length,
        safety_stock: ss,
        surge_reasons: surgeReasons(
          request.requested_qty,
          centralPhysical,
          request.kiosk_daily_avg,
        ),
        recommendations: {
          fair_share_floor: floor,
          suggested_first_qty: suggested,
          unfulfilled_gap: gap,
          transfer_label: transferLabel(gap),
        },
        kiosk_stocks: kioskStocks,
        transfer_suggestion: suggestion
          ? {
              from_kiosk_id: suggestion.fromLocationId,
              to_kiosk_id: suggestion.toLocationId,
              qty: suggestion.qty,
            }
          : null,
      });
    }

    return { alerts };
  },
});

async function assertKioskNotDeleted(ctx: MutationCtx, locationId: string) {
  const location = await ctx.db
    .query("locations")
    .withIndex("by_location_id", (q) => q.eq("location_id", locationId))
    .unique();
  if (!location || location.type !== "repair_kiosk") throw new Error("找不到站點");
  if (locationStatus(location.status) === "deleted") throw new Error("站點已刪除");
}

export const approve = mutation({
  args: {
    token: v.string(),
    request_id: v.string(),
    approved_qty: v.number(),
    inter_kiosk_transfer: v.optional(
      v.union(
        v.null(),
        v.object({
          from_kiosk_id: v.string(),
          to_kiosk_id: v.string(),
          qty: v.number(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const request = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_request_id", (q) => q.eq("request_id", args.request_id))
      .unique();
    if (!request) throw new Error(`找不到申請 ${args.request_id}`);
    if (request.status !== "pending") {
      throw new Error(`申請 ${args.request_id} 不是待審狀態`);
    }

    const transfer = args.inter_kiosk_transfer ?? null;
    if (transfer && transfer.qty > 0) {
      if (!Number.isInteger(transfer.qty)) throw new Error("qty 必須是正整數");
      await assertKioskNotDeleted(ctx, transfer.from_kiosk_id);
      await assertKioskNotDeleted(ctx, transfer.to_kiosk_id);
      await moveKioskStock(
        ctx,
        request.part_id,
        transfer.from_kiosk_id,
        transfer.to_kiosk_id,
        transfer.qty,
        request.request_id,
        user.username,
      );
    }

    await ctx.db.patch(request._id, {
      status: "approved",
      approved_qty: args.approved_qty,
    });

    return { request_id: request.request_id };
  },
});
