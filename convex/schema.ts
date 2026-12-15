import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const partCategory = v.union(
  v.literal("standard"),
  v.literal("special_order"),
);

const locationType = v.union(
  v.literal("central_warehouse"),
  v.literal("repair_kiosk"),
);

const txType = v.union(
  v.literal("arrival"),
  v.literal("transfer"),
  v.literal("repair_consumed"),
  v.literal("kiosk_to_kiosk"),
);

const requestStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("shipped"),
  v.literal("in_transit"),
  v.literal("received"),
  v.literal("rejected"),
  v.literal("dispatched"),
);

const approvalAction = v.union(
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("shipped"),
  v.literal("in_transit"),
  v.literal("received"),
);

const purchaseOrderStatus = v.union(
  v.literal("draft"),
  v.literal("sent"),
  v.literal("partial"),
  v.literal("received"),
  v.literal("cancelled"),
);

const recordStatus = v.union(
  v.literal("active"),
  v.literal("inactive"),
  v.literal("deleted"),
);

const userRole = v.union(
  v.literal("admin"),
  v.literal("dispatcher"),
  v.literal("technician"),
);

export default defineSchema({
  parts: defineTable({
    part_id: v.string(),
    name: v.string(),
    category: partCategory,
    lead_time_days: v.number(),
    daily_demand: v.number(),
  }).index("by_part_id", ["part_id"]),

  locations: defineTable({
    location_id: v.string(),
    name: v.string(),
    type: locationType,
    district: v.string(),
    status: v.optional(recordStatus),
  }).index("by_location_id", ["location_id"]),

  users: defineTable({
    username: v.string(),
    display_name: v.string(),
    role: userRole,
    password_hash: v.string(),
    password_salt: v.string(),
    status: recordStatus,
    session_version: v.number(),
    created_at: v.number(),
  }).index("by_username", ["username"]),

  sessions: defineTable({
    token: v.string(),
    username: v.string(),
    session_version: v.number(),
    created_at: v.number(),
  }).index("by_token", ["token"]),

  inventory: defineTable({
    location_id: v.string(),
    part_id: v.string(),
    physical_qty: v.number(),
    in_transit_qty: v.number(),
    updated_at: v.number(),
  })
    .index("by_location_and_part", ["location_id", "part_id"])
    .index("by_location", ["location_id"]),

  inventory_transactions: defineTable({
    tx_id: v.string(),
    part_id: v.string(),
    from_location_id: v.string(),
    to_location_id: v.string(),
    tx_type: txType,
    qty: v.number(),
    staff_id: v.string(),
    notes: v.string(),
    created_at: v.number(),
  })
    .index("by_tx_id", ["tx_id"])
    .index("by_part", ["part_id"]),

  kiosk_requests: defineTable({
    request_id: v.string(),
    kiosk_id: v.string(),
    part_id: v.string(),
    kiosk_daily_avg: v.number(),
    requested_qty: v.number(),
    approved_qty: v.number(),
    is_surge: v.boolean(),
    status: requestStatus,
    created_at: v.number(),
    shipped_at: v.optional(v.number()),
    received_at: v.optional(v.number()),
  })
    .index("by_request_id", ["request_id"])
    .index("by_part", ["part_id"])
    .index("by_status", ["status"])
    .index("by_kiosk", ["kiosk_id"]),

  approval_logs: defineTable({
    log_id: v.string(),
    request_id: v.string(),
    action: approvalAction,
    actor: v.string(),
    approved_qty: v.number(),
    created_at: v.number(),
  })
    .index("by_log_id", ["log_id"])
    .index("by_request", ["request_id"])
    .index("by_created_at", ["created_at"]),

  suppliers: defineTable({
    supplier_id: v.string(),
    name: v.string(),
    category: partCategory,
  }).index("by_supplier_id", ["supplier_id"]),

  part_suppliers: defineTable({
    part_id: v.string(),
    supplier_id: v.string(),
    lead_time_days: v.number(),
    moq: v.number(),
    unit_price_hkd: v.number(),
    is_preferred: v.boolean(),
  })
    .index("by_part", ["part_id"])
    .index("by_part_supplier", ["part_id", "supplier_id"]),

  purchase_orders: defineTable({
    po_id: v.string(),
    supplier_id: v.string(),
    part_id: v.string(),
    ordered_qty: v.number(),
    unit_price_hkd: v.number(),
    received_qty: v.number(),
    status: purchaseOrderStatus,
    expected_on: v.string(),
    created_at: v.number(),
    sent_at: v.optional(v.number()),
    staff_id: v.string(),
  })
    .index("by_po_id", ["po_id"])
    .index("by_part", ["part_id"])
    .index("by_status", ["status"]),
});
