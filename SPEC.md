# LocoBike 單車備件追蹤與智能補貨預測系統 — 開發規格書 (`SPEC.md`)

> **用途**：本文件為交付予開發團隊／AI 開發助手的完整系統規格書，整合業務需求、數學預測與防抽乾模型、資料庫 Schema、RESTful API 規範、前端儀表板介面邏輯，以及對應 `docs/loco_bike_spare_parts_model.xlsx` 的測試種子資料（Seed Data）。

**數字以試算表為準。** `SS`、`ROP`、`M`、`EI`、健康狀態、`ROQ`、突發預警與建議首批數量，均須與試算表公式的計算結果一致。試算表沒有的欄位（鄰站可調數量、最低訂購量、預留庫存）不納入計算，也不寫入測試基準。

---

## 1. 專案概述與核心目標

### 1.1 業務痛點
LocoBike 目前依賴員工人工觀察並回報零件存量，面臨三大營運問題：
1. **庫存不透明**：零件從倉庫取出時常未記錄，或低庫存回報過遲，難以掌握真實可用數量。
2. **多站點突發需求難以預測**：多個維修站點（Kiosks）同時索取同一款零件，或單一站點突然提出大量需求，會迅速抽乾中央倉庫存。
3. **長交期零件補貨不及時**：部分零件需特別訂購（Specially Ordered），供應商交貨前置時間（Lead Time）較長，人工發現缺貨時往往已來不及補貨。

### 1.2 系統必須回答的三個核心問題
1. **What do we have?（現有庫存為何？）**：讓員工輕鬆登記零件到貨（Arrival）、維修取用（Taken Out）及站點調撥（Transferred）。
2. **What will we need?（未來需要甚麼？）**：用已設定的全網日需求、站點日均與當前申請估算需求，並即時標示缺貨風險。這版的日需求是輸入值，不是從流水即時重算。
3. **When should we reorder?（何時應該補貨？）**：將供應商交貨前置時間（Lead Times）與動態安全緩衝納入計算，在耗盡前自動觸發補貨建議。

---

## 2. 核心數學與防禦補貨模型

### 2.1 全局預設參數（Global Parameters）
系統應將以下參數設為可配置項（Config / Settings Table）：

| 參數代號 | 參數名稱 | 預設值 | 說明 |
| :--- | :--- | :---: | :--- |
| `TARGET_DAYS` | 目標庫存覆蓋天數 | `30` 日 | 用於計算目標最高庫存水平 $M$ |
| `K_NORMAL` | 常規標準件波動系數 ($k_{\text{norm}}$) | `1.0` | 常規件供應穩定，覆蓋約 3～5 天基礎波動 |
| `K_SPECIAL` | 特殊訂購件波動系數 ($k_{\text{spec}}$) | `2.2` | 長交期／特殊訂購件，拉高安全儲備至 14～21 天 |
| `ALPHA_SPIKE` | 突發大單庫存比例閾值 ($\alpha$) | `0.25` (25%) | 單站申請量超過中央現存 25% 時觸發突發預警 |
| `BETA_SPIKE` | 突發大單日均倍數閾值 ($\beta$) | `3.0` 倍 | 單站申請量超過該站歷史日均用量 3 倍時觸發預警 |

### 2.2 庫存與補貨計算公式

對每一款零件 $p$，定義：
* $D$：全網每日平均消耗量（Daily Demand）
* $L$：供應商交貨前置時間（Lead Time in Days）
* $k$：波動系數（常規件取 `1.0`，特殊訂購件取 `2.2`）
* $I_{\text{central}}$：中央倉庫實體現存數量（Physical Stock）
* $I_{\text{in\_transit}}$：已在途採購數量（On Order）
* $\sum R_{\text{pending}}$：狀態為 `pending` 的申請，加總 `requested_qty`。種子資料全部是 `pending`，故與試算表「站點未處理請求」相同。`approved` 改為加總 `approved_qty`（已批准、尚未出貨的中央倉承諾）。`dispatched` 與 `rejected` 不計入，避免同出庫流水重複扣減。

1. **實質可用存量（Effective Inventory, $EI$）**：
   $$EI = I_{\text{central}} + I_{\text{in\_transit}} - \sum R_{\text{pending}}$$

