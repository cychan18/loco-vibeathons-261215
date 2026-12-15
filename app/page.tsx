"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "./components/auth";
import { Icon } from "./components/Icon";
import {
  categoryLabel,
  formatCount,
  formatRatio,
  healthBarPercent,
  statusLabel,
  statusRank,
} from "./components/format";
import type { RadarItem } from "./components/types";

type RadarFilter = "all" | "special_order" | "reorder";

const FILTERS: { id: RadarFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "special_order", label: "僅看特殊訂購件" },
  { id: "reorder", label: "僅看高危/需補貨" },
];

function matchesFilter(item: RadarItem, filter: RadarFilter): boolean {
  if (filter === "special_order") return item.category === "special_order";
  if (filter === "reorder") {
    return item.status === "CRITICAL_RISK" || item.status === "WARNING_REORDER";
  }
  return true;
}

function barClass(status: string): string {
  if (status === "CRITICAL_RISK") return "bg-status-urgent";
  if (status === "WARNING_REORDER") return "bg-status-warning";
  return "bg-status-healthy";
}

function badgeClass(status: string): string {
  if (status === "CRITICAL_RISK") return "bg-status-urgent-bg text-status-urgent";
  if (status === "WARNING_REORDER") return "bg-status-warning-bg text-status-warning";
  return "bg-status-healthy-bg text-status-healthy";
}

export default function DispatcherPage() {
  const { token } = useAuth();
  const radar = useQuery(api.inventory.radar, token ? { token } : "skip");
  const [filter, setFilter] = useState<RadarFilter>("all");
  const summary = radar?.summary;
  const items = (radar?.items ?? [])
    .filter((item) => matchesFilter(item, filter))
    .slice()
    .sort((a, b) => statusRank(a.status) - statusRank(b.status));

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-5 px-4 py-5 md:px-6">
      <section aria-label="頁面標題" className="space-y-1">
        <h1 className="text-headline-lg font-bold tracking-tight text-on-surface">中央倉</h1>
        <p className="text-body-sm text-on-surface-variant">
          庫存健康同今日要處理的數字。待審突發去批核頁。要補貨的零件在表內按開採購單，到採購頁填數量同收貨。
        </p>
      </section>

      <section aria-label="關鍵績效指標">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
            <div>
              <p className="mb-1 text-label-md text-on-surface-variant">缺貨高危</p>
              <div className="flex items-baseline gap-2.5">
                <span className="text-kpi-value font-bold tabular-nums text-error">
                  {formatCount(summary?.critical_count)}
                </span>
                <span className="rounded-full bg-status-urgent-bg px-2 py-0.5 text-label-md font-semibold text-status-urgent">
                  緊急
                </span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-error-container text-error">
              <Icon name="warning" />
            </div>
          </div>

          <Link
            href="/approvals"
            className="group flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4 hover:border-primary"
          >
            <div>
              <p className="mb-1 text-label-md text-on-surface-variant">待審突發</p>
              <div className="flex items-baseline gap-2.5">
                <span className="text-kpi-value font-bold tabular-nums text-on-surface">
                  {formatCount(summary?.pending_surge_requests)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-label-md font-medium text-primary group-hover:underline">
                  打開批核
                  <Icon name="arrow_forward" size={14} />
                </span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container-low text-primary">
              <Icon name="pending_actions" />
            </div>
          </Link>

          <Link
            href="/purchase"
            className="group flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4 hover:border-primary"
          >
            <div>
              <p className="mb-1 text-label-md text-on-surface-variant">在途品項</p>
              <div className="flex items-baseline gap-2.5">
                <span className="text-kpi-value font-bold tabular-nums text-on-surface">
                  {formatCount(summary?.in_transit_sku_count)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-label-md font-medium text-primary group-hover:underline">
                  打開採購
                  <Icon name="arrow_forward" size={14} />
                </span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container-low text-primary">
              <Icon name="local_shipping" />
            </div>
          </Link>
        </div>
        <p className="mt-2.5 flex items-center gap-2 text-body-sm text-on-surface-variant">
          <Icon name="analytics" size={16} />
          <span className="tabular-nums">
            摘要 緊急 {formatCount(summary?.critical_count)}、警戒{" "}
            {formatCount(summary?.warning_count)}、正常 {formatCount(summary?.healthy_count)}
          </span>
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Icon name="radar" className="text-primary" />
            <h2 className="text-headline-sm font-semibold text-on-surface">庫存健康與補貨雷達</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low p-1">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item.id)}
                  className={
                    active
                      ? "rounded bg-primary-container px-3 py-1 text-label-md text-on-primary"
                      : "rounded px-3 py-1 text-label-md text-on-surface-variant hover:text-on-surface"
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low text-label-md text-on-surface-variant">
                <th className="px-4 py-2.5 font-semibold">零件</th>
                <th className="px-3 py-2.5 text-right font-semibold">實體現存</th>
                <th className="px-3 py-2.5 text-right font-semibold">站點總請求</th>
                <th className="px-3 py-2.5 text-right font-semibold">實質可用</th>
                <th className="px-3 py-2.5 text-right font-semibold">安全存量</th>
                <th className="px-3 py-2.5 text-right font-semibold">再訂購點</th>
                <th className="w-52 px-4 py-2.5 font-semibold">健康度</th>
                <th className="px-4 py-2.5 text-center font-semibold">狀態</th>
                <th className="px-4 py-2.5 text-right font-semibold">動作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {radar === undefined ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-on-surface-variant">
                    正在載入庫存雷達。
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-on-surface-variant">
                    沒有符合篩選的零件。
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const critical = item.status === "CRITICAL_RISK";
                  return (
                    <tr
                      key={item.part_id}
                      className={
                        critical
                          ? "bg-status-urgent-bg hover:bg-status-urgent-bg"
                          : "hover:bg-surface-container-low"
                      }
                    >
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold tabular-nums text-on-surface">
                            {item.part_id}
                          </span>
                          <span className="text-on-surface">{item.name}</span>
                          <span
                            className={
                              item.category === "special_order"
                                ? "rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 text-label-sm font-semibold text-primary"
                                : "rounded border border-outline-variant bg-surface-container-low px-1.5 py-0.5 text-label-sm font-semibold text-on-surface-variant"
                            }
                          >
                            {categoryLabel(item.category)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-on-surface">
                        {item.central_physical}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-on-surface">
                        {item.pending_requests}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          critical ? "text-error" : "text-on-surface"
                        }`}
                      >
                        {item.effective_inventory}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-on-surface-variant">
                        {item.safety_stock}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-on-surface-variant">
                        {item.reorder_point}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-outline-variant/40">
                            <div
                              className={`h-full rounded-full ${barClass(item.status)}`}
                              style={{ width: `${healthBarPercent(item.health_ratio)}%` }}
                            />
                          </div>
                          <span className="w-11 text-right font-medium tabular-nums text-on-surface">
                            {formatRatio(item.health_ratio)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-label-md font-medium ${badgeClass(item.status)}`}
                        >
                          {statusLabel(item.status)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {item.status === "HEALTHY" ? (
                          <span className="text-on-surface-variant">—</span>
                        ) : (
                          <Link
                            href={`/purchase?part=${encodeURIComponent(item.part_id)}`}
                            className="inline-block whitespace-nowrap rounded bg-primary-container px-2.5 py-1 text-label-md text-on-primary hover:bg-secondary"
                          >
                            開採購單
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
