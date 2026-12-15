# Convex schema and seed

- 類型：子代理
- 開始：2026-12-15 10:28 HKT
- 最後更新：2026-12-15 10:31 HKT
- 模型：grok-4.7-high
- 分支：`main`
- 訊息：4（用戶 1，助手 3）
- 原對話：[Convex schema and seed](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/thread:subagent:2bc8178bac15be57)
- 所屬對話：[LocoBike 備件追蹤系統實作](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/b28a4aee-6acb-46e0-909d-ebcd37555717)

下面只收用戶同助手寫出嚟嘅對話，按時間排列。工具呼叫同內部活動冇收錄。

## 用戶 · 2026-12-15 10:28 HKT

You are the T3 child. Do the work yourself. Do not start subagents, do not commit, do not add npm packages, do not import src/engine (it is being written in parallel). Edit ONLY convex/schema.ts and convex/seed.ts.

Workspace: /home/cychan/projects/cychan18/loco-vibeathons-261215

Before writing Convex code, read node_modules/convex/docs/what-to-use-when.md and the schema guide under node_modules/convex/docs/ (index.md lists pages). Then read SPEC.md sections 3 and 6 and docs/scope.md 「資料」.

The Convex dev deployment is already linked in .env.local (project loco-vibeathons-2026-12-15, team cychan-loco). Do not reconfigure, do not create a project, do not deploy prod.

Create eight Convex tables. Business ids are strings. Use these table and field names:

1. parts: part_id, name, category ("standard"|"special_order"), lead_time_days (number), daily_demand (number). Index by_part_id on part_id.
2. locations: location_id, name, type ("central_warehouse"|"repair_kiosk"), district (string). Index by_location_id.
3. inventory: location_id, part_id, physical_qty, in_transit_qty, updated_at (number ms). Index by_location_and_part on [location_id, part_id] and by_location on location_id.
4. inventory_transactions: tx_id, part_id, from_location_id, to_location_id, tx_type ("arrival"|"transfer"|"repair_consumed"|"kiosk_to_kiosk"), qty, staff_id, notes, created_at (number ms). Index by_tx_id, by_part on part_id.
5. kiosk_requests: request_id, kiosk_id, part_id, kiosk_daily_avg, requested_qty, approved_qty (number), is_surge (boolean), status ("pending"|"approved"|"dispatched"|"rejected"), created_at (number ms). Index by_request_id, by_part, by_status, by_kiosk.
6. suppliers: supplier_id, name, category ("standard"|"special_order"). Index by_supplier_id.
7. part_suppliers: part_id, supplier_id, lead_time_days, moq, unit_price_hkd (integer), is_preferred (boolean). Index by_part, and by_part_supplier on [part_id, supplier_id].
8. purchase_orders: po_id, supplier_id, part_id, ordered_qty, unit_price_hkd, received_qty, status ("draft"|"sent"|"partial"|"received"|"cancelled"), expected_on (string YYYY-MM-DD), created_at (number ms), sent_at (optional number), staff_id. Index by_po_id, by_part, by_status.

No settings table. No reserved-stock, MOQ-in-calculation, or neighbor-transfer tables. SUPPLIER and REPAIRED_BIKE are sentinel strings on transactions, not location rows.

convex/seed.ts exports `restore` as a public mutation with args {}. It deletes every row of the eight tables, then inserts the seed, and returns counts. It must be safe to run twice. Do not leave a convex dev watcher running.

Seed from SPEC section 6 plus docs/scope.md:

Parts: the 10 rows in SPEC 6.1 with those exact names, categories, L, D. Do not store k on the part.

Locations exactly:
- WH-CENTRAL 中央總倉 central_warehouse district ""
- KIOSK-ST01 沙田站 Kiosk #01 repair_kiosk 沙田區
- KIOSK-TW02 大圍站 Kiosk #02 repair_kiosk 沙田區 (Tai Wai, Sha Tin, not Tsuen Wan)
- KIOSK-TP03 大埔站 Kiosk #03 repair_kiosk 大埔區
- KIOSK-MOS04 馬鞍山 Kiosk #04 repair_kiosk 沙田區
- KIOSK-YL05 元朗站 Kiosk #05 repair_kiosk 元朗區

