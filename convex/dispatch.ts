import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { locationStatus } from "../src/access/rules";
import {
  approvedQtyError,
  receiveBlock,
  rejectBlock,
  shipBlock,
  transitBlock,
} from "../src/fulfillment/shipment";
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

const CENTRAL_LOCATION_ID = "WH-CENTRAL";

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

async function uniqueLogId(ctx: MutationCtx, now: number): Promise<string> {
  for (let suffix = 0; suffix < 1000; suffix += 1) {
    const logId = suffix === 0 ? `LOG-${now}` : `LOG-${now}-${suffix}`;
    const existing = await ctx.db
      .query("approval_logs")
      .withIndex("by_log_id", (q) => q.eq("log_id", logId))
      .unique();
    if (!existing) return logId;
  }
  throw new Error("無法產生唯一批核紀錄");
}

async function writeApprovalLog(
  ctx: MutationCtx,
  input: {
    requestId: string;
    action: "approved" | "rejected" | "shipped" | "in_transit" | "received";
    actor: string;
    approvedQty: number;
    now: number;
  },
) {
  const logId = await uniqueLogId(ctx, input.now);
  await ctx.db.insert("approval_logs", {
    log_id: logId,
    request_id: input.requestId,
    action: input.action,
    actor: input.actor,
    approved_qty: input.approvedQty,
    created_at: input.now,
  });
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

async function pendingAlerts(ctx: QueryCtx, requests: Doc<"kiosk_requests">[]) {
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
    for (const request of requests) {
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

  return alerts;
}

async function pendingBySurge(ctx: QueryCtx, surge: boolean) {
  const pending = await ctx.db
    .query("kiosk_requests")
    .withIndex("by_status", (q) => q.eq("status", "pending"))
    .collect();
  const selected = pending
    .filter((request) => request.is_surge === surge)
    .sort((a, b) => a.request_id.localeCompare(b.request_id));
  return pendingAlerts(ctx, selected);
}

export const surgeAlerts = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    return { alerts: await pendingBySurge(ctx, true) };
  },
});

export const routineAlerts = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    return { alerts: await pendingBySurge(ctx, false) };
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
    const qtyError = approvedQtyError(args.approved_qty, request.requested_qty);
    if (qtyError) throw new Error(qtyError);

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

    const now = Date.now();
    await ctx.db.patch(request._id, {
      status: "approved",
      approved_qty: args.approved_qty,
    });
    await writeApprovalLog(ctx, {
      requestId: request.request_id,
      action: "approved",
      actor: user.display_name,
      approvedQty: args.approved_qty,
      now,
    });

    return { request_id: request.request_id };
  },
});

async function findRequest(ctx: MutationCtx, requestId: string) {
  const request = await ctx.db
    .query("kiosk_requests")
    .withIndex("by_request_id", (q) => q.eq("request_id", requestId))
    .unique();
  if (!request) throw new Error(`找不到申請 ${requestId}`);
  return request;
}

async function repairKiosk(ctx: MutationCtx, locationId: string) {
  const location = await ctx.db
    .query("locations")
    .withIndex("by_location_id", (q) => q.eq("location_id", locationId))
    .unique();
  if (!location || location.type !== "repair_kiosk" || locationStatus(location.status) === "deleted") {
    throw new Error("找不到站點");
  }
  return location;
}

async function addKioskStock(ctx: MutationCtx, locationId: string, partId: string, qty: number, now: number) {
  const destination = await ctx.db
    .query("inventory")
    .withIndex("by_location_and_part", (q) => q.eq("location_id", locationId).eq("part_id", partId))
    .unique();
  if (!destination) {
    await ctx.db.insert("inventory", {
      location_id: locationId,
      part_id: partId,
      physical_qty: qty,
      in_transit_qty: 0,
      updated_at: now,
    });
    return;
  }
  await ctx.db.patch(destination._id, {
    physical_qty: destination.physical_qty + qty,
    updated_at: now,
  });
}

