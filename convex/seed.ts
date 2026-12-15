import { mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { hashPassword, randomHex } from "../src/access/password";
import { requireUser } from "./guard";

const SNAPSHOT_AT = Date.parse("2026-12-02T08:00:00+08:00");

const parts = [
  {
    part_id: "BP-001",
    name: "前煞車線與套管 (Brake Cable)",
    category: "standard" as const,
    lead_time_days: 5,
    daily_demand: 12,
  },
  {
    part_id: "BP-002",
    name: '內胎 26吋 (Inner Tube 26")',
    category: "standard" as const,
    lead_time_days: 3,
    daily_demand: 20,
  },
  {
    part_id: "BP-003",
    name: '外胎 防刺加強版 (Tire 26" Anti-Puncture)',
    category: "standard" as const,
    lead_time_days: 7,
    daily_demand: 8,
  },
  {
    part_id: "BP-004",
    name: "智能車鎖總成 (Smart Lock Assembly)",
    category: "special_order" as const,
    lead_time_days: 21,
    daily_demand: 3.5,
  },
  {
    part_id: "BP-005",
    name: "變速指撥控制器 (Shifter Grip 3-Speed)",
    category: "special_order" as const,
    lead_time_days: 14,
    daily_demand: 2.5,
  },
  {
    part_id: "BP-006",
    name: "鏈條與防掉鏈套件 (Bike Chain & Guard)",
    category: "standard" as const,
    lead_time_days: 4,
    daily_demand: 6,
  },
  {
    part_id: "BP-007",
    name: "高精密軸承中軸 (Bottom Bracket BB)",
    category: "special_order" as const,
    lead_time_days: 18,
    daily_demand: 2,
  },
  {
    part_id: "BP-008",
    name: "腳踏板 (Pedal Pair - Heavy Duty)",
    category: "standard" as const,
    lead_time_days: 5,
    daily_demand: 5,
  },
  {
    part_id: "BP-009",
    name: "發電機前花轂總成 (Dynamo Hub Wheel)",
    category: "special_order" as const,
    lead_time_days: 25,
    daily_demand: 1.5,
  },
  {
    part_id: "BP-010",
    name: "LED一體化車頭燈 (Integrated Headlight)",
    category: "special_order" as const,
    lead_time_days: 15,
    daily_demand: 3,
  },
];

const locations = [
  {
    location_id: "WH-CENTRAL",
    name: "中央總倉",
    type: "central_warehouse" as const,
    district: "",
  },
  {
    location_id: "KIOSK-ST01",
    name: "沙田站 Kiosk #01",
    type: "repair_kiosk" as const,
    district: "沙田區",
  },
  {
    location_id: "KIOSK-TW02",
    name: "大圍站 Kiosk #02",
    type: "repair_kiosk" as const,
    district: "沙田區",
  },
  {
    location_id: "KIOSK-TP03",
    name: "大埔站 Kiosk #03",
    type: "repair_kiosk" as const,
    district: "大埔區",
  },
  {
    location_id: "KIOSK-MOS04",
    name: "馬鞍山 Kiosk #04",
    type: "repair_kiosk" as const,
    district: "沙田區",
  },
  {
    location_id: "KIOSK-YL05",
    name: "元朗站 Kiosk #05",
    type: "repair_kiosk" as const,
    district: "元朗區",
  },
];

const centralInventory = [
  { part_id: "BP-001", physical_qty: 110, in_transit_qty: 0 },
  { part_id: "BP-002", physical_qty: 80, in_transit_qty: 50 },
  { part_id: "BP-003", physical_qty: 95, in_transit_qty: 0 },
  { part_id: "BP-004", physical_qty: 40, in_transit_qty: 0 },
  { part_id: "BP-005", physical_qty: 20, in_transit_qty: 30 },
  { part_id: "BP-006", physical_qty: 55, in_transit_qty: 0 },
  { part_id: "BP-007", physical_qty: 18, in_transit_qty: 0 },
  { part_id: "BP-008", physical_qty: 70, in_transit_qty: 0 },
  { part_id: "BP-009", physical_qty: 15, in_transit_qty: 20 },
  { part_id: "BP-010", physical_qty: 35, in_transit_qty: 0 },
];

const kioskRequests = [
  {
    request_id: "REQ-20261202-001",
    part_id: "BP-001",
    kiosk_id: "KIOSK-ST01",
    kiosk_daily_avg: 3,
    requested_qty: 35,
  },
  {
    request_id: "REQ-20261202-002",
    part_id: "BP-001",
    kiosk_id: "KIOSK-TW02",
    kiosk_daily_avg: 2.5,
    requested_qty: 10,
  },
  {
    request_id: "REQ-20261202-003",
    part_id: "BP-002",
    kiosk_id: "KIOSK-TP03",
    kiosk_daily_avg: 5,
    requested_qty: 40,
  },
  {
    request_id: "REQ-20261202-004",
    part_id: "BP-002",
    kiosk_id: "KIOSK-ST01",
    kiosk_daily_avg: 4,
    requested_qty: 20,
  },
  {
    request_id: "REQ-20261202-005",
    part_id: "BP-004",
    kiosk_id: "KIOSK-ST01",
    kiosk_daily_avg: 1,
    requested_qty: 15,
  },
  {
    request_id: "REQ-20261202-006",
    part_id: "BP-004",
    kiosk_id: "KIOSK-YL05",
    kiosk_daily_avg: 0.8,
    requested_qty: 10,
  },
  {
    request_id: "REQ-20261202-007",
    part_id: "BP-005",
    kiosk_id: "KIOSK-MOS04",
    kiosk_daily_avg: 0.6,
    requested_qty: 15,
  },
  {
    request_id: "REQ-20261202-008",
    part_id: "BP-007",
    kiosk_id: "KIOSK-TP03",
    kiosk_daily_avg: 0.5,
    requested_qty: 8,
  },
  {
    request_id: "REQ-20261202-009",
    part_id: "BP-007",
    kiosk_id: "KIOSK-ST01",
    kiosk_daily_avg: 0.5,
    requested_qty: 4,
  },
  {
    request_id: "REQ-20261202-010",
    part_id: "BP-010",
    kiosk_id: "KIOSK-TW02",
    kiosk_daily_avg: 0.8,
    requested_qty: 12,
  },
  {
    request_id: "REQ-20261202-011",
    part_id: "BP-010",
    kiosk_id: "KIOSK-YL05",
    kiosk_daily_avg: 0.8,
    requested_qty: 8,
  },
];

/** One kiosk bin per pending request. Quantities are the listed ceil(Di × 7) rows. */
const kioskInventory = [
  { location_id: "KIOSK-ST01", part_id: "BP-001", physical_qty: 21 },
  { location_id: "KIOSK-TW02", part_id: "BP-001", physical_qty: 18 },
  { location_id: "KIOSK-TP03", part_id: "BP-002", physical_qty: 35 },
  { location_id: "KIOSK-ST01", part_id: "BP-002", physical_qty: 28 },
  { location_id: "KIOSK-ST01", part_id: "BP-004", physical_qty: 7 },
  { location_id: "KIOSK-YL05", part_id: "BP-004", physical_qty: 6 },
  { location_id: "KIOSK-MOS04", part_id: "BP-005", physical_qty: 5 },
  { location_id: "KIOSK-TP03", part_id: "BP-007", physical_qty: 4 },
  { location_id: "KIOSK-ST01", part_id: "BP-007", physical_qty: 4 },
  { location_id: "KIOSK-TW02", part_id: "BP-010", physical_qty: 6 },
  { location_id: "KIOSK-YL05", part_id: "BP-010", physical_qty: 6 },
];

const transactions = [
  {
    tx_id: "TRX-20261201-01",
    created_at: Date.parse("2026-12-01T09:30:00+08:00"),
    tx_type: "arrival" as const,
    part_id: "BP-002",
    qty: 100,
    from_location_id: "SUPPLIER",
    to_location_id: "WH-CENTRAL",
    staff_id: "陳技術員",
    notes: "例行採購批次到貨",
  },
  {
    tx_id: "TRX-20261201-02",
    created_at: Date.parse("2026-12-01T11:15:00+08:00"),
    tx_type: "transfer" as const,
    part_id: "BP-001",
    qty: 20,
    from_location_id: "WH-CENTRAL",
    to_location_id: "KIOSK-ST01",
    staff_id: "張調度員",
    notes: "支援沙田站週末維修潮",
  },
  {
    tx_id: "TRX-20261201-03",
    created_at: Date.parse("2026-12-01T14:00:00+08:00"),
    tx_type: "repair_consumed" as const,
    part_id: "BP-004",
    qty: 2,
    from_location_id: "WH-CENTRAL",
    to_location_id: "REPAIRED_BIKE",
    staff_id: "李師傅",
    notes: "單車編號 LB-8821 車鎖進水故障更換",
  },
  {
    tx_id: "TRX-20261202-01",
    created_at: Date.parse("2026-12-02T08:45:00+08:00"),
    tx_type: "transfer" as const,
    part_id: "BP-002",
    qty: 30,
    from_location_id: "WH-CENTRAL",
    to_location_id: "KIOSK-TP03",
    staff_id: "張調度員",
    notes: "大埔站緊急補調內胎",
  },
  {
    tx_id: "TRX-20261202-02",
    created_at: Date.parse("2026-12-02T10:20:00+08:00"),
    tx_type: "arrival" as const,
    part_id: "BP-005",
    qty: 50,
    from_location_id: "SUPPLIER",
    to_location_id: "WH-CENTRAL",
    staff_id: "陳技術員",
    notes: "特殊訂購批次清關到貨",
  },
  {
    tx_id: "TRX-20261202-03",
    created_at: Date.parse("2026-12-02T11:30:00+08:00"),
    tx_type: "kiosk_to_kiosk" as const,
    part_id: "BP-001",
    qty: 10,
    from_location_id: "KIOSK-TW02",
    to_location_id: "KIOSK-ST01",
    staff_id: "王巡檢員",
    notes: "啟動橫向互援支援沙田",
  },
];

const suppliers = [
  { supplier_id: "SUP-A", name: "供應商 A", category: "standard" as const },
  { supplier_id: "SUP-B", name: "本地急件倉", category: "standard" as const },
  {
    supplier_id: "SUP-OS",
    name: "海外特約廠",
    category: "special_order" as const,
  },
  {
    supplier_id: "SUP-EU",
    name: "歐洲零件廠",
    category: "special_order" as const,
  },
];

const quotes = [
  {
    part_id: "BP-001",
    supplier_id: "SUP-A",
    lead_time_days: 5,
    moq: 20,
    unit_price_hkd: 48,
    is_preferred: true,
  },
  {
    part_id: "BP-001",
    supplier_id: "SUP-B",
    lead_time_days: 2,
    moq: 5,
    unit_price_hkd: 62,
    is_preferred: false,
  },
  {
    part_id: "BP-002",
    supplier_id: "SUP-A",
    lead_time_days: 3,
    moq: 24,
    unit_price_hkd: 18,
    is_preferred: true,
  },
  {
    part_id: "BP-003",
    supplier_id: "SUP-A",
    lead_time_days: 7,
    moq: 8,
    unit_price_hkd: 120,
    is_preferred: true,
  },
  {
    part_id: "BP-004",
    supplier_id: "SUP-OS",
    lead_time_days: 21,
    moq: 4,
    unit_price_hkd: 980,
    is_preferred: true,
  },
  {
    part_id: "BP-004",
    supplier_id: "SUP-EU",
    lead_time_days: 35,
    moq: 2,
    unit_price_hkd: 1120,
    is_preferred: false,
  },
  {
    part_id: "BP-005",
    supplier_id: "SUP-OS",
    lead_time_days: 14,
    moq: 6,
    unit_price_hkd: 260,
    is_preferred: true,
  },
  {
    part_id: "BP-006",
    supplier_id: "SUP-A",
    lead_time_days: 4,
    moq: 12,
    unit_price_hkd: 55,
    is_preferred: true,
  },
  {
    part_id: "BP-007",
    supplier_id: "SUP-OS",
    lead_time_days: 18,
    moq: 2,
    unit_price_hkd: 540,
    is_preferred: true,
  },
  {
    part_id: "BP-008",
    supplier_id: "SUP-A",
    lead_time_days: 5,
    moq: 10,
    unit_price_hkd: 32,
    is_preferred: true,
  },
  {
    part_id: "BP-009",
    supplier_id: "SUP-OS",
    lead_time_days: 25,
    moq: 1,
    unit_price_hkd: 1680,
    is_preferred: true,
  },
  {
    part_id: "BP-010",
    supplier_id: "SUP-OS",
    lead_time_days: 15,
    moq: 3,
    unit_price_hkd: 210,
    is_preferred: true,
  },
];

const purchaseOrders: Array<{
  po_id: string;
  supplier_id: string;
  part_id: string;
  ordered_qty: number;
  unit_price_hkd: number;
  received_qty: number;
  status: "received" | "cancelled";
  expected_on: string;
  created_at: number;
  sent_at?: number;
  staff_id: string;
}> = [
  {
    po_id: "PO-20261118-01",
    supplier_id: "SUP-A",
    part_id: "BP-001",
    ordered_qty: 40,
    unit_price_hkd: 25,
    received_qty: 40,
    status: "received",
    expected_on: "2026-11-23",
    created_at: Date.parse("2026-11-18T10:00:00+08:00"),
    sent_at: Date.parse("2026-11-18T10:05:00+08:00"),
    staff_id: "張調度員",
  },
  {
    po_id: "PO-20261120-01",
    supplier_id: "SUP-OS",
    part_id: "BP-005",
    ordered_qty: 6,
    unit_price_hkd: 210,
    received_qty: 0,
    status: "cancelled",
    expected_on: "2026-11-30",
    created_at: Date.parse("2026-11-20T16:00:00+08:00"),
    staff_id: "張調度員",
  },
  {
    po_id: "PO-20261125-01",
    supplier_id: "SUP-A",
    part_id: "BP-002",
    ordered_qty: 80,
    unit_price_hkd: 12,
    received_qty: 80,
    status: "received",
    expected_on: "2026-11-28",
    created_at: Date.parse("2026-11-25T14:30:00+08:00"),
    sent_at: Date.parse("2026-11-25T14:35:00+08:00"),
    staff_id: "張調度員",
  },
  {
    po_id: "PO-20261128-01",
    supplier_id: "SUP-OS",
    part_id: "BP-004",
    ordered_qty: 10,
    unit_price_hkd: 480,
    received_qty: 10,
    status: "received",
    expected_on: "2026-12-01",
    created_at: Date.parse("2026-11-28T09:15:00+08:00"),
    sent_at: Date.parse("2026-11-28T09:20:00+08:00"),
    staff_id: "張調度員",
  },
];

const DEMO_PASSWORD = "loco-demo";

const demoUsers = [
  { username: "admin", display_name: "管理員", role: "admin" as const },
  { username: "dispatcher", display_name: "張調度員", role: "dispatcher" as const },
  { username: "technician", display_name: "李師傅", role: "technician" as const },
];

const TABLES = [
  "parts",
  "locations",
  "inventory",
  "inventory_transactions",
  "kiosk_requests",
  "approval_logs",
  "suppliers",
  "part_suppliers",
  "purchase_orders",
  "users",
  "sessions",
] as const;

async function deleteAll(ctx: MutationCtx) {
  for (const table of TABLES) {
    const rows = await ctx.db.query(table).collect();
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
  }
}

export const restore = mutation({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const existingUsers = await ctx.db.query("users").collect();
    if (existingUsers.length > 0) {
      if (!args.token) throw new Error("請先登入");
      await requireUser(ctx, args.token, ["admin"]);
    }
    await deleteAll(ctx);

    for (const part of parts) {
      await ctx.db.insert("parts", part);
    }
    for (const location of locations) {
      await ctx.db.insert("locations", { ...location, status: "active" as const });
    }
    for (const row of centralInventory) {
      await ctx.db.insert("inventory", {
        location_id: "WH-CENTRAL",
        part_id: row.part_id,
        physical_qty: row.physical_qty,
        in_transit_qty: row.in_transit_qty,
        updated_at: SNAPSHOT_AT,
      });
    }
    for (const row of kioskInventory) {
      await ctx.db.insert("inventory", {
        location_id: row.location_id,
        part_id: row.part_id,
        physical_qty: row.physical_qty,
        in_transit_qty: 0,
        updated_at: SNAPSHOT_AT,
      });
    }
    for (const tx of transactions) {
      await ctx.db.insert("inventory_transactions", tx);
    }
    for (const request of kioskRequests) {
      await ctx.db.insert("kiosk_requests", {
        ...request,
        approved_qty: 0,
        is_surge: true,
        status: "pending",
        created_at: SNAPSHOT_AT,
      });
    }
    for (const supplier of suppliers) {
      await ctx.db.insert("suppliers", supplier);
    }
    for (const quote of quotes) {
      await ctx.db.insert("part_suppliers", quote);
    }
    for (const order of purchaseOrders) {
      const { sent_at, ...rest } = order;
      if (sent_at === undefined) {
        await ctx.db.insert("purchase_orders", rest);
      } else {
        await ctx.db.insert("purchase_orders", { ...rest, sent_at });
      }
    }

    for (const user of demoUsers) {
      const passwordSalt = randomHex(16);
      await ctx.db.insert("users", {
        username: user.username,
        display_name: user.display_name,
        role: user.role,
        password_hash: await hashPassword(DEMO_PASSWORD, passwordSalt),
        password_salt: passwordSalt,
        status: "active",
        session_version: 0,
        created_at: SNAPSHOT_AT,
      });
    }

    return {
      parts: parts.length,
      locations: locations.length,
      inventory: centralInventory.length + kioskInventory.length,
      transactions: transactions.length,
      requests: kioskRequests.length,
      suppliers: suppliers.length,
      quotes: quotes.length,
      purchase_orders: purchaseOrders.length,
    };
  },
});
