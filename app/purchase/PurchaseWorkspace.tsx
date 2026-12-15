"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../components/auth";

const inputClass =
  "h-8 w-24 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums text-slate-900 outline-none focus:border-blue-700";
const primaryButtonClass =
  "rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60";
const secondaryButtonClass =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 hover:bg-slate-50 disabled:opacity-60";

const STATUS_LABEL = {
  draft: "草稿",
  sent: "已發出",
  partial: "部分收貨",
  received: "已收貨",
  cancelled: "已取消",
} as const;

const STATUS_RANK = {
  CRITICAL_RISK: 0,
  WARNING_REORDER: 1,
  HEALTHY: 2,
} as const;

function messageOf(error: unknown): string {
  if (!(error instanceof Error) || !error.message) return "操作失敗";
  const lines = error.message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const last = lines.at(-1) ?? "操作失敗";
  return last.replace(/^Uncaught Error:\s*/i, "");
}

function parsePositiveInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const qty = Number(value);
  if (!Number.isInteger(qty) || qty <= 0) return null;
  return qty;
}

function statusClass(status: keyof typeof STATUS_LABEL): string {
  if (status === "received") return "text-emerald-700";
  if (status === "partial") return "text-amber-700";
  if (status === "cancelled") return "text-red-700";
  return "text-slate-700";
}

type RadarItem = {
  part_id: string;
  name: string;
  lead_time_days: number;
  days_of_cover: number;
  reorder_overdue: boolean;
  status: keyof typeof STATUS_RANK;
  suggested_reorder_qty: number;
};

function ReorderRow({ item, highlighted }: { item: RadarItem; highlighted: boolean }) {
  const { token } = useAuth();
  const createOrder = useMutation(api.purchaseOrders.create);
  const [qty, setQty] = useState(String(item.suggested_reorder_qty));
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQty(String(item.suggested_reorder_qty));
  }, [item.part_id, item.suggested_reorder_qty]);

  async function onCreate() {
    const orderedQty = parsePositiveInt(qty);
    if (orderedQty === null) {
      setError("訂購數量必須是正整數");
      setNotice(null);
      return;
    }
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      const poId = await createOrder({ token, part_id: item.part_id, ordered_qty: orderedQty });
      setNotice(`已開立草稿 ${poId}`);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <tr
      className={`scroll-mt-20 border-t border-slate-200 ${highlighted ? "bg-amber-50 ring-2 ring-inset ring-amber-500" : ""}`}
      id={`purchase-part-${item.part_id}`}
    >
      <td className="px-3 py-2 font-semibold text-slate-900">
        {item.part_id} {item.name}
        {notice ? <div className="font-normal text-emerald-700">{notice}</div> : null}
        {error ? <div className="font-normal text-red-700">{error}</div> : null}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{item.suggested_reorder_qty}</td>
      <td className="px-3 py-2 text-right">
        <input
          className={inputClass}
          min={1}
          onChange={(event) => setQty(event.target.value)}
          type="number"
          value={qty}
        />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{item.days_of_cover.toFixed(4)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{item.lead_time_days}</td>
      <td className="px-3 py-2 text-center">
        {item.reorder_overdue ? (
          <span className="text-red-700">採購逾期</span>
        ) : (
          <span className="text-slate-500">—</span>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        <button className={primaryButtonClass} disabled={pending} onClick={onCreate} type="button">
          開立草稿
        </button>
      </td>
    </tr>
  );
}

type PurchaseOrder = {
  po_id: string;
  supplier_name: string;
  part_id: string;
  part_name: string;
  ordered_qty: number;
  received_qty: number;
  outstanding_qty: number;
  status: keyof typeof STATUS_LABEL;
  expected_on: string;
};

function DraftOrderRow({ order }: { order: PurchaseOrder }) {
  const { token } = useAuth();
  const updateQty = useMutation(api.purchaseOrders.updateQty);
  const send = useMutation(api.purchaseOrders.send);
  const [qty, setQty] = useState(String(order.ordered_qty));
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQty(String(order.ordered_qty));
  }, [order.po_id, order.ordered_qty]);

  async function onSave() {
    const orderedQty = parsePositiveInt(qty);
    if (orderedQty === null) {
      setError("訂購數量必須是正整數");
      setNotice(null);
      return;
    }
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await updateQty({ token, po_id: order.po_id, ordered_qty: orderedQty });
      setNotice("已儲存");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  async function onSend() {
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await send({ token, po_id: order.po_id });
      setNotice("已發出");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <tr className="border-t border-slate-200">
      <td className="px-3 py-2 font-semibold tabular-nums text-slate-900">{order.po_id}</td>
      <td className="px-3 py-2">
        {order.part_id} {order.part_name}
        {notice ? <div className="text-emerald-700">{notice}</div> : null}
        {error ? <div className="text-red-700">{error}</div> : null}
      </td>
      <td className="px-3 py-2 text-slate-600">{order.supplier_name}</td>
      <td className="px-3 py-2 text-right">
        <div className="inline-flex items-center justify-end gap-1.5">
          <input
            className={inputClass}
            min={1}
            onChange={(event) => setQty(event.target.value)}
            type="number"
            value={qty}
          />
          <button className={secondaryButtonClass} disabled={pending} onClick={onSave} type="button">
            儲存
          </button>
        </div>
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{order.received_qty}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.outstanding_qty}</td>
      <td className="px-3 py-2 text-center tabular-nums">{order.expected_on}</td>
      <td className={`px-3 py-2 text-center ${statusClass(order.status)}`}>{STATUS_LABEL[order.status]}</td>
      <td className="px-3 py-2 text-right">
        <button className={primaryButtonClass} disabled={pending} onClick={onSend} type="button">
          發出
        </button>
      </td>
    </tr>
  );
}

