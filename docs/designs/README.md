# 畫面稿

Stitch 專案：[Loco Vibeathons 20261215](https://stitch.withgoogle.com/projects/8473844321723332813)

專案 id：`8473844321723332813`。七個畫面已在這個專案生成，開啟連結寫在下面各節。

生成時對住本目錄的 HTML 同 PNG。全域導覽列包含 7 個路由：`調度`（`/`）、`批核`（`/approvals`）、`商品`（`/products`）、`採購`（`/purchase`）、`採購報表`（`/reports/purchases`）、`站點庫存`（`/warehouse`）、`站點登記`（`/kiosk`）。

## 1. 調度員儀表板 — 中央倉（`/`）

桌面作業台。頂部 KPI 三卡為缺貨高危 3、待審突發 11（連結至 `/approvals`「打開批核」）、在途品項 3（連結至 `/purchase`「打開採購」），摘要緊急 3、警戒 4、正常 3。全寬「庫存健康與補貨雷達」以 `BP-004` 智能車鎖總成置頂（實體現存 40、站點總請求 25、實質可用 15、安全存量 36、再訂購點 110、健康度 0.136、緊急），右側動作欄為需補貨零件提供「開採購單」跳轉按鈕。

- 稿：[dispatcher-dashboard.html](dispatcher-dashboard.html)
- 截圖：[dispatcher-dashboard.png](dispatcher-dashboard.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_9136977217877134385

## 2. 突發需求批核（`/approvals`）

獨立審批各筆突發申請（共 11 筆待審）。示範 `REQ-20261202-005`（沙田站 Kiosk #01 申請 `BP-004` 智能車鎖總成 15 件，建議首批 2、差額 13），提供可編輯「批准數量」輸入框、「採納建議」及「批准」按鈕。下方「站點互調登記」列出 `BP-004` 各站現貨（沙田站 7 件為申請站、元朗站 6 件為建議來源），並提供「採用建議調度」按鈕及來源站、目的站、數量三欄表單。

- 稿：[approvals.html](approvals.html)
- 截圖：[approvals.png](approvals.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_4560955627282615427

## 3. 商品清單（`/products`）

零件主檔與多供應商報價管理。包含「新增供應商」表單，以及各零件卡片（示範 `BP-001` 前煞車線與套管及 `BP-004` 智能車鎖總成）：可調整零件名稱、分類、規劃交期（日）與日需求，並維護多間供應商報價（發貨天數、MOQ、港幣單價、是否首選）。

- 稿：[products.html](products.html)
- 截圖：[products.png](products.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_3019522544632137113

## 4. 採購與收貨對單（`/purchase`）

上方「開採購單」表格列出實質可用不大於再訂購點的 7 款零件（`BP-004`、`BP-007`、`BP-010`、`BP-005`、`BP-009` 標示採購逾期，另有 `BP-001`、`BP-002`），每行可自訂訂購數量並開立草稿。下方「採購單與收貨對單」表格支援草稿修改數量與儲存、發出採購單增加在途，以及按未收數量「收貨對單」轉入中央倉現貨。

- 稿：[purchase.html](purchase.html)
- 截圖：[purchase.png](purchase.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_12830670453484749013

## 5. 採購金額報表（`/reports/purchases`）

按香港時間開單日期篩選（由／至）。頂部三張合計卡顯示訂購金額 `HK$6,760`、已收金額 `HK$6,760`、未收金額 `HK$0`，下方依次為「按供應商」彙總（海外特約廠 `HK$4,800`、供應商 A `HK$1,960`）、「按零件」彙總（`BP-004`、`BP-001`、`BP-002`）及採購單「明細」（已取消單 `PO-20261120-01` 標示「不計入合計」）。

- 稿：[purchase-report.html](purchase-report.html)
- 截圖：[purchase-report.png](purchase-report.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_829975670236657531

## 6. 站點實倉庫存（`/warehouse`）

展示各維修站實倉現貨（約 7 日用量，不計入中央倉雷達）。支援按「站點或零件」關鍵字搜尋、按「區域」（全部區域／沙田區／大埔區／元朗區）篩選，以及按站點、區域、零件、實倉排序檢視全部 11 列種子庫存。

- 稿：[warehouse.html](warehouse.html)
- 截圖：[warehouse.png](warehouse.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_13597801118946350203

## 7. 站點維修人員手機登記頁（`/kiosk`）

單頁三步：選零件、選動作（維修核銷、到貨點收、申請補貨）、輸入數量。零件列右側顯示沙田站本站實倉（`BP-004` 實倉 7、`BP-001` 實倉 21、`BP-002` 實倉 28、`BP-007` 實倉 4），送出按鈕下方提示「沙田站實倉 7 件。維修核銷減本站；到貨點收由中央倉調入。」

- 稿：[kiosk-mobile.html](kiosk-mobile.html)
- 截圖：[kiosk-mobile.png](kiosk-mobile.png)
- 開啟：https://stitch.withgoogle.com/projects/8473844321723332813?node-id=node_11978114922592634857
