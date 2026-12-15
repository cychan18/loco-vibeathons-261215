# 系統範圍

公式、種子數字、健康狀態跟 [SPEC.md](../SPEC.md) 第 2 節同第 6 節。試算表沒有的鄰站自動互調、最低訂購量、預留庫存，保持在計算之外。

本檔係七個畫面、供應商報價、採購單同站點實倉。SPEC 第 4 至 5 節的五個端點同調度計算一併實作。

介面繁體中文。時區 `Asia/Hong_Kong`。無登入。站點登記頁固定沙田站 `KIOSK-ST01`，員工 `李師傅`。調度員顯示名 `張調度員`。

## 路由

全域導覽七個：`調度`（`/`）、`批核`（`/approvals`）、`商品`（`/products`）、`採購`（`/purchase`）、`採購報表`（`/reports/purchases`）、`站點庫存`（`/warehouse`）、`站點登記`（`/kiosk`）。

`/` 只放三張 KPI 同庫存雷達。待審突發去 `/approvals`，在途品項去 `/purchase`。雷達裡需要補貨的列有「開採購單」，帶到 `/purchase`。突發審批、採購隊列、商品、報表、站點實倉都係獨立頁。

## 資料

資料放 Convex。下面每張表係一張 Convex table，業務編號（`part_id`、`request_id`、`po_id`）照 SPEC 用字串。港幣單價係整數。日需求係數字，例如 `3.5`、`0.8`。

SPEC 五張表之外再加三張：

- `suppliers`：`supplier_id`、`name`、`category`（`standard` 或 `special_order`）
- `part_suppliers`：零件同供應商的報價。`lead_time_days`、`moq`、`unit_price_hkd`、`is_preferred`。同一 `(part_id, supplier_id)` 只得一列。每款零件最多一個 `is_preferred = 1`，由寫入的 mutation 保證
- `purchase_orders`：`po_id`、`supplier_id`、`part_id`、`ordered_qty`、`unit_price_hkd`、`received_qty`、`status`（`draft`、`sent`、`partial`、`received`、`cancelled`）、`expected_on`、`created_at`、`sent_at`、`staff_id`

`part_suppliers.lead_time_days` 係供應商發貨天數。規劃交期仍係 `parts.lead_time_days`。改報價、刪報價、改零件主檔，兩邊都不會互相覆蓋。

種子在 SPEC 第 6 節之上再寫：

- 四間供應商：`SUP-A` 供應商 A（standard）、`SUP-B` 本地急件倉（standard）、`SUP-OS` 海外特約廠（special_order）、`SUP-EU` 歐洲零件廠（special_order）

十二列報價。`BP-001` 同 `BP-004` 各有第二間供應商。

| 零件 | 供應商 | 發貨天數 | MOQ | 單價 | 首選 |
| --- | --- | ---: | ---: | ---: | --- |
| `BP-001` | `SUP-A` | 5 | 20 | 48 | 是 |
| `BP-001` | `SUP-B` | 2 | 5 | 62 | |
| `BP-002` | `SUP-A` | 3 | 24 | 18 | 是 |
| `BP-003` | `SUP-A` | 7 | 8 | 120 | 是 |
| `BP-004` | `SUP-OS` | 21 | 4 | 980 | 是 |
| `BP-004` | `SUP-EU` | 35 | 2 | 1120 | |
| `BP-005` | `SUP-OS` | 14 | 6 | 260 | 是 |
| `BP-006` | `SUP-A` | 4 | 12 | 55 | 是 |
| `BP-007` | `SUP-OS` | 18 | 2 | 540 | 是 |
| `BP-008` | `SUP-A` | 5 | 10 | 32 | 是 |
| `BP-009` | `SUP-OS` | 25 | 1 | 1680 | 是 |
| `BP-010` | `SUP-OS` | 15 | 3 | 210 | 是 |
- 四張歷史採購單，開單日都早於 `2026-12-02`。已收齊的單 `received_qty = ordered_qty`。這四張只供金額報表，不改庫存、不加在途
- 站點實倉：每筆待處理申請一列，數量 `ceil(該列站點日均 × 7)`。共 11 列。沙田站 `BP-004` 係 7、`BP-001` 係 21、`BP-002` 係 28、`BP-007` 係 4；元朗站 `BP-004` 係 6。呢批數字不入中央倉雷達