2. **動態安全存量（Dynamic Safety Stock, $SS$）**：
   $$SS = \lceil k \times D \times \sqrt{L} \rceil$$
   *(向上取整至整數 `ROUNDUP`)*

3. **再訂購警戒線（Reorder Point, $ROP$）**：
   $$ROP = \lceil (D \times L) + SS \rceil$$

4. **目標最高庫存（Target Max Stock, $M$）**：
   $$M = \lceil (D \times \text{TARGET\_DAYS}) + SS \rceil$$

5. **建議補貨量（Reorder Quantity, $ROQ$）**：
   * 當 $EI \le ROP$ 時：
     $$ROQ = \max(0,\; M - EI)$$
   * 當 $EI > ROP$ 時：$ROQ = 0$
   * 試算表沒有最低訂購量。$M$ 與 $EI$ 皆為整數。種子資料的 $L \le 25 < 30$，因此 $EI \le ROP$ 時 $ROQ > 0$。波動系數 $k$ 只按分類讀取全局參數：`standard` 用 `K_NORMAL`，`special_order` 用 `K_SPECIAL`。全網日需求 $D$ 是輸入值，不由第 6.4 節流水反推。

6. **三級健康狀態判定（Health Status）**：
   * 🔴 `CRITICAL_RISK`（緊急缺貨風險）：$EI \le SS$（已動用安全存量，置頂警示並限制大額發貨）
   * 🟡 `WARNING_REORDER`（警戒需補貨）：$SS < EI \le ROP$（已跌破再訂購線，需於前置期內下單）
   * 🟢 `HEALTHY`（存量正常）：$EI > ROP$

7. **覆蓋天數與採購逾期**：
   $$\text{days\_of\_cover} = EI / D$$
   當 $\text{days\_of\_cover} \le L$ 時標記 `reorder_overdue`。比較使用未四捨五入的商。介面可顯示四位小數。種子裡逾期的是 `BP-004`、`BP-005`、`BP-007`、`BP-009`、`BP-010`。

### 2.3 突發需求識別與防抽乾配額機制（Surge & Fair-Share Allocation）

當站點 $i$ 提交零件申請量 $R_i$（該站點此零件的日均用量 $D_i$ 是輸入值，不由流水反推）：

1. **突發大單判定條件（`is_surge = true`）**：
   $$R_i > \alpha \times I_{\text{central}} \quad \text{OR} \quad R_i > \beta \times D_i$$
   比較採嚴格大於，等於閾值不觸發該子句。閾值讀取全局參數 $\alpha$、$\beta$，不寫死在程式裡。
   觸發後不可自動出貨，必須進入調度員審批隊列。建議首批數量仍可等於 $R_i$（中央倉餘額足以支應時）。

2. **建議首批數量（對應試算表「防抽乾撥發上限」$J$ 與「建議首批調撥量」）**：
   $N$ 是該零件現有申請列數（試算表 `COUNTIF`），不是全網站點總數。
   $$J = \max\left(0,\; \mathrm{ROUNDDOWN}\left(\frac{I_{\text{central}} - SS}{N},\; 0\right)\right)$$
   `ROUNDDOWN` 向零取整，與 Excel 相同。此式再與 0 取較大值之後，結果亦等於 $\max(0, \lfloor (I_{\text{central}} - SS) / N \rfloor)$。
   * 若 `is_surge`：建議首批數量 $=\min(R_i,\; \max(1,\; J))$
   * 若未觸發：建議首批數量 $= R_i$
   * 差額 $\Delta_i = R_i -$ 建議首批數量
   * $J = 0$ 時，每張突發申請仍建議先發 1 件。各列建議量加總可以大於 $\max(0,\; I_{\text{central}} - SS)$。

3. **差額與站點橫向互調**：
   $\Delta_i > 0$ 時，介面標示「待補發，可登記站點互調」。試算表只有這句標籤，沒有捐出站、閒置量或建議調撥件數。調度員自行填寫來源站、目的站與數量，寫入 `tx_type = kiosk_to_kiosk`。第 6.4 節 `TRX-20261202-03` 是已發生的流水，不是計算結果。

---

## 3. 資料庫架構設計（Database Schema）

