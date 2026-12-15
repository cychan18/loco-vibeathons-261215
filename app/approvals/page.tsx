"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../components/auth";
import { Icon } from "../components/Icon";
import { chineseMutationError } from "../components/format";
import type { KioskStockRow, OutboundRow, SurgeAlert, TransferSuggestion } from "../components/types";

const FEATURED_REQUEST = "REQ-20261202-005";

const fieldClass =
  "h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-sm text-on-surface focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20";

function showTransferPanel(alert: SurgeAlert): boolean {
  return alert.recommendations.unfulfilled_gap > 0 || Boolean(alert.recommendations.transfer_label);
}

function transferBadge(alert: SurgeAlert): string {
  return alert.recommendations.transfer_label || "待補發，可登記站點互調";
}

function districtFor(rows: KioskStockRow[] | undefined, locationId: string): string {
  return rows?.find((row) => row.location_id === locationId)?.district || "—";
}

function locationChoices(alert: SurgeAlert): { id: string; label: string }[] {
  const labels = new Map<string, string>();
  for (const stock of alert.kiosk_stocks) {
    const inactive = stock.status === "inactive" ? "（停用）" : "";
    labels.set(stock.location_id, `${stock.location_id} ${stock.name}${inactive}`);
  }
  const suggestion = alert.transfer_suggestion;
  if (suggestion) {
    if (!labels.has(suggestion.from_kiosk_id)) labels.set(suggestion.from_kiosk_id, suggestion.from_kiosk_id);
    if (!labels.has(suggestion.to_kiosk_id)) labels.set(suggestion.to_kiosk_id, suggestion.to_kiosk_id);
  }
  return [...labels.entries()].map(([id, label]) => ({ id, label }));
}

function stockName(alert: SurgeAlert, locationId: string): string {
  return alert.kiosk_stocks.find((stock) => stock.location_id === locationId)?.name ?? locationId;
}

function stockRank(alert: SurgeAlert, locationId: string): number {
  if (locationId === alert.kiosk_id) return 0;
  if (locationId === alert.transfer_suggestion?.from_kiosk_id) return 1;
  return 2;
}

