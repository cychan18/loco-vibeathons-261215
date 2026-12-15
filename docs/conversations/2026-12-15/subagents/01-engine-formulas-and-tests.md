# Engine formulas and tests

- 類型：子代理
- 開始：2026-12-15 10:27 HKT
- 最後更新：2026-12-15 10:39 HKT
- 模型：grok-4.7-high
- 分支：`main`
- 訊息：6（用戶 1，助手 5）
- 原對話：[Engine formulas and tests](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/thread:subagent:cd4767fa74fe628c)
- 所屬對話：[LocoBike 備件追蹤系統實作](t3-thread://v2/5d4ca67b-219c-4270-a491-4b219f6e5e2d/b28a4aee-6acb-46e0-909d-ebcd37555717)

下面只收用戶同助手寫出嚟嘅對話，按時間排列。工具呼叫同內部活動冇收錄。

## 用戶 · 2026-12-15 10:27 HKT

You are the T2 child. Do the work yourself. Do not start subagents, do not commit, do not add npm packages, do not edit files outside `src/engine/**` and `vitest.config.ts`.

Workspace: /home/cychan/projects/cychan18/loco-vibeathons-261215

Read SPEC.md sections 2 and 6, and the 「計算」 section of docs/scope.md. Numbers must match those sections. Do not add neighbor-station auto transfer, MOQ, or reserved stock into EI, ROQ, or health.

Implement pure functions in src/engine (TypeScript, no Convex imports). Vitest tests in src/engine/**/*.test.ts. Existing vitest.config.ts already includes src/**/*.test.ts. You may adjust vitest.config.ts only if required for the tests to run. Do not delete src/smoke.test.ts (leave that file alone).

Required behavior:

Global defaults: TARGET_DAYS 30, K_NORMAL 1.0, K_SPECIAL 2.2, ALPHA_SPIKE 0.25, BETA_SPIKE 3.0. k comes only from category: standard → K_NORMAL, special_order → K_SPECIAL. D and L are inputs.

SS = ceil(k * D * sqrt(L)) matching Excel ROUNDUP. Guard binary float so a value within 1e-8 of an integer is that integer before ceiling.
ROP = ceil(D * L + SS) with the same guard.
M = ceil(D * TARGET_DAYS + SS) with the same guard.
EI = I_central + I_in_transit - committed requests.
Committed requests: status pending adds requested_qty; approved adds approved_qty; dispatched and rejected add nothing.
ROQ = max(0, M - EI) when EI <= ROP, else 0.
Health: EI <= SS → CRITICAL_RISK; SS < EI <= ROP → WARNING_REORDER; EI > ROP → HEALTHY.
days_of_cover = EI / D. reorder_overdue when the unrounded ratio <= L. Display helper rounds half-up to 4 decimal places (65/12 → 5.4167, 15/3.5 → 4.2857, 35/1.5 → 23.3333).
health_ratio = EI / ROP rounded half-up to 3 decimals (15/110 → 0.136).

Surge is strict greater-than, thresholds from parameters not literals inside the comparison:
is_surge when Ri > alpha * I_central OR Ri > beta * Di.
Reasons, only the clauses that fire, in that order, matching this style exactly for REQ-20261202-005:
「申請量 15 > 中央現存 40 × 0.25」
「申請量 15 > 站點日均 1.0 × 3」
Show alpha as 0.25. Show beta as 3 when it is 3.0. Show Di with one decimal when the input has one decimal (1.0, 0.8, 2.5, 3.0, 4.0, 5.0, 0.6, 0.5).

N is the number of existing request rows for that part (caller supplies N). J = max(0, round-toward-zero((I_central - SS) / N)). N = 0 → J = 0.
If is_surge: suggested first qty = min(Ri, max(1, J)). Else suggested = Ri.
Gap = Ri - suggested. If gap > 0, transfer label is exactly 「待補發，可登記站點互調」. J = 0 still suggests 1 on a surge row.

Separate pure transfer suggestion, not written to a database:
- source is the location with the highest physical qty that is not the requesting kiosk
- tie: smaller location_id
- qty = min(gap, source qty)
- if gap <= 0 or no other location has qty > 0, return null
- REQ-20261202-005 with BP-004 stocks KIOSK-ST01=7 (requester) and KIOSK-YL05=6 and gap 13 → from KIOSK-YL05 to KIOSK-ST01 qty 6

Tests must assert every SPEC 6.1 row (SS, ROP, M, and after 6.3 pending sums: EI, status, ROQ, days of cover to 4 decimals, overdue) and every 6.3 row (surge, reasons where both clauses or one clause is specified, N, J, suggested first, gap). Include the J=0 → suggested 1 cases (REQ-20261202-007, 008, 009). Include one approved-qty EI case and one dispatched-ignored case. Include the Yuen Long transfer case, a location_id tie, and a no-suggestion case.

Expected 6.1 / 6.3 results are in SPEC.md. Do not invent different numbers.

Run `npm test` from the workspace and fix src/engine until all tests pass. Do not start `npx convex`.

Final response: exported function names with one-line signatures, and the npm test summary (files, tests, pass/fail).

## 助手 · 2026-12-15 10:27 HKT

I'll read the spec sections and the engine layout first, then implement the inventory formulas and tests to match those numbers exactly.

## 助手 · 2026-12-15 10:36 HKT

The spec numbers are fixed. I'll add the engine as pure functions and table-tests for every 6.1 and 6.3 row.

## 助手 · 2026-12-15 10:38 HKT

I'll read the spec sections and the current engine layout, then implement the pure functions and tests so the numbers match SPEC exactly.

## 助手 · 2026-12-15 10:38 HKT

The engine modules already follow the spec formulas. I'll run the test suite and fix anything that doesn't match the expected numbers.

## 助手 · 2026-12-15 10:38 HKT

The replenishment, surge, and transfer functions in `src/engine` match SPEC sections 2 and 6. `npm test` passed with no engine changes.

**Exports**

- `categoryK(category: PartCategory, params?: EngineParams): number`
- `snapNearInteger(value: number): number`
- `roundUp(value: number): number`
- `roundTowardZero(value: number): number`
- `roundHalfUp(value: number, decimals: number): number`
- `safetyStock(category: PartCategory, dailyDemand: number, leadTimeDays: number, params?: EngineParams): number`
- `reorderPoint(dailyDemand: number, leadTimeDays: number, safetyStockQty: number): number`
- `targetMaxStock(dailyDemand: number, safetyStockQty: number, params?: EngineParams): number`
- `committedQuantity(requests: readonly CommitRequest[]): number`
- `effectiveInventory(centralPhysical: number, inTransit: number, committed: number): number`
- `reorderQuantity(effectiveInventoryQty: number, reorderPointQty: number, targetMax: number): number`
- `healthStatus(effectiveInventoryQty: number, safetyStockQty: number, reorderPointQty: number): HealthStatus`
- `daysOfCover(effectiveInventoryQty: number, dailyDemand: number): number`
- `displayDaysOfCover(effectiveInventoryQty: number, dailyDemand: number): number`
- `reorderOverdue(effectiveInventoryQty: number, dailyDemand: number, leadTimeDays: number): boolean`
- `healthRatio(effectiveInventoryQty: number, reorderPointQty: number): number`
- `isSurge(requestedQty: number, centralPhysical: number, kioskDailyAvg: number, params?: EngineParams): boolean`
- `surgeReasons(requestedQty: number, centralPhysical: number, kioskDailyAvg: number, params?: EngineParams): string[]`
- `fairShareFloor(centralPhysical: number, safetyStockQty: number, requestCount: number): number`
- `suggestedFirstQty(surge: boolean, requestedQty: number, fairShare: number): number`
- `unfulfilledGap(requestedQty: number, suggestedQty: number): number`
- `transferLabel(gap: number): string | null`
- `suggestKioskTransfer(requestingLocationId: string, gap: number, stocks: readonly LocationStock[]): TransferSuggestion | null`

**npm test:** 2 files, 38 tests, 38 passed, 0 failed.