### 3.1 `parts`（零件基本資料表）
| 欄位名稱 | 類型 | 約束 / 說明 |
| :--- | :--- | :--- |
| `part_id` | `VARCHAR(32)` | `PRIMARY KEY`，如 `BP-001` |
| `name` | `VARCHAR(120)` | 零件名稱 |
| `category` | `ENUM('standard', 'special_order')` | `standard`（常規標準件）或 `special_order`（特殊訂購件） |
| `lead_time_days` | `INT` | 供應商前置時間 $L$（天） |
| `daily_demand` | `DECIMAL(8,2)` | 全網日均消耗量 $D$（輸入值，不由流水反推） |

### 3.2 `locations`（地點與站點表）
| 欄位名稱 | 類型 | 約束 / 說明 |
| :--- | :--- | :--- |
| `location_id` | `VARCHAR(32)` | `PRIMARY KEY`，如 `WH-CENTRAL`, `KIOSK-ST01` |
| `name` | `VARCHAR(100)` | 地點名稱，如 `中央總倉`, `沙田站 Kiosk #01` |
| `type` | `ENUM('central_warehouse', 'repair_kiosk')` | 區分中央倉與維修站點 |
| `district` | `VARCHAR(50)` | 所屬區域（如 `沙田區`, `大埔區`, `元朗區`）。`KIOSK-TW02` 是大圍站，屬於沙田區 |

### 3.3 `inventory`（即時庫存結存表）
| 欄位名稱 | 類型 | 約束 / 說明 |
| :--- | :--- | :--- |
| `id` | `BIGINT` | `PRIMARY KEY AUTO_INCREMENT` |
| `location_id` | `VARCHAR(32)` | `FOREIGN KEY -> locations.location_id` |
| `part_id` | `VARCHAR(32)` | `FOREIGN KEY -> parts.part_id` |
| `physical_qty` | `INT` | 實體現存數量 |
| `in_transit_qty` | `INT` | 在途採購數量（僅中央倉適用，預設 `0`） |
| `updated_at` | `TIMESTAMP` | 最後更新時間 |

*(唯一索引：`UNIQUE(location_id, part_id)`)*

### 3.4 `inventory_transactions`（出入庫與調撥流水日誌表）
| 欄位名稱 | 類型 | 約束 / 說明 |
| :--- | :--- | :--- |
| `tx_id` | `VARCHAR(64)` | `PRIMARY KEY`，如 `TRX-20261201-01` |
| `part_id` | `VARCHAR(32)` | `FOREIGN KEY -> parts.part_id` |
| `from_location_id` | `VARCHAR(32)` | 來源地點（採購入庫可填 `SUPPLIER`） |
| `to_location_id` | `VARCHAR(32)` | 目標地點（維修核銷可填 `REPAIRED_BIKE`） |
| `tx_type` | `ENUM('arrival', 'transfer', 'repair_consumed', 'kiosk_to_kiosk')` | 異動類型 |
| `qty` | `INT` | 異動數量（正整數；帳面加減依 `tx_type` 與方向決定） |
| `staff_id` | `VARCHAR(32)` | 經手員工代號／姓名 |
| `notes` | `TEXT` | 備註說明 |
| `created_at` | `TIMESTAMP` | 建立時間 |

### 3.5 `kiosk_requests`（站點零件申請表）
| 欄位名稱 | 類型 | 約束 / 說明 |
| :--- | :--- | :--- |
| `request_id` | `VARCHAR(64)` | `PRIMARY KEY`，如 `REQ-20261202-001` |
| `kiosk_id` | `VARCHAR(32)` | `FOREIGN KEY -> locations.location_id` |
| `part_id` | `VARCHAR(32)` | `FOREIGN KEY -> parts.part_id` |
| `kiosk_daily_avg` | `DECIMAL(8,2)` | 該站點此零件歷史日均用量 $D_i$ |
| `requested_qty` | `INT` | 站點申請數量 $R_i$ |
| `approved_qty` | `INT` | 審批後批准撥發數量 |
| `is_surge` | `BOOLEAN` | 是否觸發突發大單預警 |
| `status` | `ENUM('pending', 'approved', 'dispatched', 'rejected')` | 申請狀態 |
| `created_at` | `TIMESTAMP` | 申請時間 |

---

## 4. RESTful API 介面規範

