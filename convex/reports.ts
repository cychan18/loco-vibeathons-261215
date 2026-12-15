import { query } from "./_generated/server";
import { v } from "convex/values";
import { purchaseAmounts as computePurchaseAmounts } from "../src/reports/purchaseAmounts";
import { requireUser } from "./guard";

export const purchaseAmounts = query({
  args: {
    token: v.string(),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
  },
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
        poId: order.po_id,
        supplierId: order.supplier_id,
        supplierName: supplier?.name ?? order.supplier_id,
        partId: order.part_id,
        partName: part?.name ?? order.part_id,
        orderedQty: order.ordered_qty,
        receivedQty: order.received_qty,
        unitPriceHkd: order.unit_price_hkd,
        status: order.status,
        createdAt: order.created_at,
      });
    }
    return computePurchaseAmounts(rows, { from: args.from, to: args.to });
  },
});
