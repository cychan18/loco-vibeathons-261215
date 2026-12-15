import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./guard";

const category = v.union(v.literal("standard"), v.literal("special_order"));

function assertNonNegativeInt(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label}必須是非負整數`);
  }
}

function assertNonNegativeNumber(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label}必須是非負數字`);
  }
}

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const suppliers = await ctx.db.query("suppliers").collect();
    const parts = await ctx.db.query("parts").collect();
    const supplierById = new Map(suppliers.map((supplier) => [supplier.supplier_id, supplier]));

    const supplierRows = suppliers
      .map((supplier) => ({
        supplier_id: supplier.supplier_id,
        name: supplier.name,
        category: supplier.category,
      }))
      .sort((a, b) => a.supplier_id.localeCompare(b.supplier_id));

    const partRows = [];
    for (const part of parts) {
      const quotes = await ctx.db
        .query("part_suppliers")
        .withIndex("by_part", (q) => q.eq("part_id", part.part_id))
        .collect();
      partRows.push({
        part_id: part.part_id,
        name: part.name,
        category: part.category,
        lead_time_days: part.lead_time_days,
        daily_demand: part.daily_demand,
        quotes: quotes
          .map((quote) => {
            const supplier = supplierById.get(quote.supplier_id);
            return {
              part_id: quote.part_id,
              supplier_id: quote.supplier_id,
              supplier_name: supplier?.name ?? quote.supplier_id,
              supplier_category: supplier?.category ?? null,
              lead_time_days: quote.lead_time_days,
              moq: quote.moq,
              unit_price_hkd: quote.unit_price_hkd,
              is_preferred: quote.is_preferred,
            };
          })
          .sort((a, b) => a.supplier_id.localeCompare(b.supplier_id)),
      });
    }

    partRows.sort((a, b) => a.part_id.localeCompare(b.part_id));
    return { suppliers: supplierRows, parts: partRows };
  },
});

export const createSupplier = mutation({
  args: {
    token: v.string(),
    supplier_id: v.string(),
    name: v.string(),
    category,
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const supplierId = args.supplier_id.trim();
    const name = args.name.trim();
    if (!supplierId || !name) {
      throw new Error("請填寫供應商編號和名稱");
    }
    const existing = await ctx.db
      .query("suppliers")
      .withIndex("by_supplier_id", (q) => q.eq("supplier_id", supplierId))
      .unique();
    if (existing) {
      throw new Error("供應商編號已存在");
    }
    await ctx.db.insert("suppliers", {
      supplier_id: supplierId,
      name,
      category: args.category,
    });
    return supplierId;
  },
});

export const updatePart = mutation({
  args: {
    token: v.string(),
    part_id: v.string(),
    name: v.string(),
    category,
    lead_time_days: v.number(),
    daily_demand: v.number(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const name = args.name.trim();
    if (!name) throw new Error("名稱不可空白");
    assertNonNegativeInt(args.lead_time_days, "規劃交期");
    assertNonNegativeNumber(args.daily_demand, "日需求");
    const part = await ctx.db
      .query("parts")
      .withIndex("by_part_id", (q) => q.eq("part_id", args.part_id))
      .unique();
    if (!part) throw new Error("找不到零件");
    await ctx.db.patch(part._id, {
      name,
      category: args.category,
      lead_time_days: args.lead_time_days,
      daily_demand: args.daily_demand,
    });
    return part.part_id;
  },
});

export const upsertQuote = mutation({
  args: {
    token: v.string(),
    part_id: v.string(),
    supplier_id: v.string(),
    lead_time_days: v.number(),
    moq: v.number(),
    unit_price_hkd: v.number(),
    is_preferred: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    assertNonNegativeInt(args.lead_time_days, "發貨天數");
    if (!Number.isInteger(args.moq) || args.moq <= 0) {
      throw new Error("MOQ 必須是正整數");
    }
    assertNonNegativeInt(args.unit_price_hkd, "港幣單價");

    const part = await ctx.db
      .query("parts")
      .withIndex("by_part_id", (q) => q.eq("part_id", args.part_id))
      .unique();
    if (!part) throw new Error("找不到零件");
    const supplier = await ctx.db
      .query("suppliers")
      .withIndex("by_supplier_id", (q) => q.eq("supplier_id", args.supplier_id))
      .unique();
    if (!supplier) throw new Error("找不到供應商");

    if (args.is_preferred) {
      const quotes = await ctx.db
        .query("part_suppliers")
        .withIndex("by_part", (q) => q.eq("part_id", args.part_id))
        .collect();
      for (const quote of quotes) {
        if (quote.supplier_id !== args.supplier_id && quote.is_preferred) {
          await ctx.db.patch(quote._id, { is_preferred: false });
        }
      }
    }

    const existing = await ctx.db
      .query("part_suppliers")
      .withIndex("by_part_supplier", (q) =>
        q.eq("part_id", args.part_id).eq("supplier_id", args.supplier_id),
      )
      .unique();
    const fields = {
      lead_time_days: args.lead_time_days,
      moq: args.moq,
      unit_price_hkd: args.unit_price_hkd,
      is_preferred: args.is_preferred,
    };
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("part_suppliers", {
        part_id: args.part_id,
        supplier_id: args.supplier_id,
        ...fields,
      });
    }
    return { part_id: args.part_id, supplier_id: args.supplier_id };
  },
});

export const deleteQuote = mutation({
  args: {
    token: v.string(),
    part_id: v.string(),
    supplier_id: v.string(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin", "dispatcher"]);
    const quote = await ctx.db
      .query("part_suppliers")
      .withIndex("by_part_supplier", (q) =>
        q.eq("part_id", args.part_id).eq("supplier_id", args.supplier_id),
      )
      .unique();
    if (!quote) throw new Error("找不到報價");
    await ctx.db.delete(quote._id);
    return { part_id: args.part_id, supplier_id: args.supplier_id };
  },
});