### 4.1 記錄零件異動（入庫 / 出庫 / 維修核銷 / 互調）
* **Endpoint**: `POST /api/v1/inventory/transactions`
* **功能**：原子化寫入 `inventory_transactions` 並同步加減 `inventory.physical_qty`。
* **Request Body**:
```json
{
  "part_id": "BP-004",
  "from_location_id": "WH-CENTRAL",
  "to_location_id": "REPAIRED_BIKE",
  "tx_type": "repair_consumed",
  "qty": 2,
  "staff_id": "李師傅",
  "notes": "單車編號 LB-8821 車鎖進水故障更換"
}
```

### 4.2 取得庫存健康與補貨雷達清單
* **Endpoint**: `GET /api/v1/inventory/radar`
* **Query Params**: `?category=special_order&status=CRITICAL_RISK`（可選篩選）
* **Response Body**:
```json
{
  "timestamp": "2026-12-02T08:19:20Z",
  "summary": {
    "critical_count": 3,
    "warning_count": 4,
    "healthy_count": 3,
    "pending_surge_requests": 11,
    "in_transit_sku_count": 3
  },
  "items": [
    {
      "part_id": "BP-004",
      "name": "智能車鎖總成 (Smart Lock Assembly)",
      "category": "special_order",
      "lead_time_days": 21,
      "daily_demand": 3.5,
      "central_physical": 40,
      "in_transit_qty": 0,
      "pending_requests": 25,
      "effective_inventory": 15,
      "safety_stock": 36,
      "reorder_point": 110,
      "target_max_stock": 141,
      "health_ratio": 0.136,
      "days_of_cover": 4.2857,
      "reorder_overdue": true,
      "status": "CRITICAL_RISK",
      "suggested_reorder_qty": 126
    }
  ]
}
```
未加篩選、且載入第 6 節全部種子時，摘要必須是上面這組數字：緊急 3（`BP-004`、`BP-007`、`BP-010`）、警戒 4（`BP-001`、`BP-002`、`BP-005`、`BP-009`）、正常 3（`BP-003`、`BP-006`、`BP-008`）、突發申請 11 筆、在途品項 3 款（`in_transit_qty > 0`）。`health_ratio` 為 $EI / ROP$，四捨五入至小數三位。`days_of_cover` 顯示四位小數。

### 4.3 站點提交零件申請
* **Endpoint**: `POST /api/v1/kiosks/requests`
* **業務邏輯**：
  1. 讀取中央倉 `physical_qty` 與該站點 `kiosk_daily_avg`。
  2. 以全局參數判斷：`requested_qty > central_physical * ALPHA_SPIKE`，或 `requested_qty > kiosk_daily_avg * BETA_SPIKE`。
  3. 若觸發，標記 `is_surge = true`，狀態設為 `pending`，進入調度員審批工作台，不自動出貨。

### 4.4 取得突發警報與智能調撥處方
* **Endpoint**: `GET /api/v1/dispatch/surge-alerts`
* **Response Body**:
```json
{
  "alerts": [
    {
      "request_id": "REQ-20261202-005",
      "kiosk_id": "KIOSK-ST01",
      "kiosk_name": "沙田站 Kiosk #01",
      "part_id": "BP-004",
      "part_name": "智能車鎖總成 (Smart Lock Assembly)",
      "requested_qty": 15,
      "kiosk_daily_avg": 1.0,
      "central_physical": 40,
      "active_requesting_kiosks": 2,
      "safety_stock": 36,
      "surge_reasons": [
        "申請量 15 > 中央現存 40 × 0.25",
        "申請量 15 > 站點日均 1.0 × 3"
      ],
      "recommendations": {
        "fair_share_floor": 2,
        "suggested_first_qty": 2,
        "unfulfilled_gap": 13,
        "transfer_label": "待補發，可登記站點互調"
      }
    }
  ]
}
```

### 4.5 調度員批准配額或執行站點互調
* **Endpoint**: `POST /api/v1/dispatch/approve-allocation`
* **Request Body**:
```json
{
  "request_id": "REQ-20261202-005",
  "approved_qty": 2,
  "inter_kiosk_transfer": null
}
```
`approved_qty` 採用該申請的建議首批數量。`inter_kiosk_transfer` 可省略；若調度員要互調，才另傳 `from_kiosk_id`、`to_kiosk_id`、`qty`。系統不代填捐出站或件數。批准後狀態改為 `approved`，中央倉存貨要等實際出庫交易才減少。

