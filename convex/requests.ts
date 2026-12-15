import { mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { isSurge } from "../src/engine";
import { locationStatus } from "../src/access/rules";
import { requireUser } from "./guard";

const CENTRAL_LOCATION_ID = "WH-CENTRAL";

async function uniqueRequestId(ctx: MutationCtx): Promise<string> {
  const stamp = Date.now();
  for (let suffix = 0; suffix < 1000; suffix += 1) {
    const requestId = suffix === 0 ? `REQ-${stamp}` : `REQ-${stamp}-${suffix}`;
    const existing = await ctx.db
      .query("kiosk_requests")
      .withIndex("by_request_id", (q) => q.eq("request_id", requestId))
      .unique();
    if (!existing) return requestId;
  }
  throw new Error("無法產生唯一 request_id");
}

export const create = mutation({
  args: {
    token: v.string(),
    kiosk_id: v.string(),
    part_id: v.string(),
    requested_qty: v.number(),
    kiosk_daily_avg: v.number(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const kiosk = await ctx.db
      .query("locations")
      .withIndex("by_location_id", (q) => q.eq("location_id", args.kiosk_id))
      .unique();
    if (!kiosk || kiosk.type !== "repair_kiosk" || locationStatus(kiosk.status) !== "active") {
      throw new Error("請選擇啟用中的站點");
    }
    const central = await ctx.db
      .query("inventory")
      .withIndex("by_location_and_part", (q) =>
        q.eq("location_id", CENTRAL_LOCATION_ID).eq("part_id", args.part_id),
      )
      .unique();
    const centralPhysical = central?.physical_qty ?? 0;
    const surge = isSurge(args.requested_qty, centralPhysical, args.kiosk_daily_avg);
    const requestId = await uniqueRequestId(ctx);

    await ctx.db.insert("kiosk_requests", {
      request_id: requestId,
      kiosk_id: args.kiosk_id,
      part_id: args.part_id,
      kiosk_daily_avg: args.kiosk_daily_avg,
      requested_qty: args.requested_qty,
      approved_qty: 0,
      is_surge: surge,
      status: "pending",
      created_at: Date.now(),
    });

    return { request_id: requestId, is_surge: surge };
  },
});
