# Purchase products and reports

- 類型：子代理
- 開始：2026-12-15 10:53 HKT
- 最後更新：2026-12-15 11:12 HKT
- 模型：grok-4.7-high
- 分支：`main`
- 訊息：5（用戶 1，助手 4）
- 原對話：[Purchase products and reports](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/thread:subagent:34b3168cd9682651)
- 所屬對話：[LocoBike 備件追蹤系統實作](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/b28a4aee-6acb-46e0-909d-ebcd37555717)

下面只收用戶同助手寫出嚟嘅對話，按時間排列。工具呼叫同內部活動冇收錄。

## 用戶 · 2026-12-15 10:53 HKT

You are the T7 child. Do the work yourself. Do not start subagents. Do not commit. Do not add npm packages. Do not edit files outside this allow-list:
- convex/products.ts
- convex/purchaseOrders.ts
- convex/reports.ts
- src/reports/**
- app/products/**
- app/purchase/**
- app/reports/**
- app/warehouse/**

Another agent is editing app/layout.tsx, app/globals.css, app/page.tsx, app/approvals/**, and app/kiosk/**. Do not touch those. Do not edit convex/schema.ts, convex/seed.ts, convex/inventory.ts, convex/requests.ts, or convex/dispatch.ts.

Workspace: /home/cychan/projects/cychan18/loco-vibeathons-261215

Read docs/scope.md sections 「資料」「計算」「Convex 函數」 and the four HTML drafts:
- docs/designs/products.html
- docs/designs/purchase.html
- docs/designs/purchase-report.html
- docs/designs/warehouse.html
Also read src/engine/index.ts and convex/inventory.ts so you reuse the engine and match existing Convex style. Read node_modules/convex/docs/what-to-use-when.md briefly.

Traditional Chinese UI. Time zone Asia/Hong_Kong. No login. Dispatcher name 張調度員. No new packages. Pages use useQuery / useMutation from "convex/react" and api from "@/convex/_generated/api". Client components ('use client') for hooks. You may replace the placeholder pages already in those four directories.

Use Tailwind classes that exist without a custom theme (bg-white, border, text-red-700, text-amber-700, text-emerald-700, and so on). Do not edit app/globals.css. Mirror the draft layout: tables, forms, the same labels and seed numbers.

## src/reports

Pure functions, no Convex import. Vitest in src/reports/**/*.test.ts. Existing vitest include is src/**/*.test.ts.

purchaseAmounts(orders, range?) where each order has:
poId, supplierId, supplierName, partId, partName, orderedQty, receivedQty, unitPriceHkd, status ("draft"|"sent"|"partial"|"received"|"cancelled"), createdAt (ms).
range: { from?: "YYYY-MM-DD", to?: "YYYY-MM-DD" } compared to the Asia/Hong_Kong calendar date of createdAt, inclusive. Use Intl with timeZone Asia/Hong_Kong. Empty from/to means no bound.

Cancelled orders stay in lines with excluded: true and the label reason 不計入合計. They are omitted from orderedTotal, receivedTotal, outstandingTotal, bySupplier, and byPart.
Included money, integer HKD:
- ordered = orderedQty * unitPriceHkd
- received = receivedQty * unitPriceHkd
- outstanding = (orderedQty - receivedQty) * unitPriceHkd
Draft/sent/partial/received all count. Only cancelled is excluded.

Return:
{ orderedTotal, receivedTotal, outstandingTotal, bySupplier: { supplierId, supplierName, ordered, received, outstanding }[], byPart: { partId, partName, ordered, received, outstanding }[], lines: { ...order fields, ordered, received, outstanding, excluded }[] }
Sort suppliers and parts by amount ordered descending, then id.

Test the four historical orders from docs/scope.md with no date filter:
- PO-20261118-01 received SUP-A 供應商 A BP-001 40×25 received 40, created 2026-11-18T10:00:00+08:00 → 1000
- PO-20261120-01 cancelled SUP-OS 海外特約廠 BP-005 6×210 received 0, created 2026-11-20T16:00:00+08:00, excluded, not in totals
- PO-20261125-01 received SUP-A BP-002 80×12 received 80, created 2026-11-25T14:30:00+08:00 → 960
- PO-20261128-01 received SUP-OS BP-004 10×480 received 10, created 2026-11-28T09:15:00+08:00 → 4800
Unfiltered totals 6760 / 6760 / 0. 供應商 A 1960. 海外特約廠 4800. Parts BP-004 4800, BP-001 1000, BP-002 960. Cancelled line remains.
Also test a from/to window that drops one included order and still keeps a cancelled order inside the window on the lines only.

## Convex

convex/reports.ts reports.purchaseAmounts query args { from: optional string, to: optional string }. Load purchase_orders joined to suppliers and parts, pass them to the pure function, return its result. Do not reimplement the money math in the query.

convex/products.ts
- products.list query: every part with its part_suppliers quotes and supplier name/category. Also return the supplier master list.
- products.createSupplier mutation { supplier_id, name, category: "standard"|"special_order" }. Reject duplicate supplier_id.
- products.updatePart mutation { part_id, name, category, lead_time_days, daily_demand }. Update the part only. Do not change quote rows or quote lead times.
- products.upsertQuote mutation { part_id, supplier_id, lead_time_days, moq, unit_price_hkd, is_preferred }. Insert or patch the one (part_id, supplier_id) row. If is_preferred is true, clear is_preferred on the other quotes for that part in the SAME mutation. Do not change parts.lead_time_days.
- products.deleteQuote mutation { part_id, supplier_id }. Delete that one row.