export default function ApprovalsPage() {
  const { token } = useAuth();
  const surge = useQuery(api.dispatch.surgeAlerts, token ? { token } : "skip");
  const routine = useQuery(api.dispatch.routineAlerts, token ? { token } : "skip");
  const outbound = useQuery(api.dispatch.outbound, token ? { token } : "skip");
  const kioskStock = useQuery(api.inventory.kioskStock, token ? { token } : "skip");
  const alerts = surge?.alerts;
  const routineAlerts = routine?.alerts;
  const ordered =
    alerts === undefined
      ? undefined
      : [...alerts].sort((a, b) => {
          if (a.request_id === FEATURED_REQUEST) return -1;
          if (b.request_id === FEATURED_REQUEST) return 1;
          return 0;
        });

  return (
    <main className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 md:px-6">
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:p-5">
        <h1 className="text-headline-lg font-bold text-on-surface">申請批核</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          待審申請可以批准或拒絕。批准不會減少中央倉。已批核的申請在下面一次過發出。
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3.5 md:px-5">
          <div className="flex items-center gap-2">
            <Icon name="notifications_active" className="text-primary" />
            <h2 className="text-headline-sm font-semibold text-on-surface">待審突發</h2>
          </div>
          <span className="inline-flex items-center rounded-full bg-primary-fixed px-2.5 py-0.5 text-label-md tabular-nums text-on-primary-fixed">
            {ordered === undefined ? "載入中" : `${ordered.length} 筆待審`}
          </span>
        </div>
        {ordered === undefined ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">正在載入待審突發。</p>
        ) : ordered.length === 0 ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">目前沒有待審突發。</p>
        ) : (
          <div className="divide-y divide-outline-variant">
            {ordered.map((alert) => (
              <SurgeCard key={alert.request_id} alert={alert} kioskStock={kioskStock} />
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3.5 md:px-5">
          <div className="flex items-center gap-2">
            <Icon name="assignment" className="text-primary" />
            <h2 className="text-headline-sm font-semibold text-on-surface">其他待審</h2>
          </div>
          <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-md tabular-nums text-on-surface">
            {routineAlerts === undefined ? "載入中" : `${routineAlerts.length} 筆待審`}
          </span>
        </div>
        {routineAlerts === undefined ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">正在載入其他待審申請。</p>
        ) : routineAlerts.length === 0 ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">目前沒有其他待審申請。</p>
        ) : (
          <div className="divide-y divide-outline-variant">
            {routineAlerts.map((alert) => (
              <SurgeCard key={alert.request_id} alert={alert} kioskStock={kioskStock} />
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3.5 md:px-5">
          <div className="flex items-center gap-2">
            <Icon name="local_shipping" className="text-primary" />
            <h2 className="text-headline-sm font-semibold text-on-surface">已批核待出貨</h2>
          </div>
          <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-md tabular-nums text-on-surface">
            {outbound === undefined ? "載入中" : `${outbound.length} 筆待發出`}
          </span>
        </div>
        {outbound === undefined ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">正在載入已批核申請。</p>
        ) : outbound.length === 0 ? (
          <p className="px-5 py-12 text-body-md text-on-surface-variant">目前沒有已批核、尚未發出的申請。</p>
        ) : (
          <div className="divide-y divide-outline-variant">
            {outbound.map((row) => (
              <OutboundCard key={row.request_id} row={row} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function SurgeCard({
  alert,
  kioskStock,
}: {
  alert: SurgeAlert;
  kioskStock: KioskStockRow[] | undefined;
}) {
  const { token } = useAuth();
  const approve = useMutation(api.dispatch.approve);
  const reject = useMutation(api.dispatch.reject);
  const featured = alert.request_id === FEATURED_REQUEST;
  const panel = showTransferPanel(alert);
  const [approvedQty, setApprovedQty] = useState(String(alert.recommendations.suggested_first_qty));
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferQty, setTransferQty] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const choices = locationChoices(alert);

  function adoptSuggestion() {
    setApprovedQty(String(alert.recommendations.suggested_first_qty));
    setError(null);
  }

  function adoptTransfer() {
    const suggestion = alert.transfer_suggestion;
    if (!suggestion) return;
    setFromId(suggestion.from_kiosk_id);
    setToId(suggestion.to_kiosk_id);
    setTransferQty(String(suggestion.qty));
    setError(null);
  }

  async function submitApproval() {
    setError(null);
    const rawApproved = approvedQty.trim();
    const approved = Number(rawApproved);
    if (
      rawApproved === "" ||
      !Number.isInteger(approved) ||
      approved < 1 ||
      approved > alert.requested_qty
    ) {
      setError("批准數量必須是 1 至申請量的整數。");
      return;
    }

    let interKioskTransfer: TransferSuggestion | null = null;
    if (panel && transferQty.trim() !== "") {
      const qty = Number(transferQty);
      if (!Number.isInteger(qty) || qty < 0) {
        setError("互調數量要係零或正整數。");
        return;
      }
      if (qty > 0) {
        if (!fromId || !toId) {
          setError("請選擇來源站同目的站。");
          return;
        }
        if (fromId === toId) {
          setError("來源站同目的站不能相同。");
          return;
        }
        interKioskTransfer = { from_kiosk_id: fromId, to_kiosk_id: toId, qty };
      }
    }

    setPending(true);
    try {
      if (!token) return;
      await approve({
        token,
        request_id: alert.request_id,
        approved_qty: approved,
        inter_kiosk_transfer: interKioskTransfer,
      });
      setDone(interKioskTransfer ? "已批准，並已登記站點互調。" : "已批准。中央倉現存量不會因這次批核而減少。");
    } catch (caught) {
      setError(chineseMutationError(caught, "批核失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  async function submitReject() {
    setError(null);
    setDone(null);
    if (!token) return;
    setPending(true);
    try {
      await reject({ token, request_id: alert.request_id });
      setDone("已拒絕。庫存沒有變動。");
    } catch (caught) {
      setError(chineseMutationError(caught, "拒絕失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <article
      id={alert.request_id}
      className={`space-y-4 p-4 md:p-5 ${
        featured ? "border-l-4 border-l-primary bg-primary-fixed/40" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-title-md font-bold tracking-tight text-primary">
          {alert.request_id}
        </span>
        {panel ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-md text-on-secondary-fixed-variant">
            <Icon name="sync_alt" size={14} />
            {transferBadge(alert)}
          </span>
        ) : null}
      </div>

      {featured ? (
        <p className="text-label-md font-semibold text-primary">
          重點申請 · {alert.kiosk_name} · {alert.part_id} {alert.part_name} · 申請{" "}
          {alert.requested_qty} · 建議首批 {alert.recommendations.suggested_first_qty} · 差額{" "}
          {alert.recommendations.unfulfilled_gap}
        </p>
      ) : null}

      <p className="text-body-md font-medium text-on-surface">
        {alert.kiosk_name} 申請 <span className="font-mono text-primary">{alert.part_id}</span>{" "}
        {alert.part_name} <span className="font-semibold tabular-nums">{alert.requested_qty}</span>{" "}
        件；站點日均 <span className="font-semibold tabular-nums">{alert.kiosk_daily_avg}</span>
      </p>

      {alert.surge_reasons.length > 0 ? (
        <div className="space-y-1.5 rounded-lg border border-error/30 bg-error-container/30 p-3">
          <ul className="space-y-1">
            {alert.surge_reasons.map((reason, index) => (
              <li key={`${reason}-${index}`} className="flex items-start gap-2 text-body-sm text-on-surface">
                <Icon name="info" className="mt-0.5 shrink-0 text-on-surface-variant" size={16} />
                <span>觸發原因：{reason}</span>
              </li>
            ))}
          </ul>
          <p className="text-body-sm font-medium text-on-surface">
            申請量 <span className="tabular-nums">{alert.requested_qty}</span> vs 站點日均{" "}
            <span className="tabular-nums">{alert.kiosk_daily_avg}</span>
          </p>
        </div>
      ) : null}

      <p className="flex items-center gap-2 text-body-sm text-on-surface-variant">
        <Icon name="lightbulb" className="text-primary" size={16} />
        <span>
          建議數據：建議首批{" "}
          <strong className="tabular-nums text-on-surface">
            {alert.recommendations.suggested_first_qty}
          </strong>
          ，差額{" "}
          <strong className="tabular-nums text-on-surface">
            {alert.recommendations.unfulfilled_gap}
          </strong>
          。
        </span>
      </p>

      <div className="flex flex-wrap items-end gap-3 pt-1">
        <div className="w-32">
          <label className="mb-1 block text-label-md text-on-surface-variant" htmlFor={`qty-${alert.request_id}`}>
            批准數量
          </label>
          <input
            id={`qty-${alert.request_id}`}
            className={`${fieldClass} text-body-md tabular-nums`}
            type="number"
            min={1}
            max={alert.requested_qty}
            step={1}
            value={approvedQty}
            onChange={(event) => {
              setApprovedQty(event.target.value);
              setError(null);
              setDone(null);
            }}
          />
        </div>
        <button
          type="button"
          onClick={adoptSuggestion}
          className="h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 text-label-lg text-on-surface hover:bg-surface-container-low"
        >
          採納建議
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => void submitApproval()}
          className="h-9 rounded-lg bg-primary-container px-4 text-label-lg text-on-primary hover:bg-secondary disabled:opacity-60"
        >
          {pending ? "批核中…" : "批准"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => void submitReject()}
          className="h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-label-lg text-on-surface hover:bg-surface-container-low disabled:opacity-60"
        >
          拒絕
        </button>
      </div>
      {error ? <p className="text-body-sm text-error">{error}</p> : null}
      {done ? <p className="text-body-sm text-on-tertiary-fixed-variant">{done}</p> : null}

      {panel ? (
        <div className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-low p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-1.5 text-title-md font-semibold text-on-surface">
              <Icon name="swap_horiz" className="text-primary" size={18} />
              站點互調登記
            </h3>
            <span className="text-label-md text-on-surface-variant">{alert.part_id} 各站現貨</span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low">
                  <th className="px-3 py-2 text-label-md font-medium text-on-surface-variant">站點</th>
                  <th className="px-3 py-2 text-label-md font-medium text-on-surface-variant">區域</th>
                  <th className="px-3 py-2 text-right text-label-md font-medium text-on-surface-variant">
                    現貨
                  </th>
                  <th className="px-3 py-2 text-label-md font-medium text-on-surface-variant">角色</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-body-sm">
                {alert.kiosk_stocks.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-3 text-on-surface-variant">
                      這款零件暫無站點現貨。
                    </td>
                  </tr>
                ) : (
                  [...alert.kiosk_stocks]
                    .sort((a, b) => stockRank(alert, a.location_id) - stockRank(alert, b.location_id))
                    .map((stock) => {
                    const requesting = stock.location_id === alert.kiosk_id;
                    const source = stock.location_id === alert.transfer_suggestion?.from_kiosk_id;
                    return (
                      <tr key={stock.location_id}>
                        <td className="px-3 py-2 font-medium text-on-surface">
                          {stock.location_id} {stock.name}
                        </td>
                        <td className="px-3 py-2 text-on-surface-variant">
                          {districtFor(kioskStock, stock.location_id)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-on-surface">
                          {stock.physical_qty}
                        </td>
                        <td className="px-3 py-2">
                          {requesting ? (
                            <span className="inline-flex rounded-full bg-surface-container-high px-2 py-0.5 text-label-sm text-on-secondary-fixed-variant">
                              申請站
                            </span>
                          ) : null}
                          {source ? (
                            <span className="inline-flex rounded-full bg-tertiary-fixed px-2 py-0.5 text-label-sm text-on-tertiary-fixed-variant">
                              建議來源
                            </span>
                          ) : null}
                          {!requesting && !source ? <span className="text-on-surface-variant">—</span> : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {alert.transfer_suggestion ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5">
              <p className="text-body-sm text-on-surface">
                建議由{" "}
                <strong className="text-primary">
                  {stockName(alert, alert.transfer_suggestion.from_kiosk_id)}
                </strong>{" "}
                調 <strong className="tabular-nums">{alert.transfer_suggestion.qty}</strong> 件到{" "}
                <strong className="text-primary">
                  {stockName(alert, alert.transfer_suggestion.to_kiosk_id)}
                </strong>
                （差額 {alert.recommendations.unfulfilled_gap}）。
              </p>
              <button
                type="button"
                onClick={adoptTransfer}
                className="h-8 shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-label-md text-on-surface hover:bg-surface-container-low"
              >
                採用建議調度
              </button>
            </div>
          ) : (
            <p className="text-body-sm text-on-surface-variant">
              未有建議調度。可自行填寫來源站、目的站同數量，批准時先送出。
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant" htmlFor={`from-${alert.request_id}`}>
                來源站
              </label>
              <select
                id={`from-${alert.request_id}`}
                className={fieldClass}
                value={fromId}
                onChange={(event) => setFromId(event.target.value)}
              >
                <option value="">選擇維修站</option>
                {choices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant" htmlFor={`to-${alert.request_id}`}>
                目的站
              </label>
              <select
                id={`to-${alert.request_id}`}
                className={fieldClass}
                value={toId}
                onChange={(event) => setToId(event.target.value)}
              >
                <option value="">選擇維修站</option>
                {choices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-label-md text-on-surface-variant" htmlFor={`transfer-${alert.request_id}`}>
                數量
              </label>
              <input
                id={`transfer-${alert.request_id}`}
                className={`${fieldClass} tabular-nums`}
                type="number"
                min={1}
                step={1}
                placeholder="由調度員填寫"
                value={transferQty}
                onChange={(event) => setTransferQty(event.target.value)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function OutboundCard({ row }: { row: OutboundRow }) {
  const { token } = useAuth();
  const ship = useMutation(api.dispatch.ship);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const short = row.central_physical < row.approved_qty;

  async function submitShip() {
    setError(null);
    setDone(null);
    if (!token) return;
    setPending(true);
    try {
      await ship({ token, request_id: row.request_id });
      setDone("已發出。中央倉現貨已減少，站點要點收後先入實倉。");
    } catch (caught) {
      setError(chineseMutationError(caught, "發出失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="space-y-3 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-title-md font-bold tracking-tight text-primary">{row.request_id}</span>
        <span className="text-label-md text-on-surface-variant">
          {row.kiosk_active ? "站點啟用" : "站點未啟用"}
        </span>
      </div>
      <p className="text-body-md font-medium text-on-surface">
        {row.kiosk_name} · <span className="font-mono text-primary">{row.part_id}</span> {row.part_name}
      </p>
      <p className="text-body-sm text-on-surface-variant">
        批准 <span className="font-semibold tabular-nums text-on-surface">{row.approved_qty}</span> 件（申請{" "}
        {row.requested_qty}）。中央倉現貨{" "}
        <span className="font-semibold tabular-nums text-on-surface">{row.central_physical}</span> 件。
      </p>
      {short ? <p className="text-body-sm text-error">中央倉現貨不足，補貨後才可以發出。</p> : null}
      {!row.kiosk_active ? (
        <p className="text-body-sm text-error">目的站未啟用。重新啟用之後可以發出。</p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() => void submitShip()}
        className="h-9 rounded-lg bg-primary-container px-4 text-label-lg text-on-primary hover:bg-secondary disabled:opacity-60"
      >
        {pending ? "發出中…" : "發出"}
      </button>
      {error ? <p className="text-body-sm text-error">{error}</p> : null}
      {done ? <p className="text-body-sm text-on-tertiary-fixed-variant">{done}</p> : null}
    </article>
  );
}
