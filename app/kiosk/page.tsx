"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Icon } from "../components/Icon";
import { chineseMutationError } from "../components/format";
import type { RadarItem } from "../components/types";

const SHA_TIN = "KIOSK-ST01";
const CENTRAL = "WH-CENTRAL";
const REPAIRED_BIKE = "REPAIRED_BIKE";
const STAFF_ID = "李師傅";
const HINT_BEFORE_SELECTION =
  "沙田站實倉 7 件。維修核銷減本站；到貨點收由中央倉調入。";

type KioskAction = "repair" | "receive" | "request";

const ACTIONS: { id: KioskAction; label: string }[] = [
  { id: "repair", label: "維修核銷" },
  { id: "receive", label: "到貨點收" },
  { id: "request", label: "申請補貨" },
];

function shaTinQty(
  rows: { location_id: string; part_id: string; physical_qty: number }[] | undefined,
  partId: string,
): number | null {
  if (rows === undefined) return null;
  const row = rows.find((item) => item.location_id === SHA_TIN && item.part_id === partId);
  return row?.physical_qty ?? 0;
}

export default function KioskPage() {
  const radar = useQuery(api.inventory.radar, {});
  const kioskStock = useQuery(api.inventory.kioskStock, {});
  const transact = useMutation(api.inventory.transact);
  const createRequest = useMutation(api.requests.create);

  const [query, setQuery] = useState("");
  const [partId, setPartId] = useState<string | null>(null);
  const [action, setAction] = useState<KioskAction | null>(null);
  const [qtyText, setQtyText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const parts = radar?.items ?? [];
  const selected = parts.find((item) => item.part_id === partId) ?? null;
  const needle = query.trim().toLowerCase();
  const visibleParts = parts.filter((item) => {
    if (!needle) return true;
    return `${item.part_id} ${item.name}`.toLowerCase().includes(needle);
  });
  const liveQty = selected ? shaTinQty(kioskStock, selected.part_id) : null;
  const hint = !selected
    ? HINT_BEFORE_SELECTION
    : liveQty === null
      ? "沙田站實倉 … 件。維修核銷減本站；到貨點收由中央倉調入。"
      : `沙田站實倉 ${liveQty} 件。維修核銷減本站；到貨點收由中央倉調入。`;
  const step = !selected ? 1 : !action ? 2 : 3;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setDone(null);
    if (!selected) {
      setError("請先選擇零件。");
      return;
    }
    if (!action) {
      setError("請先選擇動作。");
      return;
    }
    const qty = Number(qtyText);
    if (qtyText.trim() === "" || !Number.isInteger(qty) || qty <= 0) {
      setError("請輸入大於 0 的整數。");
      return;
    }
    if (action === "repair" && liveQty !== null && qty > liveQty) {
      setError(`沙田站實倉只有 ${liveQty} 件，不能核銷更多。`);
      return;
    }

    setPending(true);
    try {
      if (action === "repair") {
        await transact({
          part_id: selected.part_id,
          from_location_id: SHA_TIN,
          to_location_id: REPAIRED_BIKE,
          tx_type: "repair_consumed",
          qty,
          staff_id: STAFF_ID,
          notes: "沙田站維修核銷",
        });
        setDone(`已登記維修核銷：${selected.part_id} ${qty} 件。沙田站實倉會減少。`);
      } else if (action === "receive") {
        await transact({
          part_id: selected.part_id,
          from_location_id: CENTRAL,
          to_location_id: SHA_TIN,
          tx_type: "transfer",
          qty,
          staff_id: STAFF_ID,
          notes: "沙田站到貨點收",
        });
        setDone(`已登記到貨點收：${selected.part_id} ${qty} 件，由中央倉調入沙田站。`);
      } else {
        await createRequest({
          kiosk_id: SHA_TIN,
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
          : action === "receive"
            ? "到貨點收失敗，請再試一次。"
            : "申請補貨失敗，請再試一次。";
      setError(chineseMutationError(caught, fallback));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md space-y-4 px-4 py-5">
      <section className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <div>
          <h1 className="text-headline-lg font-bold text-on-surface">站點登記</h1>
          <p className="mt-0.5 text-body-sm text-on-surface-variant">沙田站 Kiosk #01 · {STAFF_ID}</p>
          <p className="text-label-sm text-on-surface-variant">{SHA_TIN}</p>
        </div>
        <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">
          <Icon name="pedal_bike" />
        </div>
      </section>

      <section aria-label="登記步驟" className="grid grid-cols-3 gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-2">
        <StepMark n={1} label="選零件" active={step === 1} done={step > 1} />
        <StepMark n={2} label="選動作" active={step === 2} done={step > 2} />
        <StepMark n={3} label="輸入數量" active={step === 3} done={false} />
      </section>

      <section className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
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
                onHand={shaTinQty(kioskStock, item.part_id)}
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
      </section>

      <section className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-headline-sm font-semibold text-on-surface">輸入數量</h2>
          <span className="text-label-sm text-on-surface-variant">步驟 3 / 3</span>
        </div>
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
            disabled={pending}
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
      </section>
    </main>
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
