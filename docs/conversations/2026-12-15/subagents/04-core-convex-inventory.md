# Core Convex inventory functions

- 類型：子代理
- 開始：2026-12-15 10:42 HKT
- 最後更新：2026-12-15 10:51 HKT
- 模型：grok-4.7-high
- 分支：`main`
- 訊息：5（用戶 1，助手 4）
- 原對話：[Core Convex inventory functions](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/thread:subagent:ddd8ecd59bc1e9a9)
- 所屬對話：[LocoBike 備件追蹤系統實作](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/b28a4aee-6acb-46e0-909d-ebcd37555717)

下面只收用戶同助手寫出嚟嘅對話，按時間排列。工具呼叫同內部活動冇收錄。

## 用戶 · 2026-12-15 10:42 HKT

You are the T5 child. Do the work yourself. Do not start subagents. Do not commit. Do not add npm packages. Edit ONLY these files:
- convex/inventory.ts
- convex/requests.ts
- convex/dispatch.ts

Do not edit schema, seed, src/engine, or app files. Another agent is editing app/ at the same time. Do not touch those.

Workspace: /home/cychan/projects/cychan18/loco-vibeathons-261215

Read node_modules/convex/docs/what-to-use-when.md (short). Read SPEC.md section 4 and docs/scope.md 「Convex 函數」. The dev deployment is already in .env.local. Do not reconfigure it. Do not create a prod deployment.

Call the pure functions in src/engine. Import from "../src/engine". Do not reimplement SS, ROP, EI, ROQ, surge, J, or transfer math. Database fields are snake_case. Engine args are camelCase. Map at the boundary.

Engine exports you should use:
- safetyStock(category, dailyDemand, leadTimeDays)
- reorderPoint(dailyDemand, leadTimeDays, safetyStockQty)
- targetMaxStock(dailyDemand, safetyStockQty)
- committedQuantity(requests) — pending adds requestedQty, approved adds approvedQty, dispatched/rejected add 0
- effectiveInventory(centralPhysical, inTransit, committed)
- reorderQuantity(ei, rop, targetMax)
- healthStatus(ei, ss, rop)
- displayDaysOfCover(ei, dailyDemand) for the returned days_of_cover (4 decimals)
- reorderOverdue(ei, dailyDemand, leadTimeDays) which compares the unrounded ratio
- healthRatio(ei, rop) 3 decimals
- isSurge(requestedQty, centralPhysical, kioskDailyAvg)
- surgeReasons(...)
- fairShareFloor(centralPhysical, ss, requestCount)
- suggestedFirstQty(surge, requestedQty, fairShare)
- unfulfilledGap(requestedQty, suggested)
- transferLabel(gap)
- suggestKioskTransfer(requestingLocationId, gap, stocks) where stocks are { locationId, physicalQty }

Dataset is tiny (10 parts, 11 requests). .collect() is acceptable. Do not install aggregate or any package. Use the indexes already on the schema (by_part_id, by_location_id, by_location_and_part, by_request_id, by_part, by_status).

Implement:

1. inventory.radar query. Args optional: category ("standard"|"special_order"), status ("CRITICAL_RISK"|"WARNING_REORDER"|"HEALTHY"). `summary` is ALWAYS the unfiltered full set. `items` respect the filters.
summary: { critical_count, warning_count, healthy_count, pending_surge_requests, in_transit_sku_count }
Also timestamp ISO string.
Each item, snake_case, matching SPEC 4.2:
part_id, name, category, lead_time_days, daily_demand, central_physical, in_transit_qty, pending_requests (sum of pending requested_qty only), effective_inventory, safety_stock, reorder_point, target_max_stock, health_ratio, days_of_cover, reorder_overdue, status, suggested_reorder_qty.
EI uses committedQuantity (pending requested_qty + approved approved_qty), not the pending-only sum.
Sort items: CRITICAL_RISK, then WARNING_REORDER, then HEALTHY, then part_id.
Missing central row counts as physical 0 and in_transit 0.
pending_surge_requests = kiosk_requests with status pending AND is_surge true.
in_transit_sku_count = parts whose central in_transit_qty > 0.

After seed.restore with no filters, summary MUST be critical 3, warning 4, healthy 3, pending_surge 11, in_transit 3. BP-004 item: central_physical 40, pending_requests 25, effective_inventory 15, safety_stock 36, reorder_point 110, health_ratio 0.136, days_of_cover 4.2857, reorder_overdue true, status CRITICAL_RISK, suggested_reorder_qty 126.

2. inventory.transact mutation. Args: part_id, from_location_id, to_location_id, tx_type ("arrival"|"transfer"|"repair_consumed"|"kiosk_to_kiosk"), qty (positive int), staff_id, notes (string).
ONE mutation inserts one inventory_transactions row AND updates inventory.physical_qty. Do not change in_transit_qty here.
- arrival: add qty to to_location physical. Do not touch from_location if it is SUPPLIER (no inventory row).
- transfer: subtract qty from from_location and add qty to to_location. Reject if source physical < qty.
- repair_consumed: subtract qty from from_location only. to_location REPAIRED_BIKE has no inventory row. Reject if source physical < qty. This is how a kiosk 核銷 reduces THAT kiosk, not the central warehouse.
- kiosk_to_kiosk: subtract source kiosk, add destination kiosk. Reject if source physical < qty.
Create a missing destination inventory row when the destination is a real location (not SUPPLIER or REPAIRED_BIKE). tx_id must be unique. created_at Date.now(). Return the tx_id.