---

## 5. 前端介面與操作流程設計

### 5.1 中央調度員儀表板（Dispatcher Dashboard）
採用**「紅黃綠分級 + 可執行推薦處方」**設計，包含四個核心區塊：
1. **頂部即時狀態 KPI 列**：顯示「🔴 缺貨高危品項數」、「⚠️ 待審突發大額申請數」、「🚚 在途品項數」。在途品項數是 `in_transit_qty > 0` 的零件款數，種子為 3。
2. **模組一：庫存健康與補貨雷達（Risk Radar）**：
   * 列表展示各零件之實體現存、站點總請求、實質可用存量（$EI$）、$SS$、$ROP$ 與健康度進度條（$EI / ROP$）。
   * 支援一鍵篩選：`[全部]`、`[僅看特殊訂購件]`、`[僅看高危/需補貨]`。
   * 🔴 紅色品項置頂顯示。
3. **模組二：突發需求審批與智能配額工作台（Surge & Allocation Desk）**：
   * 以待辦卡片呈現異常大單，清楚列出「申請量 vs. 站點日均」及「若全額發放對中央倉的衝擊」。
   * 提供 `[採納建議首批數量]`。差額大於 0 時顯示「待補發，可登記站點互調」，由調度員自行填寫來源站與數量。
4. **模組三：採購再訂購行動區（Reorder Queue）**：
   * 自動彙整所有 $EI \le ROP$ 的品項與建議採購量（$ROQ$），顯示覆蓋天數 $EI / D$ 與供應商交期 $L$。
   * 若覆蓋天數 $\le L$，標記為 `採購逾期 (Overdue)`。

### 5.2 站點維修人員手機端（Kiosk Staff Mobile View）
* **極簡 3 步登記**：選擇／掃描零件編號 $\rightarrow$ 選擇動作（`維修核銷` / `到貨點收` / `申請補貨`）$\rightarrow$ 輸入數量並送出。
* 確保每次領用與調撥即時寫入 `inventory_transactions`，徹底杜絕人工漏記。

---

## 6. 初始種子資料與單元測試對照（Seed Data & Test Reference）

以下資料對應 `docs/loco_bike_spare_parts_model.xlsx`。中央倉現存量與在途量是**當下快照**。第 6.4 節流水只作紀錄插入，不再拿來加減這份快照，否則 `EI` 會同試算表偏離。站點庫存不在試算表內，種子不為站點填實體數量。

試算表用中文地名與帶正負號的數量。匯入時對照：

| 試算表 | 本規格 |
| :--- | :--- |
| 中央總倉 | `WH-CENTRAL` |
| 沙田站 / 大圍站 / 大埔站 / 馬鞍山 / 元朗站 | 第 6.2 節的 `KIOSK-*`。`KIOSK-TW02` 是大圍，不是荃灣 |
| 供應商 A、海外特約廠 | `SUPPLIER`（哨兵值，不入 `locations`） |
| 單車編號 LB-8821 | `REPAIRED_BIKE`（哨兵值）；車號留在 `notes` |
| 數量欄的正負號 | 本規格 `qty` 取絕對值，方向由 `tx_type` 與來源／目的決定 |

### 6.1 零件主檔與中央倉初始庫存（10 款代表性零件）