歷史單金額（港幣元）。單價係開單快照，同報價主檔分開。經手人都係 `張調度員`。

| 單號 | 狀態 | 開單 | 發出 | 預計到貨 | 計入 |
| --- | --- | --- | --- | --- | --- |
| `PO-20261118-01` | received，`SUP-A` / `BP-001` 40×25，已收 40 | `2026-11-18 10:00:00` | `2026-11-18 10:05:00` | `2026-11-23` | 1,000 |
| `PO-20261120-01` | cancelled，`SUP-OS` / `BP-005` 6×210，已收 0 | `2026-11-20 16:00:00` | | `2026-11-30` | 留在明細，標「不計入合計」 |
| `PO-20261125-01` | received，`SUP-A` / `BP-002` 80×12，已收 80 | `2026-11-25 14:30:00` | `2026-11-25 14:35:00` | `2026-11-28` | 960 |
| `PO-20261128-01` | received，`SUP-OS` / `BP-004` 10×480，已收 10 | `2026-11-28 09:15:00` | `2026-11-28 09:20:00` | `2026-12-01` | 4,800 |

未篩選合計：訂購 6,760、已收 6,760、未收 0。供應商 A 1,960，海外特約廠 4,800。

第 6.4 節流水只插入日誌。中央倉快照維持 SPEC 的現存量同在途量。`BP-004` 中央倉係 40。

## 計算

SPEC 第 2 節的 `EI`、`SS`、`ROP`、`M`、`ROQ`、健康狀態、覆蓋天數、逾期、突發、`J`、建議首批、差額，放 `src/engine`。Vitest 對第 6.1 同第 6.3 節。

差額大於 0 時，另計一個站點互調建議，純函數，不寫入資料庫：

- 來源係這款零件現貨最多、而且不是申請站的站
- 現貨相同就取 `location_id` 較小的
- 件數係差額與來源現貨的較小值
- 差額不大於 0，或其他站沒有現貨，就沒有建議

`REQ-20261202-005` 的建議係元朗站 6 件到沙田站。畫面上「採用建議調度」先填表，調度員仍要自己送出。

## Convex 函數

SPEC 第 4 節的輸入同結果照該節。畫面用 `useQuery` / `useMutation` 呼叫下面的函數。一次改到庫存的操作放在同一個 mutation。批准改狀態為 `approved`，中央倉現存量不變，批准數量必須是 1 至申請量的整數，並寫一筆批核紀錄。拒絕只限待審，不改庫存，同樣寫紀錄。出貨先扣中央倉現貨，狀態改 `shipped`。途中不改庫存，狀態改 `in_transit`。站點收貨先入站點實倉並寫 `transfer`，狀態改 `received`。出貨、途中、站點收貨都寫批核紀錄。有傳 `inter_kiosk_transfer` 先扣來源站、加目的站，並寫 `kiosk_to_kiosk`。