function ReceiveOrderRow({ order }: { order: PurchaseOrder }) {
  const { token } = useAuth();
  const receive = useMutation(api.purchaseOrders.receive);
  const [qty, setQty] = useState(String(order.outstanding_qty));
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQty(String(order.outstanding_qty));
  }, [order.po_id, order.outstanding_qty]);

  async function onReceive() {
    const receiveQty = parsePositiveInt(qty);
    if (receiveQty === null) {
      setError("收貨數量必須是正整數");
      setNotice(null);
      return;
    }
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await receive({ token, po_id: order.po_id, qty: receiveQty });
      setNotice("已收貨");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <tr className="border-t border-slate-200">
      <td className="px-3 py-2 font-semibold tabular-nums text-slate-900">{order.po_id}</td>
      <td className="px-3 py-2">
        {order.part_id} {order.part_name}
        {notice ? <div className="text-emerald-700">{notice}</div> : null}
        {error ? <div className="text-red-700">{error}</div> : null}
      </td>
      <td className="px-3 py-2 text-slate-600">{order.supplier_name}</td>
      <td className="px-3 py-2 text-right font-semibold tabular-nums">{order.ordered_qty}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.received_qty}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.outstanding_qty}</td>
      <td className="px-3 py-2 text-center tabular-nums">{order.expected_on}</td>
      <td className={`px-3 py-2 text-center ${statusClass(order.status)}`}>{STATUS_LABEL[order.status]}</td>
      <td className="px-3 py-2 text-right">
        <div className="inline-flex items-center justify-end gap-1.5">
          <input
            className={inputClass}
            max={order.outstanding_qty}
            min={1}
            onChange={(event) => setQty(event.target.value)}
            type="number"
            value={qty}
          />
          <button className={primaryButtonClass} disabled={pending} onClick={onReceive} type="button">
            收貨對單
          </button>
        </div>
      </td>
    </tr>
  );
}

function ClosedOrderRow({ order }: { order: PurchaseOrder }) {
  return (
    <tr className="border-t border-slate-200">
      <td className="px-3 py-2 font-semibold tabular-nums text-slate-900">{order.po_id}</td>
      <td className="px-3 py-2">
        {order.part_id} {order.part_name}
      </td>
      <td className="px-3 py-2 text-slate-600">{order.supplier_name}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.ordered_qty}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.received_qty}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.outstanding_qty}</td>
      <td className="px-3 py-2 text-center tabular-nums">{order.expected_on}</td>
      <td className={`px-3 py-2 text-center ${statusClass(order.status)}`}>{STATUS_LABEL[order.status]}</td>
      <td className="px-3 py-2 text-right text-slate-500">—</td>
    </tr>
  );
}

