# Dispatcher approvals kiosk UI

- 類型：子代理
- 開始：2026-12-15 10:42 HKT
- 最後更新：2026-12-15 11:18 HKT
- 模型：grok-4.7
- 分支：`main`
- 訊息：6（用戶 1，助手 5）
- 原對話：[Dispatcher approvals kiosk UI](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/thread:delegated-task:command%3Amcp%3Ae53aae44-29c8-4e14-9b72-12d91689e338%3Adelegate-task%3A5310217c-cb16-4d08-8eda-7a8909526b64)
- 所屬對話：[LocoBike 備件追蹤系統實作](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/b28a4aee-6acb-46e0-909d-ebcd37555717)

下面只收用戶同助手寫出嚟嘅對話，按時間排列。工具呼叫同內部活動冇收錄。

## 用戶 · 2026-12-15 10:42 HKT

Act as the implementation sub-agent for this task.

You are the T6 child. Do the work yourself. Do not start subagents. Do not commit. Do not add npm packages. Do not edit convex/**, src/**, package.json, or these T7 directories: app/products/**, app/purchase/**, app/reports/**, app/warehouse/**.

You MAY edit: app/layout.tsx, app/globals.css, app/page.tsx, app/ConvexClientProvider.tsx, app/approvals/**, app/kiosk/**, and new shared files under app/components/**. Pages are only /, /approvals, /kiosk. Do not create app/api.

Workspace: /home/cychan/projects/cychan18/loco-vibeathons-261215

Traditional Chinese UI. Time zone Asia/Hong_Kong. No login. Dispatcher display name 張調度員. Kiosk page is fixed to 沙田站 KIOSK-ST01, staff 李師傅.

Read these drafts and mirror their layout with Tailwind (no new packages). Port needed colors into app/globals.css with Tailwind v4 @theme so utilities work. You may link Noto Sans TC from fonts.googleapis.com in the layout. Do not copy the drafts' dummy-only buttons; wire real data.
- docs/designs/dispatcher-dashboard.html and docs/designs/README.md section 1
- docs/designs/approvals.html and README section 2
- docs/designs/kiosk-mobile.html and README section 7

Stitch screens may still be generating. Use the HTML drafts. Do not wait.

Data is Convex. Client components use useQuery / useMutation from "convex/react" and api from "@/convex/_generated/api". Another agent is adding the functions at the same time. Call these exact references even if TypeScript has not regenerated yet:
- useQuery(api.inventory.radar, {}) → { timestamp, summary, items }
  summary: critical_count, warning_count, healthy_count, pending_surge_requests, in_transit_sku_count
  item: part_id, name, category, lead_time_days, daily_demand, central_physical, in_transit_qty, pending_requests, effective_inventory, safety_stock, reorder_point, target_max_stock, health_ratio, days_of_cover, reorder_overdue, status (CRITICAL_RISK | WARNING_REORDER | HEALTHY), suggested_reorder_qty
  Items arrive sorted critical first.
- useQuery(api.dispatch.surgeAlerts, {}) → array of {
  request_id, kiosk_id, kiosk_name, part_id, part_name, requested_qty, kiosk_daily_avg, central_physical, active_requesting_kiosks, safety_stock, surge_reasons: string[],
  recommendations: { fair_share_floor, suggested_first_qty, unfulfilled_gap, transfer_label: string | null },
  kiosk_stocks: { location_id, name, physical_qty }[],
  transfer_suggestion: null | { from_kiosk_id, to_kiosk_id, qty }
}
- useQuery(api.inventory.kioskStock, {}) → { location_id, location_name, district, part_id, part_name, physical_qty }[]
- useMutation(api.dispatch.approve) args { request_id, approved_qty, inter_kiosk_transfer: null | { from_kiosk_id, to_kiosk_id, qty } }
- useMutation(api.inventory.transact) args { part_id, from_location_id, to_location_id, tx_type, qty, staff_id, notes }
- useMutation(api.requests.create) args { kiosk_id, part_id, requested_qty, kiosk_daily_avg }

If codegen has not caught up, still write those calls. Do not run `npx convex dev` (the other agent owns the push). Do not add `as any` on the whole api module.

Global nav in the layout, seven links: 調度 /, 批核 /approvals, 商品 /products, 採購 /purchase, 採購報表 /reports/purchases, 站點庫存 /warehouse, 站點登記 /kiosk. Show 張調度員 on the desktop header.

Page / only:
- Three KPI cards: 缺貨高危 = critical_count (seed 3), 待審突發 = pending_surge_requests (seed 11) with a link 打開批核 to /approvals, 在途品項 = in_transit_sku_count (seed 3) with a link 打開採購 to /purchase.
- Also show 摘要 緊急 / 警戒 / 正常 from the three counts.
- Full-width radar. Client filters: 全部, 僅看特殊訂購件 (category special_order), 僅看高危/需補貨 (status CRITICAL_RISK or WARNING_REORDER).
- Columns: 零件, 實體現存 central_physical, 站點總請求 pending_requests, 實質可用 effective_inventory, 安全存量 safety_stock, 再訂購點 reorder_point, 健康度 health_ratio with a bar (width min(100, health_ratio*100)%). Status labels: 緊急 / 警戒 / 正常. Critical rows visually on top and tinted red.
- If status is not HEALTHY, show 開採購單 linking to /purchase?part=PART_ID. Do not put the approval queue or the purchase table on this page.

Page /approvals:
- List every pending surge alert (seed 11). Make REQ-20261202-005 obvious: 沙田站 Kiosk #01, BP-004 智能車鎖總成, requested 15, suggested first 2, gap 13.
- Show surge_reasons and 申請量 vs 站點日均.
- Number input 批准數量. Button 採納建議 sets that input to suggested_first_qty and does not submit.
- Button 批准 calls dispatch.approve with that approved_qty. Central stock is not reduced by this call; do not also call transact for the approval.
- Show 待補發，可登記站點互調 only when unfulfilled_gap > 0 (or transfer_label is set).
- Show that part's kiosk_stocks (沙田站 7 is the requesting station, 元朗站 6 is the suggested source for this request).
- Button 採用建議調度 ONLY fills 來源站, 目的站, 數量 from transfer_suggestion. It must not call the mutation.
- The same 批准 button submits the filled transfer only if the user has filled qty > 0. Pass inter_kiosk_transfer then; otherwise null.
- Empty state while the query is loading. Show mutation errors in Chinese.

Page /kiosk, mobile width, three steps:
1. Pick a part. List parts from radar items. On the right, Sha Tin on-hand from kioskStock where location_id is KIOSK-ST01 (missing means 0). Seed highlights: BP-004 7, BP-001 21, BP-002 28, BP-007 4.
2. Pick an action: 維修核銷, 到貨點收, 申請補貨.
3. Enter a positive qty and submit.
- 維修核銷: inventory.transact repair_consumed, from KIOSK-ST01 to REPAIRED_BIKE, staff_id 李師傅. This decreases Sha Tin stock only.
- 到貨點收: inventory.transact transfer, from WH-CENTRAL to KIOSK-ST01, staff 李師傅.
- 申請補貨: requests.create kiosk_id KIOSK-ST01, kiosk_daily_avg = that part's daily_demand from the radar item (network daily demand, not a typed value).
- Under the button, the hint: 沙田站實倉 7 件。維修核銷減本站；到貨點收由中央倉調入。 Use the live Sha Tin qty for the selected part when one is selected; the README sentence for BP-004 may show 7 before a selection.

Do not implement purchase orders, product editing, or the report. Links to those routes are enough.

Do not click through approve or 核銷 against the shared deployment. The rehearsal agent will run those mutations. Building the controls is enough.

Final response: files changed, and how each of the three pages calls Convex.

## 助手 · 2026-12-15 10:42 HKT

I'll implement the dispatcher, approvals, and kiosk pages from the HTML drafts and wire them to the Convex queries. First I'm reading the drafts and the current app shell.

## 助手 · 2026-12-15 10:54 HKT

The drafts share one nav and three data screens. I’ll port those colors into the Tailwind theme and wire each page to the Convex functions from the brief.

## 助手 · 2026-12-15 10:57 HKT

The Convex functions are in the repo now. I’ll check their arguments and return values against the page calls.

## 助手 · 2026-12-15 10:58 HKT

The surge query returns `{ alerts }`, not a bare array. I’ll point the approvals page at that list and use the generated API types directly.

## 助手 · 2026-12-15 11:00 HKT

The dispatcher, approvals, and kiosk screens are wired to the live Convex data. A read-only check matches the seed: 3 critical, 4 warning, 3 healthy, 11 pending surges, 3 in transit. `REQ-20261202-005` is 沙田站, `BP-004`, requested 15, suggested first 2, gap 13, with a transfer of 6 from 元朗站. Sha Tin on-hand is `BP-004` 7, `BP-001` 21, `BP-002` 28, `BP-007` 4. I did not submit 批准 or 核銷.

## Files

- [app/layout.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/layout.tsx) — seven-link nav, Noto Sans TC, desktop header shows 張調度員 and the Hong Kong date
- [app/globals.css](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/globals.css) — draft colors and type scale in Tailwind v4 `@theme`
- [app/page.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/page.tsx) — central-warehouse dashboard
- [app/approvals/page.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/approvals/page.tsx) — surge approvals
- [app/kiosk/page.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/kiosk/page.tsx) — Sha Tin three-step register
- [app/components/SiteHeader.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/components/SiteHeader.tsx), [SiteFooter.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/components/SiteFooter.tsx), [Icon.tsx](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/components/Icon.tsx), [format.ts](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/components/format.ts), [types.ts](/home/cychan/projects/cychan18/loco-vibeathons-261215/app/components/types.ts)

## How each page calls Convex

**`/`** calls `useQuery(api.inventory.radar, {})`. The three KPI cards and the 緊急 / 警戒 / 正常 line use `summary`. The radar table uses `items`, with client filters for 全部, `special_order`, and `CRITICAL_RISK` or `WARNING_REORDER`. Critical rows stay first and are tinted red. Any status other than `HEALTHY` links 開採購單 to `/purchase?part=PART_ID`.

**`/approvals`** calls `useQuery(api.dispatch.surgeAlerts, {})` and reads `alerts` (the function returns `{ alerts }`). `REQ-20261202-005` is pinned to the top. 採納建議 only fills 批准數量. 採用建議調度 only fills 來源站, 目的站, and 數量 from `transfer_suggestion`. 批准 calls `useMutation(api.dispatch.approve)` with that `approved_qty`, and passes `inter_kiosk_transfer` only when the transfer quantity is greater than 0; otherwise it passes `null`. Districts come from `useQuery(api.inventory.kioskStock, {})`. The list is empty while the query is loading, and mutation errors show in Chinese.

**`/kiosk`** is fixed to `KIOSK-ST01` and 李師傅. It calls `useQuery(api.inventory.radar, {})` for the part list and `useQuery(api.inventory.kioskStock, {})` for Sha Tin on-hand (missing stock shows 0). Before a part is selected, the hint is the `BP-004` line with 7. After a selection it uses that part’s live Sha Tin quantity.

- 維修核銷 calls `useMutation(api.inventory.transact)` with `repair_consumed`, from `KIOSK-ST01` to `REPAIRED_BIKE`, `staff_id` 李師傅.
- 到貨點收 calls the same mutation with `transfer`, from `WH-CENTRAL` to `KIOSK-ST01`.
- 申請補貨 calls `useMutation(api.requests.create)` with `kiosk_id` `KIOSK-ST01` and `kiosk_daily_avg` set to that part’s `daily_demand`.