export const reject = mutation({
  args: { token: v.string(), request_id: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const request = await findRequest(ctx, args.request_id);
    const block = rejectBlock(request.status);
    if (block) throw new Error(block);
    const now = Date.now();
    await ctx.db.patch(request._id, { status: "rejected" });
    await writeApprovalLog(ctx, {
      requestId: request.request_id,
      action: "rejected",
      actor: user.display_name,
      approvedQty: 0,
      now,
    });
    return { request_id: request.request_id };
  },
});

export const outbound = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const approved = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    approved.sort((a, b) => a.request_id.localeCompare(b.request_id));

    const locations = await ctx.db.query("locations").collect();
    const locationById = new Map(locations.map((location) => [location.location_id, location]));
    const parts = await ctx.db.query("parts").collect();
    const partById = new Map(parts.map((part) => [part.part_id, part]));

    const rows = [];
    for (const request of approved) {
      const kiosk = locationById.get(request.kiosk_id);
      const part = partById.get(request.part_id);
      const central = await ctx.db
        .query("inventory")
        .withIndex("by_location_and_part", (q) =>
          q.eq("location_id", CENTRAL_LOCATION_ID).eq("part_id", request.part_id),
        )
        .unique();
      rows.push({
        request_id: request.request_id,
        kiosk_id: request.kiosk_id,
        kiosk_name: kiosk?.name ?? request.kiosk_id,
        kiosk_active: kiosk?.type === "repair_kiosk" && locationStatus(kiosk.status) === "active",
        part_id: request.part_id,
        part_name: part?.name ?? request.part_id,
        requested_qty: request.requested_qty,
        approved_qty: request.approved_qty,
        central_physical: central?.physical_qty ?? 0,
      });
    }
    return rows;
  },
});

export const ship = mutation({
  args: { token: v.string(), request_id: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const request = await findRequest(ctx, args.request_id);
    const kiosk = await repairKiosk(ctx, request.kiosk_id);
    const central = await ctx.db
      .query("inventory")
      .withIndex("by_location_and_part", (q) =>
        q.eq("location_id", CENTRAL_LOCATION_ID).eq("part_id", request.part_id),
      )
      .unique();
    const block = shipBlock({
      status: request.status,
      approvedQty: request.approved_qty,
      requestedQty: request.requested_qty,
      centralPhysical: central?.physical_qty ?? 0,
      kioskActive: locationStatus(kiosk.status) === "active",
    });
    if (block) throw new Error(block);
    if (!central) throw new Error("中央倉現貨不足");

    const now = Date.now();
    await ctx.db.patch(central._id, {
      physical_qty: central.physical_qty - request.approved_qty,
      updated_at: now,
    });
    await ctx.db.patch(request._id, {
      status: "shipped",
      shipped_at: now,
    });
    await writeApprovalLog(ctx, {
      requestId: request.request_id,
      action: "shipped",
      actor: user.display_name,
      approvedQty: request.approved_qty,
      now,
    });
    return { request_id: request.request_id };
  },
});

export const markInTransit = mutation({
  args: { token: v.string(), request_id: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const request = await findRequest(ctx, args.request_id);
    const block = transitBlock(request.status);
    if (block) throw new Error(block);
    const now = Date.now();
    await ctx.db.patch(request._id, { status: "in_transit" });
    await writeApprovalLog(ctx, {
      requestId: request.request_id,
      action: "in_transit",
      actor: user.display_name,
      approvedQty: request.approved_qty,
      now,
    });
    return { request_id: request.request_id };
  },
});

export const inbound = query({
  args: { token: v.string(), kiosk_id: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const location = await ctx.db
      .query("locations")
      .withIndex("by_location_id", (q) => q.eq("location_id", args.kiosk_id))
      .unique();
    if (!location || location.type !== "repair_kiosk" || locationStatus(location.status) === "deleted") {
      return [];
    }

    const requests = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_kiosk", (q) => q.eq("kiosk_id", args.kiosk_id))
      .collect();
    const open = requests
      .filter((request) => request.status === "in_transit" && request.received_at === undefined)
      .sort((a, b) => a.request_id.localeCompare(b.request_id));

    const parts = await ctx.db.query("parts").collect();
    const partById = new Map(parts.map((part) => [part.part_id, part]));
    return open.map((request) => ({
      request_id: request.request_id,
      part_id: request.part_id,
      part_name: partById.get(request.part_id)?.name ?? request.part_id,
      qty: request.approved_qty,
      shipped_at: request.shipped_at ?? null,
    }));
  },
});

