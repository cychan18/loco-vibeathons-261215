# 當日安排

10:00–15:00 開發。15:00–16:30 彩排同預備簡報。表入面的時段係上限，完成條件到咗就即刻開下一段，唔好等到鐘。15:00 先係停開發的硬時間。規格讀 [SPEC.md](../SPEC.md) 同 [scope.md](scope.md)。數字、種子、完成條件跟 SPEC 第 6 節同 scope 的驗收。試算表冇的鄰站自動互調、最低訂購量、預留庫存，唔好加返入計算。

介面繁體中文。時區 `Asia/Hong_Kong`。無登入。

## 技術

- Next.js App Router、TypeScript、Tailwind CSS，部署去 Vercel。
- 資料放 Convex。畫面用 `useQuery` / `useMutation`。一次改庫存的操作寫在同一個 mutation。
- 計算放 `src/engine`，採購金額彙總放 `src/reports`，測試用 Vitest。Convex 函數叫呢啲模組，測試唔使連住 Convex。
- 依賴：`next`、`react`、`react-dom`、`convex`；開發用 `typescript`、`vitest`、`tailwindcss`、`@tailwindcss/postcss` 同對應 `@types/*`。T1 之後唔好再加套件。
- 10:00 之前 Convex 已經登入。T1 的 `npx convex dev` 直接連到專案。

## 任務

|  | 時段 | 做完先算過 | 並行 |
| --- | --- | --- | --- |
| T1 骨架 | 10:00–10:20 | repo、依賴、ConvexProvider、`npm test` 可以跑、`npx convex dev` 連到專案。佔位頁之後由 T6、T7 換掉。 | 單獨 |
| T2 計算 | 10:20–11:40 | `src/engine`。SPEC 6.1 十款的 SS、ROP、M、EI、狀態、ROQ、覆蓋天數、逾期，同 6.3 十一筆的突發、J、建議首批、差額，Vitest 全過。J = 0 時建議首批仍係 1。站點互調建議：現貨最多且不是申請站；打和取站號較小；件數係差額與來源現貨的較小值。`REQ-20261202-005` 建議元朗站 6 件。 | 同 T3、T4 |
| T3 資料同種子 | 10:20–11:40 | `convex/schema.ts`、`convex/seed.ts`。八張表的欄位。SPEC 的 10 款零件、6 個地點、11 筆申請、6 筆流水，加上 [scope.md](scope.md) 的四間供應商、十二列報價、四張歷史採購單、11 列站點實倉。流水同歷史採購單只插入，唔改中央倉快照。`seed.restore` 可重跑。 | 同 T2、T4 |
| T4 畫面 | 10:20–11:40 | 喺 Stitch 專案 `8473844321723332813` 生成七個畫面。專案尚未有畫面。對住 `docs/designs` 的 HTML 同 PNG。完成後把開啟連結寫入 `docs/designs/README.md`。唔寫 React。 | 同 T2、T3 |
| T5 核心函數 | 11:40–13:10 | Convex：雷達、出入庫、站點申請、突發清單、批准、站點實倉。未篩選雷達摘要係緊急 3、警戒 4、正常 3、突發 11、在途 3。批准唔改中央倉現存量。維修核銷減來源地的實倉。 | 同 T6。要等 T2、T3 |
| T6 核心畫面 | 11:40–13:40 | 導覽、`/` 的 KPI 同雷達、`/approvals`、`/kiosk` 三步。用 `useQuery` / `useMutation` 接 T5。採納建議首批。差額大於 0 先顯示互調；「採用建議調度」只填表。站點頁固定沙田站。 | 同 T5。要等 T4 的稿；稿未出就用 `docs/designs` 的 HTML |
| T7 採購同主檔 | 13:10–15:00 | 商品、採購單（草稿、改數量、發出、收貨）、採購金額報表、站點庫存頁，同對應 Convex 函數。發出先加在途。收貨先入中央倉。報表取消單留明細、不入合計。 | 要等 T5 的雷達同庫存寫入 |
| T8 彩排同簡報 | 15:00–16:30 | 跑 `seed.restore`。摘要 3 / 4 / 3 / 11 / 3，中央倉 `BP-004` 係 40。批准 `REQ-20261202-005` 兩件後現存仍係 40，突發變 10。沙田站核銷 1 件後本站 `BP-004` 由 7 變 6，中央倉仍係 40。報表未篩選 6,760 / 6,760 / 0。本地對完先 `npx convex deploy`，再部署 Vercel，用同一條 `NEXT_PUBLIC_CONVEX_URL`。網址行演示順序：調度雷達、批核呢筆、沙田站核銷、採購報表。網址未好就用本地。15:00 起唔再改功能。 | 單獨 |

## 滑動

- 11:40 引擎測試未全過：繼續 T2。API 最遲 12:10 先用已過的公式開工。
- 11:40 畫面未生成：T6 用 `docs/designs` 的 HTML，T4 繼續在同一個 Stitch 專案生成。
- 15:00 停開發，去彩排同預備簡報。
- 時間唔夠就停喺 T6 加一張可以開、發、收的採購單。商品報價編輯同報表日期篩選未完都係 15:00 停手。

## 目錄

| Task | 只可以改 |
| --- | --- |
| T2 | `src/engine/**`、`vitest.config.ts` |
| T3 | `convex/schema.ts`、`convex/seed.ts` |
| T4 | Stitch 專案 `8473844321723332813` 同 `docs/designs/**` |
| T5 | `convex/inventory.ts`、`convex/requests.ts`、`convex/dispatch.ts` |
| T6 | `app/**` 除 `app/api/**`，以及 `app/globals.css`。頁面限 `/`、`/approvals`、`/kiosk` |
| T7 | `convex/products.ts`、`convex/purchaseOrders.ts`、`convex/reports.ts`；`app/products/**`、`app/purchase/**`、`app/reports/**`、`app/warehouse/**`；`src/reports/**` |

T1 的佔位頁面在 T6、T7 換掉。