3. inventory.kioskStock query. No args. Every inventory row whose location type is repair_kiosk. Fields: location_id, location_name, district, part_id, part_name, physical_qty. Include all 11 seed rows. Do not include WH-CENTRAL.

4. requests.create mutation. Args: kiosk_id, part_id, requested_qty, kiosk_daily_avg.
Read central WH-CENTRAL physical for that part. is_surge from the engine (strict >). Insert status pending, approved_qty 0, store is_surge. Do not ship stock. request_id like REQ- plus timestamp. Return { request_id, is_surge }.

5. dispatch.surgeAlerts query. No args. Pending requests with is_surge true.
For each: request_id, kiosk_id, kiosk_name, part_id, part_name, requested_qty, kiosk_daily_avg, central_physical, active_requesting_kiosks (N = count of ALL kiosk_requests rows for that part_id), safety_stock, surge_reasons (string array from the engine), recommendations: { fair_share_floor, suggested_first_qty, unfulfilled_gap, transfer_label } where transfer_label is null when gap is 0.
Also kiosk_stocks for that part: { location_id, name, physical_qty } for repair kiosks only.
Also transfer_suggestion: null or { from_kiosk_id, to_kiosk_id, qty } from suggestKioskTransfer using those kiosk stocks and the gap. Do not invent a source when the function returns null.
REQ-20261202-005 after seed: suggested_first_qty 2, unfulfilled_gap 13, transfer from KIOSK-YL05 to KIOSK-ST01 qty 6, reasons include the two SPEC strings.

6. dispatch.approve mutation. Args: request_id, approved_qty, inter_kiosk_transfer optional or null: { from_kiosk_id, to_kiosk_id, qty }.
ONE mutation. Request must be pending. Set status to "approved" and approved_qty to the argument. Do NOT change WH-CENTRAL physical_qty or in_transit_qty.
If inter_kiosk_transfer is present and qty > 0: in the SAME mutation, subtract that qty from the source kiosk inventory, add it to the destination kiosk (insert the row if needed), and insert tx_type kiosk_to_kiosk for the request's part_id. staff_id 張調度員. Reject if source physical < qty. If inter_kiosk_transfer is omitted or null, do not move kiosk stock.

Then run, from the workspace, without leaving a watcher:
1. npx convex dev --once --typecheck disable
2. npx convex run seed:restore
3. npx convex run inventory:radar
Confirm summary 3/4/3/11/3 and BP-004 numbers above.
4. npx convex run dispatch:approve '{"request_id":"REQ-20261202-005","approved_qty":2}'
5. npx convex run inventory:radar
Confirm BP-004 central_physical is still 40 and pending_surge_requests is 10.
6. npx convex run inventory:transact '{"part_id":"BP-004","from_location_id":"KIOSK-ST01","to_location_id":"REPAIRED_BIKE","tx_type":"repair_consumed","qty":1,"staff_id":"李師傅","notes":"驗證"}'
7. npx convex run inventory:kioskStock
Confirm KIOSK-ST01 BP-004 physical_qty is 6, and a fresh radar still shows central BP-004 physical 40.
8. npx convex run seed:restore
Leave the deployment on the clean seed. Do not leave convex dev running.

If a number mismatches, fix your three files. Do not change the engine or the seed.

Final response: the unfiltered summary, BP-004 central after approve, Sha Tin BP-004 after the consume check, and confirmation that seed:restore was run again at the end. Quote any error.

## 助手 · 2026-12-15 10:42 HKT

I'll implement the three Convex modules myself, starting with the short Convex guide, SPEC section 4, and the scope notes so the queries and mutations match the engine boundary.

## 助手 · 2026-12-15 10:48 HKT

The engine stays the source of the math. I'll map snake_case database fields at the boundary and add the three Convex modules.

## 助手 · 2026-12-15 10:49 HKT

Unfiltered radar matches the seed: 3 critical, 4 warning, 3 healthy, 11 surge requests, 3 in transit. I'll check the Sha Tin surge alert, then run the approve and consume steps.

## 助手 · 2026-12-15 10:50 HKT

Unfiltered radar summary is critical 3, warning 4, healthy 3, pending surge 11, in transit 3. Seed BP-004 is central physical 40, pending requests 25, effective inventory 15, safety stock 36, reorder point 110, health ratio 0.136, days of cover 4.2857, reorder overdue, status CRITICAL_RISK, suggested reorder 126.

After approving `REQ-20261202-005` for 2, BP-004 central physical is still 40 and pending surge requests are 10.

After the Sha Tin repair consume of 1, `KIOSK-ST01` BP-004 physical quantity is 6 and a fresh radar still shows central BP-004 physical 40.

`seed:restore` was run again at the end. The deployment is back on the clean seed. No error.
