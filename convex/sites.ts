import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import {
  locationStatus,
  nextKioskId,
  siteFieldError,
  siteHasHistory,
} from "../src/access/rules";
import type { Doc } from "./_generated/dataModel";
import { requireUser } from "./guard";

type Ctx = QueryCtx | MutationCtx;

async function findLocation(ctx: Ctx, locationId: string) {
  return await ctx.db
    .query("locations")
    .withIndex("by_location_id", (q) => q.eq("location_id", locationId))
    .unique();
}

function visibleKiosk(location: Doc<"locations">) {
  return location.type === "repair_kiosk" && locationStatus(location.status) !== "deleted";
}

async function historyCounts(ctx: Ctx, locationId: string) {
  const inventory = await ctx.db
    .query("inventory")
    .withIndex("by_location", (q) => q.eq("location_id", locationId))
    .collect();
  const requests = await ctx.db
    .query("kiosk_requests")
    .withIndex("by_kiosk", (q) => q.eq("kiosk_id", locationId))
    .collect();
  const transactions = await ctx.db.query("inventory_transactions").collect();
  return {
    inventory: inventory.length,
    requests: requests.length,
    transactions: transactions.filter(
      (row) => row.from_location_id === locationId || row.to_location_id === locationId,
    ).length,
  };
}

async function stockLines(ctx: Ctx, locationId: string) {
  const stocks = await ctx.db
    .query("inventory")
    .withIndex("by_location", (q) => q.eq("location_id", locationId))
    .collect();
  stocks.sort((a, b) => a.part_id.localeCompare(b.part_id));
  const lines = [];
  for (const stock of stocks) {
    const part = await ctx.db
      .query("parts")
      .withIndex("by_part_id", (q) => q.eq("part_id", stock.part_id))
      .unique();
    lines.push({
      part_id: stock.part_id,
      part_name: part?.name ?? stock.part_id,
      physical_qty: stock.physical_qty,
      in_transit_qty: stock.in_transit_qty,
    });
  }
  return lines;
}

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const locations = await ctx.db.query("locations").collect();
    return locations
      .filter(visibleKiosk)
      .map((location) => ({
        location_id: location.location_id,
        name: location.name,
        district: location.district,
        status: locationStatus(location.status),
      }))
      .sort((a, b) => a.location_id.localeCompare(b.location_id));
  },
});

export const picker = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const locations = await ctx.db.query("locations").collect();
    return locations
      .filter((location) => location.type === "repair_kiosk" && locationStatus(location.status) === "active")
      .map((location) => ({
        location_id: location.location_id,
        name: location.name,
        district: location.district,
      }))
      .sort((a, b) => a.location_id.localeCompare(b.location_id));
  },
});

export const get = query({
  args: { token: v.string(), location_id: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const location = await findLocation(ctx, args.location_id);
    if (!location || !visibleKiosk(location)) return null;
    return {
      location_id: location.location_id,
      name: location.name,
      district: location.district,
      status: locationStatus(location.status),
      lines: await stockLines(ctx, location.location_id),
    };
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    district: v.string(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const name = args.name.trim();
    const district = args.district.trim();
    const nameMessage = siteFieldError(name, "站點名稱");
    if (nameMessage) throw new Error(nameMessage);
    const districtMessage = siteFieldError(district, "地區");
    if (districtMessage) throw new Error(districtMessage);
    const locations = await ctx.db.query("locations").collect();
    const locationId = nextKioskId(locations.map((location) => location.location_id));
    await ctx.db.insert("locations", {
      location_id: locationId,
      name,
      type: "repair_kiosk",
      district,
      status: "active",
    });
    return locationId;
  },
});

export const update = mutation({
  args: {
    token: v.string(),
    location_id: v.string(),
    name: v.string(),
    district: v.string(),
    status: v.union(v.literal("active"), v.literal("inactive")),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const location = await findLocation(ctx, args.location_id);
    if (!location || !visibleKiosk(location)) throw new Error("找不到站點");
    const name = args.name.trim();
    const district = args.district.trim();
    const nameMessage = siteFieldError(name, "站點名稱");
    if (nameMessage) throw new Error(nameMessage);
    const districtMessage = siteFieldError(district, "地區");
    if (districtMessage) throw new Error(districtMessage);
    await ctx.db.patch(location._id, {
      name,
      district,
      status: args.status,
    });
    return location.location_id;
  },
});

export const remove = mutation({
  args: {
    token: v.string(),
    location_id: v.string(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const location = await findLocation(ctx, args.location_id);
    if (!location || !visibleKiosk(location)) throw new Error("找不到站點");
    if (siteHasHistory(await historyCounts(ctx, location.location_id))) {
      throw new Error("這個站已有庫存或紀錄，只可以停用");
    }
    await ctx.db.patch(location._id, { status: "deleted" });
    return location.location_id;
  },
});