export const receive = mutation({
  args: { token: v.string(), request_id: v.string(), kiosk_id: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const request = await findRequest(ctx, args.request_id);
    const kiosk = await repairKiosk(ctx, request.kiosk_id);
    const block = receiveBlock({
      status: request.status,
      received: request.received_at !== undefined,
      kioskMatches: request.kiosk_id === args.kiosk_id,
      kioskActive: locationStatus(kiosk.status) === "active",
    });
    if (block) throw new Error(block);

    const now = Date.now();
    await addKioskStock(ctx, request.kiosk_id, request.part_id, request.approved_qty, now);
    const txId = await uniqueTxId(ctx);
    await ctx.db.insert("inventory_transactions", {
      tx_id: txId,
      part_id: request.part_id,
      from_location_id: CENTRAL_LOCATION_ID,
      to_location_id: request.kiosk_id,
      tx_type: "transfer",
      qty: request.approved_qty,
      staff_id: user.username,
      notes: `站點收貨 ${request.request_id}`,
      created_at: now,
    });
    await ctx.db.patch(request._id, { status: "received", received_at: now });
    await writeApprovalLog(ctx, {
      requestId: request.request_id,
      action: "received",
      actor: user.display_name,
      approvedQty: request.approved_qty,
      now,
    });
    return { request_id: request.request_id, tx_id: txId };
  },
});

async function namedRequests(ctx: QueryCtx, requests: Doc<"kiosk_requests">[]) {
  const locations = await ctx.db.query("locations").collect();
  const locationById = new Map(locations.map((location) => [location.location_id, location]));
  const parts = await ctx.db.query("parts").collect();
  const partById = new Map(parts.map((part) => [part.part_id, part]));
  return requests.map((request) => {
    const kiosk = locationById.get(request.kiosk_id);
    const part = partById.get(request.part_id);
    return {
      request_id: request.request_id,
      kiosk_id: request.kiosk_id,
      kiosk_name: kiosk?.name ?? request.kiosk_id,
      part_id: request.part_id,
      part_name: part?.name ?? request.part_id,
      requested_qty: request.requested_qty,
      approved_qty: request.approved_qty,
      status: request.status,
      created_at: request.created_at,
    };
  });
}

export const movement = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const requests = await ctx.db.query("kiosk_requests").collect();
    const moving = requests
      .filter((request) => request.status === "shipped" || request.status === "in_transit")
      .sort((a, b) => a.request_id.localeCompare(b.request_id));
    return namedRequests(ctx, moving);
  },
});

export const requestBoard = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const requests = await ctx.db.query("kiosk_requests").collect();
    requests.sort((a, b) => a.request_id.localeCompare(b.request_id));
    return namedRequests(ctx, requests);
  },
});

export const approvalLog = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const logs = await ctx.db.query("approval_logs").collect();
    logs.sort((a, b) => b.created_at - a.created_at || b.log_id.localeCompare(a.log_id));
    const requests = await ctx.db.query("kiosk_requests").collect();
    const requestById = new Map(requests.map((request) => [request.request_id, request]));
    const locations = await ctx.db.query("locations").collect();
    const locationById = new Map(locations.map((location) => [location.location_id, location]));
    const parts = await ctx.db.query("parts").collect();
    const partById = new Map(parts.map((part) => [part.part_id, part]));
    return logs.map((log) => {
      const request = requestById.get(log.request_id);
      const kiosk = request ? locationById.get(request.kiosk_id) : undefined;
      const part = request ? partById.get(request.part_id) : undefined;
      return {
        log_id: log.log_id,
        request_id: log.request_id,
        action: log.action,
        actor: log.actor,
        approved_qty: log.approved_qty,
        created_at: log.created_at,
        kiosk_name: kiosk?.name ?? request?.kiosk_id ?? "—",
        part_id: request?.part_id ?? "—",
        part_name: part?.name ?? request?.part_id ?? "—",
      };
    });
  },
});