| `part_id` | `name` | `category` | $L$ (日) | $D$ (件/日) | $k$ | `central_physical` | `in_transit` | 預期 $SS$ | 預期 $ROP$ | 預期 $M$ |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `BP-001` | 前煞車線與套管 (Brake Cable) | `standard` | 5 | 12.0 | 1.0 | 110 | 0 | **27** | **87** | **387** |
| `BP-002` | 內胎 26吋 (Inner Tube 26") | `standard` | 3 | 20.0 | 1.0 | 80 | 50 | **35** | **95** | **635** |
| `BP-003` | 外胎 防刺加強版 (Tire 26" Anti-Puncture) | `standard` | 7 | 8.0 | 1.0 | 95 | 0 | **22** | **78** | **262** |
| `BP-004` | 智能車鎖總成 (Smart Lock Assembly) | `special_order` | 21 | 3.5 | 2.2 | 40 | 0 | **36** | **110** | **141** |
| `BP-005` | 變速指撥控制器 (Shifter Grip 3-Speed) | `special_order` | 14 | 2.5 | 2.2 | 20 | 30 | **21** | **56** | **96** |
| `BP-006` | 鏈條與防掉鏈套件 (Bike Chain & Guard) | `standard` | 4 | 6.0 | 1.0 | 55 | 0 | **12** | **36** | **192** |
| `BP-007` | 高精密軸承中軸 (Bottom Bracket BB) | `special_order` | 18 | 2.0 | 2.2 | 18 | 0 | **19** | **55** | **79** |
| `BP-008` | 腳踏板 (Pedal Pair - Heavy Duty) | `standard` | 5 | 5.0 | 1.0 | 70 | 0 | **12** | **37** | **162** |
| `BP-009` | 發電機前花轂總成 (Dynamo Hub Wheel) | `special_order` | 25 | 1.5 | 2.2 | 15 | 20 | **17** | **55** | **62** |
| `BP-010` | LED一體化車頭燈 (Integrated Headlight) | `special_order` | 15 | 3.0 | 2.2 | 35 | 0 | **26** | **71** | **116** |

$k$ 由分類對應全局參數，不在零件列上另作覆蓋。載入第 6.3 節全部 `pending` 申請後，雷達應為：

| `part_id` | 未處理請求 | $EI$ | 狀態 | $ROQ$ | 覆蓋天數 | 逾期 |
| :--- | :---: | :---: | :--- | :---: | :---: | :--- |
| `BP-001` | 45 | 65 | `WARNING_REORDER` | 322 | 5.4167 | 否 |
| `BP-002` | 60 | 70 | `WARNING_REORDER` | 565 | 3.5000 | 否 |
| `BP-003` | 0 | 95 | `HEALTHY` | 0 | 11.8750 | 否 |
| `BP-004` | 25 | 15 | `CRITICAL_RISK` | 126 | 4.2857 | 是 |
| `BP-005` | 15 | 35 | `WARNING_REORDER` | 61 | 14.0000 | 是 |
| `BP-006` | 0 | 55 | `HEALTHY` | 0 | 9.1667 | 否 |
| `BP-007` | 12 | 6 | `CRITICAL_RISK` | 73 | 3.0000 | 是 |
| `BP-008` | 0 | 70 | `HEALTHY` | 0 | 14.0000 | 否 |
| `BP-009` | 0 | 35 | `WARNING_REORDER` | 27 | 23.3333 | 是 |
| `BP-010` | 20 | 15 | `CRITICAL_RISK` | 101 | 5.0000 | 是 |

### 6.2 地點與維修站點（Locations）
* `WH-CENTRAL`：中央總倉（`central_warehouse`）
* `KIOSK-ST01`：沙田站 Kiosk #01（`repair_kiosk`，沙田區）
* `KIOSK-TW02`：大圍站 Kiosk #02（`repair_kiosk`，沙田區）
* `KIOSK-TP03`：大埔站 Kiosk #03（`repair_kiosk`，大埔區）
* `KIOSK-MOS04`：馬鞍山 Kiosk #04（`repair_kiosk`，沙田區）
* `KIOSK-YL05`：元朗站 Kiosk #05（`repair_kiosk`，元朗區）

### 6.3 站點待處理請求測試案例（Pending Requests）
| `request_id` | `part_id` | `kiosk_id` | $D_i$ | $R_i$ | 突發 | $N$ | $J$ | 建議首批 | 差額 |
| :--- | :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: |
| `REQ-20261202-001` | `BP-001` | `KIOSK-ST01` | 3.0 | 35 | 是（> 中央 25%，且 > 3 倍） | 2 | 41 | 35 | 0 |
| `REQ-20261202-002` | `BP-001` | `KIOSK-TW02` | 2.5 | 10 | 是（> 3 倍） | 2 | 41 | 10 | 0 |
| `REQ-20261202-003` | `BP-002` | `KIOSK-TP03` | 5.0 | 40 | 是（> 中央 25%，且 > 3 倍） | 2 | 22 | 22 | 18 |
| `REQ-20261202-004` | `BP-002` | `KIOSK-ST01` | 4.0 | 20 | 是（> 3 倍；20 不大於中央倉的 25%） | 2 | 22 | 20 | 0 |
| `REQ-20261202-005` | `BP-004` | `KIOSK-ST01` | 1.0 | 15 | 是（> 中央 25%，且 > 3 倍） | 2 | 2 | 2 | 13 |
| `REQ-20261202-006` | `BP-004` | `KIOSK-YL05` | 0.8 | 10 | 是（> 3 倍；10 不大於中央倉的 25%） | 2 | 2 | 2 | 8 |
| `REQ-20261202-007` | `BP-005` | `KIOSK-MOS04` | 0.6 | 15 | 是（> 中央 25%，且 > 3 倍） | 1 | 0 | 1 | 14 |
| `REQ-20261202-008` | `BP-007` | `KIOSK-TP03` | 0.5 | 8 | 是（> 中央 25%，且 > 3 倍） | 2 | 0 | 1 | 7 |
| `REQ-20261202-009` | `BP-007` | `KIOSK-ST01` | 0.5 | 4 | 是（> 3 倍） | 2 | 0 | 1 | 3 |
| `REQ-20261202-010` | `BP-010` | `KIOSK-TW02` | 0.8 | 12 | 是（> 中央 25%，且 > 3 倍） | 2 | 4 | 4 | 8 |
| `REQ-20261202-011` | `BP-010` | `KIOSK-YL05` | 0.8 | 8 | 是（> 3 倍） | 2 | 4 | 4 | 4 |

`BP-005` 與 `BP-007` 的可分配餘額 $I_{\text{central}} - SS$ 不大於 0，所以 $J = 0$，突發申請仍各建議 1 件。這 11 筆全部是突發。同零件的 $EI$ 見上一表。

### 6.4 歷史流水日誌測試案例（Sample Transactions）
| `tx_id` | `created_at` | `tx_type` | `part_id` | `qty` | `from_location_id` | `to_location_id` | `staff_id` | `notes` |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `TRX-20261201-01` | `2026-12-01 09:30` | `arrival` | `BP-002` | 100 | `SUPPLIER` | `WH-CENTRAL` | `陳技術員` | 例行採購批次到貨 |
| `TRX-20261201-02` | `2026-12-01 11:15` | `transfer` | `BP-001` | 20 | `WH-CENTRAL` | `KIOSK-ST01` | `張調度員` | 支援沙田站週末維修潮 |
| `TRX-20261201-03` | `2026-12-01 14:00` | `repair_consumed` | `BP-004` | 2 | `WH-CENTRAL` | `REPAIRED_BIKE` | `李師傅` | 單車編號 LB-8821 車鎖進水故障更換 |
| `TRX-20261202-01` | `2026-12-02 08:45` | `transfer` | `BP-002` | 30 | `WH-CENTRAL` | `KIOSK-TP03` | `張調度員` | 大埔站緊急補調內胎 |
| `TRX-20261202-02` | `2026-12-02 10:20` | `arrival` | `BP-005` | 50 | `SUPPLIER` | `WH-CENTRAL` | `陳技術員` | 特殊訂購批次清關到貨 |
| `TRX-20261202-03` | `2026-12-02 11:30` | `kiosk_to_kiosk` | `BP-001` | 10 | `KIOSK-TW02` | `KIOSK-ST01` | `王巡檢員` | 啟動橫向互援支援沙田 |

---

## 7. 建議開發順序（Implementation Roadmap）

1. **Step 1 — 資料庫與 Seed Data**：建立上述 5 張核心資料表，寫入第 6 節的 10 款零件、6 個地點、11 筆待處理請求與 6 筆流水。流水只插入日誌，不得回放到中央倉快照上。
2. **Step 2 — 計算引擎與單元測試**：實作 $EI$、$SS$、$ROP$、$M$、$ROQ$、覆蓋天數與建議首批數量。第 6.1 與第 6.3 節的預期數字要逐項吻合，包括 $J = 0$ 時仍建議 1 件。
3. **Step 3 — RESTful API 實作**：完成第 4 節定義的 5 個核心 API 端點與交易原子化鎖定。
4. **Step 4 — 前端儀表板與手機端介面**：實作中央調度員儀表板（紅黃綠雷達、突發審批工作台、採購隊列）及站點員工極簡出入庫登記頁。