export function PurchaseWorkspace() {
  const params = useSearchParams();
  const focusPart = params.get("part");
  const { token } = useAuth();
  const radar = useQuery(api.inventory.radar, token ? { token } : "skip");
  const orders = useQuery(api.purchaseOrders.list, token ? { token } : "skip");
  const scrolled = useRef(false);

  const rows = [...(radar?.items ?? [])]
    .filter((item) => item.status !== "HEALTHY")
    .sort((a, b) => {
      const byOverdue = Number(b.reorder_overdue) - Number(a.reorder_overdue);
      if (byOverdue !== 0) return byOverdue;
      const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (byStatus !== 0) return byStatus;
      return a.part_id.localeCompare(b.part_id);
    });
  const overdueCount = rows.filter((item) => item.reorder_overdue).length;

  useEffect(() => {
    if (!focusPart || scrolled.current || radar === undefined) return;
    const node = document.getElementById(`purchase-part-${focusPart}`);
    if (!node) return;
    node.scrollIntoView({ block: "center" });
    scrolled.current = true;
  }, [focusPart, radar]);

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-6 md:px-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-4 flex flex-col justify-between gap-2 md:flex-row md:items-center">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">開採購單</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              只列實質可用不大於再訂購點的零件。調度頁的庫存列會跳到對應的一行。
            </p>
          </div>
          {radar ? (
            <span className="text-sm text-red-700">{overdueCount} 項採購逾期</span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-3 py-2">零件</th>
                <th className="px-3 py-2 text-right">建議補貨</th>
                <th className="px-3 py-2 text-right">訂購數量</th>
                <th className="px-3 py-2 text-right">覆蓋天數</th>
                <th className="px-3 py-2 text-right">交期（日）</th>
                <th className="px-3 py-2 text-center">標記</th>
                <th className="px-3 py-2 text-right">採購單</th>
              </tr>
            </thead>
            <tbody>
              {radar === undefined ? (
                <tr>
                  <td className="px-3 py-3 text-slate-600" colSpan={7}>
                    載入中
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <ReorderRow
                    highlighted={focusPart === item.part_id}
                    item={item}
                    key={item.part_id}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-semibold text-slate-900">採購單與收貨對單</h2>
        <p className="mt-1 text-sm text-slate-600">
          草稿不改庫存，訂購數量可以改，儲存不會動庫存或在途。發出後按訂購數量增加在途，已發出的單只顯示數量。收貨把同等數量由在途轉成現貨，並寫一筆到貨流水。標準件對供應商
          A，特殊訂購件對歐洲零件廠。
        </p>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">採購單列表</h2>
          <span className="text-xs tabular-nums text-slate-500">
            {orders ? `共 ${orders.length} 筆採購單` : "載入中"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-3 py-2">採購單</th>
                <th className="px-3 py-2">零件</th>
                <th className="px-3 py-2">供應商</th>
                <th className="px-3 py-2 text-right">訂購</th>
                <th className="px-3 py-2 text-right">已收</th>
                <th className="px-3 py-2 text-right">未收</th>
                <th className="px-3 py-2 text-center">預計到貨</th>
                <th className="px-3 py-2 text-center">狀態</th>
                <th className="px-3 py-2 text-right">動作</th>
              </tr>
            </thead>
            <tbody>
              {orders === undefined ? (
                <tr>
                  <td className="px-3 py-3 text-slate-600" colSpan={9}>
                    載入中
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  if (order.status === "draft") return <DraftOrderRow key={order.po_id} order={order} />;
                  if (order.status === "sent" || order.status === "partial") {
                    return <ReceiveOrderRow key={order.po_id} order={order} />;
                  }
                  return <ClosedOrderRow key={order.po_id} order={order} />;
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