convex/purchaseOrders.ts
- purchaseOrders.list query: all purchase orders with supplier name, part name, outstanding qty.
- purchaseOrders.create mutation { part_id, ordered_qty: optional number }.
  Reject if that part already has a purchase order in draft, sent, or partial.
  Supplier: among suppliers whose category equals the part category, pick the supplier_id that sorts first (standard → SUP-A, special_order → SUP-EU). This is NOT necessarily the preferred supplier.
  Unit price: the part's is_preferred quote unit_price_hkd, or 0 if none.
  Quantity: args.ordered_qty if provided, otherwise ROQ from the engine using current central stock, in_transit, and kiosk_requests (same committedQuantity / safetyStock / reorderPoint / targetMaxStock / reorderQuantity inputs as inventory.radar). Reject qty that is not a positive integer. If ROQ is 0, reject and ask for an explicit ordered_qty... actually if they pass ordered_qty use it even when ROQ is 0. If omitted and ROQ is 0, throw.
  Insert status draft, received_qty 0, staff_id 張調度員, created_at Date.now(), no sent_at.
  expected_on: Asia/Hong_Kong today plus parts.lead_time_days, YYYY-MM-DD.
  po_id: PO-YYYYMMDD-NN using the Hong Kong date, NN incrementing among existing ids that day.
  Do not change inventory.
- purchaseOrders.updateQty mutation { po_id, ordered_qty }. Only status draft. Positive integer. Do not change inventory.
- purchaseOrders.send mutation { po_id }. Only draft. In ONE mutation: set status sent, sent_at Date.now(), and add ordered_qty to WH-CENTRAL inventory in_transit_qty for that part (the central row exists in the seed). Do not change physical_qty.
- purchaseOrders.receive mutation { po_id, qty }. Only sent or partial. qty positive integer and qty <= ordered_qty - received_qty. In ONE mutation: increase received_qty, set status to received when fully received else partial, decrease WH-CENTRAL in_transit_qty by qty (not below 0), increase WH-CENTRAL physical_qty by qty, and insert inventory_transactions tx_type arrival, from_location_id = the order's supplier_id (not the sentinel SUPPLIER), to_location_id WH-CENTRAL, staff_id 張調度員, notes mentioning the po_id. Unique tx_id.

## Pages

/products: 新增供應商 form (supplier_id, name, category). Part cards, at least BP-001 and BP-004 visible with the others. Editable name, category, 規劃交期 lead_time_days, 日需求 daily_demand, save via updatePart. Quotes: 發貨天數, MOQ, 港幣單價, 首選 checkbox, save via upsertQuote, delete via deleteQuote. Show every part from products.list, not only two.

/purchase: Top table is parts from useQuery(api.inventory.radar, {}) whose status is not HEALTHY (EI <= ROP). Seed shows 7: BP-004, BP-007, BP-010, BP-005, BP-009 marked 採購逾期 when reorder_overdue, plus BP-001, BP-002. Each row has an ordered qty input defaulting to suggested_reorder_qty and a button 開立草稿 calling purchaseOrders.create. If the URL has ?part=BP-004, scroll or highlight that row. Bottom table is purchaseOrders.list. Draft rows: edit qty and 儲存 (updateQty), and 發出 (send). sent/partial rows: input defaulting to outstanding and 收貨對單 (receive). Show status in Chinese: 草稿 / 已發出 / 部分收貨 / 已收貨 / 已取消. Historical seed orders appear here and are not drafts.

/reports/purchases: date inputs 由 / 至 (type=date). Blank means unfiltered. Three cards HK$6,760 / HK$6,760 / HK$0 on the seed with empty dates. Then 按供應商, 按零件, and 明細. Cancelled PO-20261120-01 stays in 明細 with 不計入合計. Format HKD with thousands separators.

/warehouse: useQuery(api.inventory.kioskStock, {}). 11 seed rows. Search box matches station name, location_id, part name, or part_id. District select: 全部區域 / 沙田區 / 大埔區 / 元朗區. Sort by station, district, part, or physical qty. These quantities are not the central radar.

## Verify

Run npm test. Then:
npx convex dev --once --typecheck disable
npx convex run seed:restore
npx convex run reports:purchaseAmounts
Confirm 6760 / 6760 / 0 and that PO-20261120-01 is excluded but present.
Then create a draft for BP-003 with ordered_qty 4 (it is HEALTHY so ROQ is 0; pass the qty), send it, receive 4, and confirm via inventory:radar that BP-003 central_physical became 99 and in_transit is back to 0. Then npx convex run seed:restore so the deployment is clean again. Do not leave a convex dev watcher running.

If codegen types are stale until dev --once, run that before assuming the UI imports are wrong.

Final response: test summary, the unfiltered report totals, and the BP-003 physical qty after the receive check, plus confirmation seed:restore ran again.

## 助手 · 2026-12-15 10:53 HKT

I'll read the scope, the four HTML drafts, and the existing engine and Convex inventory code so the new reports, mutations, and pages match them.

## 助手 · 2026-12-15 11:04 HKT

The report math stays in a pure function, and the Convex mutations will follow the existing inventory style. I’ll add the calculations, the three Convex modules, and the four pages next.

## 助手 · 2026-12-15 11:09 HKT

Unit tests passed. Next I’ll push the Convex functions once, restore the seed, and check the purchase totals and the BP-003 receipt.

## 助手 · 2026-12-15 11:12 HKT

Vitest passed 45 tests in 3 files, including the purchase-amount cases. Unfiltered report totals are **6,760 / 6,760 / 0**. `PO-20261120-01` stays on the detail lines with `excluded: true` and is left out of the totals, supplier sums, and part sums.

After creating a draft for BP-003 with quantity 4, sending it, and receiving 4, the radar showed **central physical 99** and **in transit 0**. `seed:restore` ran again afterward: 4 purchase orders, 12 quotes, and 6 inventory transactions. No Convex dev watcher is still running.