| 函數 | 做完先算過 |
| --- | --- |
| `inventory.radar` | 未篩選摘要係緊急 3、警戒 4、正常 3、突發 11、在途 3 |
| `inventory.transact` | 出入庫。維修核銷減來源地的實倉。不再接受由中央倉自由調入站點 |
| `inventory.kioskStock` | 五個維修站的實倉列，含站名、區域、零件、現貨 |
| `requests.create` | 站點申請。突發判斷跟 SPEC |
| `dispatch.surgeAlerts` | 待審突發、建議首批、差額 |
| `dispatch.routineAlerts` | 待審而非突發的申請。建議數量等於申請量 |
| `dispatch.approve` | 批准。數量是 1 至申請量的整數。中央倉現存量不變。寫批核紀錄 |
| `dispatch.reject` | 只拒絕待審。不改庫存，不填原因。寫批核紀錄 |
| `dispatch.outbound` | 已批核、尚未出貨的申請 |
| `dispatch.ship` | 目的站仍然啟用，而且中央倉現貨足夠，才一次過出貨全部批准量。中央倉現貨減少，狀態改 `shipped`，記下出貨時間，寫批核紀錄。不加站點實倉，不加採購在途，不寫庫存流水。實質可用存量不變 |
| `dispatch.markInTransit` | 只有 `shipped` 可以改 `in_transit`。不改庫存。寫批核紀錄 |
| `dispatch.inbound` | 所選站狀態為 `in_transit`、尚未收貨的紀錄 |
| `dispatch.receive` | 登入者為所選啟用站收一筆途中貨。站點實倉增加，寫一筆 `transfer`，狀態改 `received`，記下收到時間，寫批核紀錄。不再扣中央倉 |
| `dispatch.requestBoard` | 全部申請同而家狀態 |
| `dispatch.approvalLog` | 批核紀錄，新的在前 |
| `purchaseOrders.list` / `purchaseOrders.create` | 列表；開草稿。同一零件已有 `draft`、`sent`、`partial` 就拒絕。供應商取該分類 `supplier_id` 字母序第一個（standard → `SUP-A`，special_order → `SUP-EU`）。單價取首選報價，沒有首選就 0。數量可傳 `ordered_qty`，省略就用 `ROQ` |
| `purchaseOrders.updateQty` | 只有草稿可以改 `ordered_qty` |
| `purchaseOrders.send` | 草稿改 `sent`，中央倉在途加上訂購量 |
| `purchaseOrders.receive` | `sent` 或 `partial` 才收。數量不超過未收。在途減少、中央倉現貨增加，並寫 `arrival`，來源係該單的 `supplier_id` |
| `products.list` | 零件同報價、供應商清單 |
| `products.createSupplier` | 新增供應商 |
| `products.updatePart` | 改名稱、分類、規劃交期、日需求。報價列保持原樣 |
| `products.upsertQuote` / `products.deleteQuote` | 新增或更新報價；刪除一列。設首選時先清掉該零件其他首選。規劃交期保持原樣 |
| `reports.purchaseAmounts` | `from`、`to` 係香港日期 `YYYY-MM-DD`，對開單日。已取消留在 `lines` 並標排除，不計入合計、供應商小計、零件小計 |
| `seed.restore` | 清走再寫入第 6 節同本檔的種子。可重跑 |

站點三步打去：

- 維修核銷：`inventory.transact`，`repair_consumed`，由 `KIOSK-ST01` 到 `REPAIRED_BIKE`，減本站實倉
- 到貨點收：`dispatch.receive`，只確認該站途中、尚未入帳的申請。站點可以停用；重新啟用後，途中未收的紀錄會再出現
- 申請補貨：`requests.create`，`kiosk_daily_avg` 用該零件的全網日需求

## 驗收

跑完 `seed.restore` 之後：

- 雷達摘要係緊急 3、警戒 4、正常 3、突發 11、在途 3
- 中央倉 `BP-004` 係 40
- 批准 `REQ-20261202-005` 兩件之後，中央倉 `BP-004` 仍係 40，待審突發變 10
- 沙田站核銷 `BP-004` 1 件，沙田站實倉由 7 變 6，中央倉仍係 40
- 採購金額未篩選係 6,760 / 6,760 / 0，取消單 `PO-20261120-01` 留在明細

上面這組數字是 `seed.restore` 之後、尚未拒絕、發出或點收之前的基準。發出會減少中央倉現貨，但實質可用存量不變。