Central inventory snapshot ONLY (do not replay transactions onto it). in_transit_qty 0 except where noted:
BP-001 110/0, BP-002 80/50, BP-003 95/0, BP-004 40/0, BP-005 20/30, BP-006 55/0, BP-007 18/0, BP-008 70/0, BP-009 15/20, BP-010 35/0. location_id WH-CENTRAL.

Kiosk physical inventory, one row per pending request, qty = ceil(that row's kiosk daily avg * 7), in_transit 0. These 11 rows, do not change them:
KIOSK-ST01 BP-001 21, KIOSK-TW02 BP-001 18, KIOSK-TP03 BP-002 35, KIOSK-ST01 BP-002 28, KIOSK-ST01 BP-004 7, KIOSK-YL05 BP-004 6, KIOSK-MOS04 BP-005 5, KIOSK-TP03 BP-007 4, KIOSK-ST01 BP-007 4, KIOSK-TW02 BP-010 6, KIOSK-YL05 BP-010 6.

11 kiosk_requests from SPEC 6.3, all status pending, is_surge true, approved_qty 0. Use the Di and Ri in that table. created_at may be 2026-12-02T08:00:00+08:00.

6 inventory_transactions from SPEC 6.4. qty is absolute. Timestamps are Asia/Hong_Kong via Date.parse with +08:00 (example 2026-12-01T09:30:00+08:00). Insert the log only. Do not change central physical or in_transit because of them. Notes and staff_id exactly as SPEC.

Suppliers:
SUP-A 供應商 A standard
SUP-B 本地急件倉 standard
SUP-OS 海外特約廠 special_order
SUP-EU 歐洲零件廠 special_order

12 part_suppliers quotes exactly as docs/scope.md (lead time, MOQ, HKD price, preferred). BP-001 and BP-004 have a second supplier. Quote lead_time_days is the supplier ship time and must not be copied onto parts.lead_time_days.

4 historical purchase orders, staff_id 張調度員. They do not change inventory or in_transit. Prices are order snapshots, not the quote master.
- PO-20261118-01 received SUP-A BP-001 ordered 40 price 25 received 40, created 2026-11-18T10:00:00+08:00, sent 2026-11-18T10:05:00+08:00, expected_on 2026-11-23
- PO-20261120-01 cancelled SUP-OS BP-005 ordered 6 price 210 received 0, created 2026-11-20T16:00:00+08:00, no sent_at, expected_on 2026-11-30
- PO-20261125-01 received SUP-A BP-002 ordered 80 price 12 received 80, created 2026-11-25T14:30:00+08:00, sent 2026-11-25T14:35:00+08:00, expected_on 2026-11-28
- PO-20261128-01 received SUP-OS BP-004 ordered 10 price 480 received 10, created 2026-11-28T09:15:00+08:00, sent 2026-11-28T09:20:00+08:00, expected_on 2026-12-01

After the files are written, run once: `npx convex dev --once --typecheck disable` from the workspace. If the schema push fails, fix schema.ts or seed.ts and run it once more. Then run `npx convex run seed:restore` and confirm the returned counts are parts 10, locations 6, inventory 21, transactions 6, requests 11, suppliers 4, quotes 12, purchase orders 4. Run restore a second time and confirm it still succeeds (idempotent).

Final response: the restore return value, and whether both convex dev --once and the two restore runs succeeded. Quote any error.

## 助手 · 2026-12-15 10:28 HKT

I'll read the Convex schema guidance and the spec sections first, then write only `convex/schema.ts` and `convex/seed.ts`.

## 助手 · 2026-12-15 10:29 HKT

The schema guide uses `defineTable`, `v.literal` unions, and `.index`. I'll pull the exact part names from the spec, then write the two Convex files.

## 助手 · 2026-12-15 10:31 HKT

`seed:restore` returned the same counts both times:

```json
{
  "inventory": 21,
  "locations": 6,
  "parts": 10,
  "purchase_orders": 4,
  "quotes": 12,
  "requests": 11,
  "suppliers": 4,
  "transactions": 6
}
```

`npx convex dev --once --typecheck disable` succeeded, and both `npx convex run seed:restore` runs succeeded. No errors.
