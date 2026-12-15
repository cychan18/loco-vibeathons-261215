"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { hongKongCalendarDate } from "@/src/reports/calendar";
import { useAuth } from "../../components/auth";

const STATUS_LABEL = {
  draft: "草稿",
  sent: "已發出",
  partial: "部分收貨",
  received: "已收齊",
  cancelled: "已取消",
} as const;

function formatHkd(amount: number): string {
  return `HK$${amount.toLocaleString("en-HK", { maximumFractionDigits: 0 })}`;
}

export default function PurchaseReportPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { token } = useAuth();
  const report = useQuery(
    api.reports.purchaseAmounts,
    token ? { token, from: from || undefined, to: to || undefined } : "skip",
  );
  const lines = [...(report?.lines ?? [])].sort((a, b) => b.createdAt - a.createdAt || b.poId.localeCompare(a.poId));

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-4 px-4 py-6 md:px-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-3xl space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900">採購金額</h1>
            <p className="text-sm leading-relaxed text-slate-600">
              按開單日期（香港時間）計算。金額是港幣元整數：訂購金額為件數乘單價，已收金額為已收件數乘單價，未收金額為差額件數乘單價。已取消的單不計入合計。
            </p>
          </div>
          <form className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              由
              <input
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900"
                onChange={(event) => setFrom(event.target.value)}
                type="date"
                value={from}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              至
              <input
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900"
                onChange={(event) => setTo(event.target.value)}
                type="date"
                value={to}
              />
            </label>
            <button
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 hover:bg-slate-50"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
              type="button"
            >
              重設
            </button>
          </form>
        </div>
      </section>
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">訂購金額</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {report ? formatHkd(report.orderedTotal) : "載入中"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">已收金額</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
            {report ? formatHkd(report.receivedTotal) : "載入中"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">未收金額</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-600">
            {report ? formatHkd(report.outstandingTotal) : "載入中"}
          </div>
        </div>
      </section>
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-base font-semibold text-slate-900">按供應商</h2>
            <span className="text-xs text-slate-500">
              {report ? `${report.bySupplier.length} 間供應商` : ""}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2">供應商</th>
                  <th className="px-4 py-2 text-right">訂購金額</th>
                  <th className="px-4 py-2 text-right">已收金額</th>
                  <th className="px-4 py-2 text-right">未收金額</th>
                </tr>
              </thead>
              <tbody>
                {report?.bySupplier.map((row) => (
                  <tr className="border-t border-slate-200" key={row.supplierId}>
                    <td className="px-4 py-2 font-medium text-slate-900">{row.supplierName}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatHkd(row.ordered)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                      {formatHkd(row.received)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                      {formatHkd(row.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-base font-semibold text-slate-900">按零件</h2>
            <span className="text-xs text-slate-500">{report ? `${report.byPart.length} 項零件` : ""}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2">零件</th>
                  <th className="px-4 py-2 text-right">訂購金額</th>
                  <th className="px-4 py-2 text-right">已收金額</th>
                  <th className="px-4 py-2 text-right">未收金額</th>
                </tr>
              </thead>
              <tbody>
                {report?.byPart.map((row) => (
                  <tr className="border-t border-slate-200" key={row.partId}>
                    <td className="px-4 py-2 font-medium text-slate-900">
                      {row.partId} {row.partName}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatHkd(row.ordered)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                      {formatHkd(row.received)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                      {formatHkd(row.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">明細</h2>
          <span className="text-xs text-slate-500">{report ? `共 ${lines.length} 筆採購單` : ""}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2">單號</th>
                <th className="px-4 py-2">供應商</th>
                <th className="px-4 py-2">零件</th>
                <th className="px-4 py-2 text-right">數量</th>
                <th className="px-4 py-2 text-right">單價</th>
                <th className="px-4 py-2 text-right">金額</th>
                <th className="px-4 py-2">狀態</th>
                <th className="px-4 py-2 text-right">日期</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr
                  className={`border-t border-slate-200 ${line.excluded ? "text-slate-500" : "text-slate-900"}`}
                  key={line.poId}
                >
                  <td className="px-4 py-2 font-medium tabular-nums">{line.poId}</td>
                  <td className="px-4 py-2">{line.supplierName}</td>
                  <td className="px-4 py-2">
                    {line.partId} {line.partName}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{line.orderedQty}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatHkd(line.unitPriceHkd)}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">{formatHkd(line.ordered)}</td>
                  <td className="px-4 py-2">
                    {line.excluded ? (
                      <span className="text-red-700">已取消 不計入合計</span>
                    ) : (
                      <span className={line.status === "received" ? "text-emerald-700" : undefined}>
                        {STATUS_LABEL[line.status]}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {hongKongCalendarDate(line.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
