"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../components/auth";

type SortKey = "station" | "district" | "part" | "stock";

const DISTRICTS = ["全部區域", "沙田區", "大埔區", "元朗區"] as const;

function stationLabel(row: { location_id: string; location_name: string; status: string }): string {
  const label = `${row.location_id} ${row.location_name}`;
  return row.status === "inactive" ? `${label}（停用）` : label;
}

function partLabel(row: { part_id: string; part_name: string }): string {
  return `${row.part_id} ${row.part_name}`;
}

export default function WarehousePage() {
  const { token } = useAuth();
  const stock = useQuery(api.inventory.kioskStock, token ? { token } : "skip");
  const [query, setQuery] = useState("");
  const [district, setDistrict] = useState<(typeof DISTRICTS)[number]>("全部區域");
  const [sortKey, setSortKey] = useState<SortKey>("station");
  const [sortAsc, setSortAsc] = useState(true);

  const rows = useMemo(() => {
    const source = stock ?? [];
    const needle = query.trim().toLowerCase();
    const filtered = source.filter((row) => {
      const matchesDistrict = district === "全部區域" || row.district === district;
      if (!matchesDistrict) return false;
      if (!needle) return true;
      return [row.location_name, row.location_id, row.part_name, row.part_id]
        .join("\n")
        .toLowerCase()
        .includes(needle);
    });
    const sign = sortAsc ? 1 : -1;
    filtered.sort((a, b) => {
      if (sortKey === "stock") return (a.physical_qty - b.physical_qty) * sign;
      const left =
        sortKey === "station" ? stationLabel(a) : sortKey === "district" ? a.district : partLabel(a);
      const right =
        sortKey === "station" ? stationLabel(b) : sortKey === "district" ? b.district : partLabel(b);
      return left.localeCompare(right, "zh-Hant") * sign;
    });
    return filtered;
  }, [stock, query, district, sortKey, sortAsc]);

  function onSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc((current) => !current);
      return;
    }
    setSortKey(key);
    setSortAsc(true);
  }

  function indicator(key: SortKey): string {
    if (sortKey !== key) return "";
    return sortAsc ? "↑" : "↓";
  }

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-6 py-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h1 className="text-xl font-semibold text-slate-900">站點實倉庫存</h1>
        <p className="mt-1 text-sm text-slate-600">
          每列約等於該站此零件 7 日用量。這批數量唔計入中央倉雷達。維修核銷減本站現貨；到貨點收只在確認已發出的申請後入帳。
        </p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              站點或零件
              <input
                className="h-9 w-64 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="編號或名稱"
                type="search"
                value={query}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              區域
              <select
                className="h-9 w-44 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                onChange={(event) => setDistrict(event.target.value as (typeof DISTRICTS)[number])}
                value={district}
              >
                {DISTRICTS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums text-slate-600">
            {stock ? `${rows.length} / ${stock.length} 列` : "載入中"}
          </div>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2">
                  <button className="inline-flex items-center gap-1" onClick={() => onSort("station")} type="button">
                    站點 <span className="font-bold text-blue-800">{indicator("station")}</span>
                  </button>
                </th>
                <th className="px-4 py-2">
                  <button className="inline-flex items-center gap-1" onClick={() => onSort("district")} type="button">
                    區域 <span className="font-bold text-blue-800">{indicator("district")}</span>
                  </button>
                </th>
                <th className="px-4 py-2">
                  <button className="inline-flex items-center gap-1" onClick={() => onSort("part")} type="button">
                    零件 <span className="font-bold text-blue-800">{indicator("part")}</span>
                  </button>
                </th>
                <th className="px-4 py-2 text-right">
                  <button className="ml-auto inline-flex items-center gap-1" onClick={() => onSort("stock")} type="button">
                    實倉 <span className="font-bold text-blue-800">{indicator("stock")}</span>
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {stock === undefined ? (
                <tr>
                  <td className="px-4 py-3 text-slate-600" colSpan={4}>
                    載入中
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-slate-600" colSpan={4}>
                    找不到符合條件的站點或零件庫存紀錄
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    className="border-t border-slate-200"
                    key={`${row.location_id}-${row.part_id}`}
                  >
                    <td className="px-4 py-2 whitespace-nowrap text-slate-900">{stationLabel(row)}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-slate-600">{row.district}</td>
                    <td className="px-4 py-2 text-slate-900">{partLabel(row)}</td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-900">
                      {row.physical_qty}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
