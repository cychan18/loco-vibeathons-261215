"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { kioskStorageKey } from "@/src/access/rules";
import { useAuth } from "../components/auth";
import { Icon } from "../components/Icon";
import { chineseMutationError } from "../components/format";
import type { InboundRow, RadarItem } from "../components/types";

const REPAIRED_BIKE = "REPAIRED_BIKE";

type KioskAction = "repair" | "receive" | "request";

const ACTIONS: { id: KioskAction; label: string }[] = [
  { id: "repair", label: "維修核銷" },
  { id: "receive", label: "到貨點收" },
  { id: "request", label: "申請補貨" },
];

function kioskQty(
  rows: { location_id: string; part_id: string; physical_qty: number }[] | undefined,
  locationId: string | null,
  partId: string,
): number | null {
  if (rows === undefined || !locationId) return null;
  const row = rows.find((item) => item.location_id === locationId && item.part_id === partId);
  return row?.physical_qty ?? 0;
}

export default function KioskPage() {
  const { token, user } = useAuth();
  const radar = useQuery(api.inventory.radar, token ? { token } : "skip");
  const kioskStock = useQuery(api.inventory.kioskStock, token ? { token } : "skip");
  const picker = useQuery(api.sites.picker, token ? { token } : "skip");
  const transact = useMutation(api.inventory.transact);
  const createRequest = useMutation(api.requests.create);
  const receiveShipment = useMutation(api.dispatch.receive);
  const hydratedFor = useRef<string | null>(null);

  const [kioskId, setKioskId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [partId, setPartId] = useState<string | null>(null);
  const [action, setAction] = useState<KioskAction | null>(null);
  const [qtyText, setQtyText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const inbound = useQuery(
    api.dispatch.inbound,
    token && kioskId ? { token, kiosk_id: kioskId } : "skip",
  );

  useEffect(() => {
    if (!user || picker === undefined || hydratedFor.current === user.username) return;
    hydratedFor.current = user.username;
    const saved = window.localStorage.getItem(kioskStorageKey(user.username));
    setKioskId(saved && picker.some((site) => site.location_id === saved) ? saved : null);
  }, [user, picker]);

  useEffect(() => {
    if (!user || picker === undefined || hydratedFor.current !== user.username) return;
    if (kioskId && !picker.some((site) => site.location_id === kioskId)) setKioskId(null);
  }, [user, picker, kioskId]);

  function chooseKiosk(nextId: string) {
    const value = nextId || null;
    setKioskId(value);
    setError(null);
    setDone(null);
    if (user && value) window.localStorage.setItem(kioskStorageKey(user.username), value);
  }

  const parts = radar?.items ?? [];
  const selected = parts.find((item) => item.part_id === partId) ?? null;
  const needle = query.trim().toLowerCase();
  const visibleParts = parts.filter((item) => {
    if (!needle) return true;
    return `${item.part_id} ${item.name}`.toLowerCase().includes(needle);
  });
  const selectedKiosk = picker?.find((site) => site.location_id === kioskId) ?? null;
  const kioskName = selectedKiosk?.name ?? "未選擇站點";
  const liveQty = selected ? kioskQty(kioskStock, kioskId, selected.part_id) : null;
  const hint = !kioskId
    ? "請先選擇站點。維修核銷減本站；到貨點收確認已發出的申請。"
    : !selected
      ? `${kioskName}。維修核銷減本站；到貨點收確認已發出的申請。`
      : liveQty === null
        ? `${kioskName}實倉 … 件。維修核銷減本站；到貨點收確認已發出的申請。`
        : `${kioskName}實倉 ${liveQty} 件。維修核銷減本站；到貨點收確認已發出的申請。`;
  const step = action === "receive" ? 3 : !selected ? 1 : !action ? 2 : 3;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setDone(null);
    if (!token || !user) return;
    if (!kioskId || !selectedKiosk) {
      setError("請先選擇站點。");
      return;
    }
    if (!selected) {
      setError("請先選擇零件。");
      return;
    }
    if (!action || action === "receive") {
      setError("請先選擇動作。");
      return;
    }
    const qty = Number(qtyText);
    if (qtyText.trim() === "" || !Number.isInteger(qty) || qty <= 0) {
      setError("請輸入大於 0 的整數。");
      return;
    }
    if (action === "repair" && liveQty !== null && qty > liveQty) {
      setError(`${kioskName}實倉只有 ${liveQty} 件，不能核銷更多。`);
      return;
    }

    setPending(true);
    try {
      if (action === "repair") {
        await transact({
          token,
          part_id: selected.part_id,
          from_location_id: kioskId,
          to_location_id: REPAIRED_BIKE,
          tx_type: "repair_consumed",
          qty,
          notes: `${kioskName}維修核銷`,
        });
        setDone(`已登記維修核銷：${selected.part_id} ${qty} 件。${kioskName}實倉會減少。`);
      } else {
        await createRequest({
          token,
          kiosk_id: kioskId,
          part_id: selected.part_id,
          requested_qty: qty,
          kiosk_daily_avg: selected.daily_demand,
        });
        setDone(`已提交補貨申請：${selected.part_id} ${qty} 件。`);
      }
      setQtyText("");
    } catch (caught) {
      const fallback =
        action === "repair"
          ? "維修核銷失敗，請再試一次。"
          : "申請補貨失敗，請再試一次。";
      setError(chineseMutationError(caught, fallback));
    } finally {
      setPending(false);
    }
  }

  async function confirmReceipt(requestId: string) {
    setError(null);
    setDone(null);
    if (!token || !kioskId) {
      setError("請先選擇站點。");
      return;
    }
    const row = inbound?.find((item) => item.request_id === requestId);
    setPending(true);
    try {
      await receiveShipment({ token, request_id: requestId, kiosk_id: kioskId });
      const label = row ? `${row.part_id} ${row.qty} 件` : requestId;
      setDone(`已點收：${label}。${kioskName}實倉會增加。`);
    } catch (caught) {
      setError(chineseMutationError(caught, "點收失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md space-y-4 px-4 py-5">
      <section className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <div>
          <h1 className="text-headline-lg font-bold text-on-surface">站點登記</h1>
          <p className="mt-0.5 text-body-sm text-on-surface-variant">
            {kioskName} · {user?.display_name ?? ""}
          </p>
          <p className="text-label-sm text-on-surface-variant">{kioskId ?? "未選擇"}</p>
        </div>
        <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">
          <Icon name="pedal_bike" />
        </div>
      </section>

      <section aria-label="登記步驟" className="grid grid-cols-3 gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-2">
        <StepMark n={1} label="選零件" active={action !== "receive" && step === 1} done={action !== "receive" && step > 1} />
        <StepMark n={2} label="選動作" active={action !== "receive" && step === 2} done={action === "receive" || step > 2} />
        <StepMark n={3} label={action === "receive" ? "確認點收" : "輸入數量"} active={step === 3} done={false} />
      </section>

      <section className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <label className="block space-y-1 text-label-md text-on-surface-variant">
          <span>站點</span>
          <select
            aria-label="站點"
            className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            onChange={(event) => chooseKiosk(event.target.value)}
            value={kioskId ?? ""}
          >
            <option value="">請選擇站點</option>
            {(picker ?? []).map((site) => (
              <option key={site.location_id} value={site.location_id}>
                {site.location_id} {site.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between">
          <h2 className="text-headline-sm font-semibold text-on-surface">選擇或掃描零件</h2>
          <span className="text-label-sm text-on-surface-variant">步驟 1 / 3</span>
        </div>
        <div className="relative">
          <Icon
            name="search"
            className="absolute top-1/2 left-3 -translate-y-1/2 text-on-surface-variant"
            size={20}
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest pr-3 pl-10 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            placeholder="零件編號或名稱"
            type="text"
            aria-label="零件編號或名稱"
          />
        </div>
        <div role="radiogroup" aria-label="零件清單" className="space-y-2">
          {radar === undefined ? (
            <p className="py-6 text-body-sm text-on-surface-variant">正在載入零件。</p>
          ) : visibleParts.length === 0 ? (
            <p className="py-6 text-body-sm text-on-surface-variant">沒有符合的零件。</p>
          ) : (
            visibleParts.map((item) => (
              <PartOption
                key={item.part_id}
                item={item}
                selected={item.part_id === partId}
                onHand={kioskQty(kioskStock, kioskId, item.part_id)}
                onSelect={() => {
                  setPartId(item.part_id);
                  setError(null);
                  setDone(null);
                }}
              />
            ))
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-headline-sm font-semibold text-on-surface">選擇動作</h2>
          <span className="text-label-sm text-on-surface-variant">步驟 2 / 3</span>
        </div>
        <div role="radiogroup" aria-label="登記動作" className="space-y-2">
          {ACTIONS.map((item) => {
            const checked = action === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => {
                  setAction(item.id);
                  setError(null);
                  setDone(null);
                }}
                className={
                  checked
                    ? "flex w-full items-center justify-between rounded-lg border-2 border-primary bg-surface-container-low p-3 text-left"
                    : "flex w-full items-center justify-between rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-left hover:bg-surface-container-low"
                }
              >
                <span className="text-title-md font-semibold text-on-surface">{item.label}</span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                    checked ? "border-primary" : "border-outline-variant"
                  }`}
                >
                  {checked ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        {action === "request" && selected ? (
          <p className="text-body-sm text-on-surface-variant">
            申請補貨使用全網日需求 {selected.daily_demand} 作為站點日均，不用另外輸入。
          </p>
        ) : null}
        {action === "receive" ? (
          <p className="text-body-sm text-on-surface-variant">到貨點收只確認這個站已發出、尚未入帳的申請。</p>
        ) : null}
      </section>

      <section className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-headline-sm font-semibold text-on-surface">
            {action === "receive" ? "確認點收" : "輸入數量"}
          </h2>
          <span className="text-label-sm text-on-surface-variant">步驟 3 / 3</span>
        </div>
        {action === "receive" ? (
          <ReceiptList
            kioskId={kioskId}
            kioskName={kioskName}
            rows={inbound}
            pending={pending}
            error={error}
            done={done}
            onReceive={(requestId) => void confirmReceipt(requestId)}
          />
        ) : (
        <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
          <div>
            <label className="sr-only" htmlFor="kiosk-qty">
              件數
            </label>
            <input
              id="kiosk-qty"
              value={qtyText}
              onChange={(event) => setQtyText(event.target.value)}
              className="h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-kpi-value font-bold tabular-nums text-on-surface placeholder:text-body-md placeholder:font-normal placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="件數"
              type="number"
            />
          </div>
          <button
            type="submit"
            disabled={pending || !kioskId}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-primary-container text-title-md font-semibold text-on-primary hover:bg-secondary disabled:opacity-60"
          >
            {pending ? "送出中…" : "送出"}
          </button>
          <p className="text-body-sm text-on-surface-variant">{hint}</p>
          {error ? <p className="text-body-sm text-error">{error}</p> : null}
          {done ? (
            <p className="rounded-lg bg-tertiary-fixed p-3 text-label-md text-on-tertiary-fixed">{done}</p>
          ) : null}
        </form>
        )}
      </section>
    </main>
  );
}

function ReceiptList({
  kioskId,
  kioskName,
  rows,
  pending,
  error,
  done,
  onReceive,
}: {
  kioskId: string | null;
  kioskName: string;
  rows: InboundRow[] | undefined;
  pending: boolean;
  error: string | null;
  done: string | null;
  onReceive: (requestId: string) => void;
}) {
  return (
    <div className="space-y-3">
      {!kioskId ? (
        <p className="text-body-sm text-on-surface-variant">請先選擇站點。</p>
      ) : rows === undefined ? (
        <p className="text-body-sm text-on-surface-variant">正在載入待點收紀錄。</p>
      ) : rows.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">{kioskName}沒有待點收的發出紀錄。</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.request_id}
              className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant p-3"
            >
              <span className="min-w-0">
                <span className="block font-mono text-label-md font-bold text-primary">{row.request_id}</span>
                <span className="block truncate text-title-md font-semibold text-on-surface">
                  {row.part_id} {row.part_name}
                </span>
                <span className="block text-body-sm tabular-nums text-on-surface-variant">{row.qty} 件</span>
              </span>
              <button
                type="button"
                disabled={pending}
                onClick={() => onReceive(row.request_id)}
                className="h-9 shrink-0 rounded-lg bg-primary-container px-3 text-label-lg text-on-primary hover:bg-secondary disabled:opacity-60"
              >
                點收
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-body-sm text-error">{error}</p> : null}
      {done ? <p className="rounded-lg bg-tertiary-fixed p-3 text-label-md text-on-tertiary-fixed">{done}</p> : null}
    </div>
  );
}

function StepMark({
  n,
  label,
  active,
  done,
}: {
  n: number;
  label: string;
  active: boolean;
  done: boolean;
}) {
  const highlighted = active || done;
  return (
    <div
      className={
        highlighted
          ? "flex items-center justify-center gap-1.5 rounded-lg bg-primary-fixed px-2 py-2 text-label-md font-bold text-primary"
          : "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-label-md text-on-surface-variant"
      }
    >
      <span
        className={
          highlighted
            ? "flex h-5 w-5 items-center justify-center rounded-full bg-primary-container text-label-sm text-on-primary"
            : "flex h-5 w-5 items-center justify-center rounded-full bg-surface-container text-label-sm text-on-surface-variant"
        }
      >
        {n}
      </span>
      <span>{label}</span>
    </div>
  );
}

function PartOption({
  item,
  selected,
  onHand,
  onSelect,
}: {
  item: RadarItem;
  selected: boolean;
  onHand: number | null;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={
        selected
          ? "flex w-full items-center justify-between rounded-lg border-2 border-primary bg-surface-container-low p-3 text-left"
          : "flex w-full items-center justify-between rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-left hover:bg-surface-container-low"
      }
    >
      <span className="min-w-0 pr-3">
        <span className={`block text-label-md font-bold tabular-nums ${selected ? "text-primary" : "text-on-surface-variant"}`}>
          {item.part_id}
        </span>
        <span className="block truncate text-title-md font-semibold text-on-surface">{item.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2.5">
        <span className="rounded-full border border-outline-variant bg-surface-container-lowest px-2 py-0.5 text-label-md tabular-nums text-on-surface">
          實倉 {onHand === null ? "…" : onHand}
        </span>
        <Icon name={selected ? "check_circle" : "radio_button_unchecked"} className={selected ? "text-primary" : "text-outline-variant"} />
      </span>
    </button>
  );
}
