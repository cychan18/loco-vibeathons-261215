"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../components/auth";

type Category = "standard" | "special_order";

const CATEGORY_LABEL: Record<Category, string> = {
  standard: "標準件",
  special_order: "特殊訂購",
};

const inputClass =
  "h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-700";
const primaryButtonClass =
  "inline-flex h-9 w-full items-center justify-center rounded-lg bg-blue-800 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60";

function messageOf(error: unknown): string {
  if (!(error instanceof Error) || !error.message) return "操作失敗";
  const lines = error.message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const last = lines.at(-1) ?? "操作失敗";
  return last.replace(/^Uncaught Error:\s*/i, "");
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-medium text-slate-600 ${className ?? ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function SupplierForm() {
  const { token } = useAuth();
  const createSupplier = useMutation(api.products.createSupplier);
  const [supplierId, setSupplierId] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("standard");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      const id = await createSupplier({
        token,
        supplier_id: supplierId,
        name,
        category,
      });
      setSupplierId("");
      setName("");
      setCategory("standard");
      setNotice(`已新增供應商 ${id}`);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-base font-semibold text-slate-900">新增供應商</h2>
      <form className="grid grid-cols-1 items-end gap-3 md:grid-cols-12" onSubmit={onSubmit}>
        <Field className="md:col-span-3" label="供應商編號">
          <input
            className={inputClass}
            onChange={(event) => setSupplierId(event.target.value)}
            placeholder="例如：SUP-C"
            required
            value={supplierId}
          />
        </Field>
        <Field className="md:col-span-4" label="供應商名稱">
          <input
            className={inputClass}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如：九龍零件批發"
            required
            value={name}
          />
        </Field>
        <Field className="md:col-span-3" label="分類">
          <select
            className={inputClass}
            onChange={(event) => setCategory(event.target.value as Category)}
            value={category}
          >
            <option value="standard">標準件</option>
            <option value="special_order">特殊訂購</option>
          </select>
        </Field>
        <div className="md:col-span-2">
          <button className={primaryButtonClass} disabled={pending} type="submit">
            新增供應商
          </button>
        </div>
      </form>
      {notice ? <p className="mt-2 text-sm text-emerald-700">{notice}</p> : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}

type PartRecord = {
  part_id: string;
  name: string;
  category: Category;
  lead_time_days: number;
  daily_demand: number;
  quotes: Array<{
    supplier_id: string;
    supplier_name: string;
    lead_time_days: number;
    moq: number;
    unit_price_hkd: number;
    is_preferred: boolean;
  }>;
};

type SupplierRecord = {
  supplier_id: string;
  name: string;
  category: Category;
};

function PartCard({ part, suppliers }: { part: PartRecord; suppliers: SupplierRecord[] }) {
  const { token } = useAuth();
  const updatePart = useMutation(api.products.updatePart);
  const upsertQuote = useMutation(api.products.upsertQuote);
  const deleteQuote = useMutation(api.products.deleteQuote);
  const [name, setName] = useState(part.name);
  const [category, setCategory] = useState<Category>(part.category);
  const [leadTime, setLeadTime] = useState(String(part.lead_time_days));
  const [demand, setDemand] = useState(String(part.daily_demand));
  const [supplierId, setSupplierId] = useState(suppliers[0]?.supplier_id ?? "");
  const [shipDays, setShipDays] = useState("");
  const [moq, setMoq] = useState("");
  const [price, setPrice] = useState("");
  const [preferred, setPreferred] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(part.name);
    setCategory(part.category);
    setLeadTime(String(part.lead_time_days));
    setDemand(String(part.daily_demand));
  }, [part.name, part.category, part.lead_time_days, part.daily_demand]);

  useEffect(() => {
    setSupplierId((current) => current || suppliers[0]?.supplier_id || "");
  }, [suppliers]);

  async function onSavePart(event: FormEvent) {
    event.preventDefault();
    const lead = Number(leadTime);
    const daily = Number(demand);
    if (!Number.isInteger(lead) || lead < 0) {
      setError("規劃交期必須是非負整數");
      return;
    }
    if (!Number.isFinite(daily) || daily < 0) {
      setError("日需求必須是非負數字");
      return;
    }
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await updatePart({
        token,
        part_id: part.part_id,
        name,
        category,
        lead_time_days: lead,
        daily_demand: daily,
      });
      setNotice("已儲存零件");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  async function onSaveQuote(event: FormEvent) {
    event.preventDefault();
    const lead = Number(shipDays);
    const minimum = Number(moq);
    const unitPrice = Number(price);
    if (!supplierId) {
      setError("請選擇供應商");
      return;
    }
    if (!Number.isInteger(lead) || lead < 0) {
      setError("發貨天數必須是非負整數");
      return;
    }
    if (!Number.isInteger(minimum) || minimum <= 0) {
      setError("MOQ 必須是正整數");
      return;
    }
    if (!Number.isInteger(unitPrice) || unitPrice < 0) {
      setError("港幣單價必須是非負整數");
      return;
    }
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await upsertQuote({
        token,
        part_id: part.part_id,
        supplier_id: supplierId,
        lead_time_days: lead,
        moq: minimum,
        unit_price_hkd: unitPrice,
        is_preferred: preferred,
      });
      setShipDays("");
      setMoq("");
      setPrice("");
      setPreferred(false);
      setNotice("已儲存報價");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  async function onDelete(quoteSupplierId: string) {
    setPending(true);
    setNotice(null);
    setError(null);
    try {
      if (!token) return;
      await deleteQuote({ token, part_id: part.part_id, supplier_id: quoteSupplierId });
      setNotice("已刪除報價");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setPending(false);
    }
  }

  function loadQuote(quote: PartRecord["quotes"][number]) {
    setSupplierId(quote.supplier_id);
    setShipDays(String(quote.lead_time_days));
    setMoq(String(quote.moq));
    setPrice(String(quote.unit_price_hkd));
    setPreferred(quote.is_preferred);
    setNotice(null);
    setError(null);
  }

  const quoteExists = part.quotes.some((quote) => quote.supplier_id === supplierId);

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="grid grid-cols-2 items-center gap-3 md:grid-cols-12">
          <div className="md:col-span-2">
            <div className="text-xs font-medium text-slate-500">零件編號</div>
            <div className="mt-0.5 font-semibold tabular-nums text-blue-800">{part.part_id}</div>
          </div>
          <div className="md:col-span-4">
            <div className="text-xs font-medium text-slate-500">名稱</div>
            <div className="mt-0.5 font-semibold text-slate-900">{part.name}</div>
          </div>
          <div className="md:col-span-2">
            <div className="text-xs font-medium text-slate-500">分類</div>
            <div
              className={`mt-0.5 text-sm font-medium ${part.category === "special_order" ? "text-amber-700" : "text-blue-800"}`}
            >
              {CATEGORY_LABEL[part.category]}
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="text-xs font-medium text-slate-500">規劃交期</div>
            <div className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {part.lead_time_days} 日
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="text-xs font-medium text-slate-500">日需求</div>
            <div className="mt-0.5 font-semibold tabular-nums text-slate-900">{part.daily_demand}</div>
          </div>
        </div>
      </div>
      <form className="border-b border-slate-200 px-4 py-3" onSubmit={onSavePart}>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
          <Field className="md:col-span-4" label="名稱">
            <input className={inputClass} onChange={(event) => setName(event.target.value)} value={name} />
          </Field>
          <Field className="md:col-span-2" label="分類">
            <select
              className={inputClass}
              onChange={(event) => setCategory(event.target.value as Category)}
              value={category}
            >
              <option value="standard">標準件</option>
              <option value="special_order">特殊訂購</option>
            </select>
          </Field>
          <Field className="md:col-span-2" label="規劃交期（日）">
            <input
              className={`${inputClass} tabular-nums`}
              min={0}
              onChange={(event) => setLeadTime(event.target.value)}
              step={1}
              type="number"
              value={leadTime}
            />
          </Field>
          <Field className="md:col-span-2" label="日需求">
            <input
              className={`${inputClass} tabular-nums`}
              min={0}
              onChange={(event) => setDemand(event.target.value)}
              step="any"
              type="number"
              value={demand}
            />
          </Field>
          <div className="md:col-span-2">
            <button className={primaryButtonClass} disabled={pending} type="submit">
              儲存零件
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          更改規劃交期會影響補貨計算。供應商發貨天數不會覆蓋這個數。
        </p>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="px-4 py-2">供應商</th>
              <th className="px-4 py-2">發貨天數</th>
              <th className="px-4 py-2">MOQ</th>
              <th className="px-4 py-2">單價</th>
              <th className="px-4 py-2">是否首選</th>
              <th className="px-4 py-2 text-right">動作</th>
            </tr>
          </thead>
          <tbody>
            {part.quotes.length === 0 ? (
              <tr>
                <td className="px-4 py-3 text-slate-500" colSpan={6}>
                  尚未有報價
                </td>
              </tr>
            ) : (
              part.quotes.map((quote) => (
                <tr className="border-b border-slate-200" key={quote.supplier_id}>
                  <td className="px-4 py-2 font-medium text-slate-900">
                    {quote.supplier_name} {quote.supplier_id}
                  </td>
                  <td className="px-4 py-2 tabular-nums">{quote.lead_time_days} 日</td>
                  <td className="px-4 py-2 tabular-nums">{quote.moq}</td>
                  <td className="px-4 py-2 tabular-nums">{quote.unit_price_hkd} 元</td>
                  <td className="px-4 py-2">
                    {quote.is_preferred ? (
                      <span className="text-emerald-700">首選</span>
                    ) : (
                      <span className="text-slate-500">非首選</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <button
                      className="mr-2 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-900 hover:bg-slate-50"
                      onClick={() => loadQuote(quote)}
                      type="button"
                    >
                      修改
                    </button>
                    <button
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-60"
                      disabled={pending}
                      onClick={() => onDelete(quote.supplier_id)}
                      type="button"
                    >
                      刪除
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <form className="border-t border-slate-200 bg-slate-50 px-4 py-3" onSubmit={onSaveQuote}>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
          <Field className="md:col-span-3" label="供應商">
            <select
              className={inputClass}
              onChange={(event) => setSupplierId(event.target.value)}
              value={supplierId}
            >
              {suppliers.map((supplier) => (
                <option key={supplier.supplier_id} value={supplier.supplier_id}>
                  {supplier.name} {supplier.supplier_id}
                </option>
              ))}
            </select>
          </Field>
          <Field className="md:col-span-2" label="發貨天數">
            <input
              className={`${inputClass} tabular-nums`}
              min={0}
              onChange={(event) => setShipDays(event.target.value)}
              step={1}
              type="number"
              value={shipDays}
            />
          </Field>
          <Field className="md:col-span-2" label="MOQ">
            <input
              className={`${inputClass} tabular-nums`}
              min={1}
              onChange={(event) => setMoq(event.target.value)}
              step={1}
              type="number"
              value={moq}
            />
          </Field>
          <Field className="md:col-span-2" label="單價（港幣元）">
            <input
              className={`${inputClass} tabular-nums`}
              min={0}
              onChange={(event) => setPrice(event.target.value)}
              step={1}
              type="number"
              value={price}
            />
          </Field>
          <label className="flex h-9 items-center gap-2 text-xs font-medium text-slate-900 md:col-span-1">
            <input
              checked={preferred}
              className="size-4"
              onChange={(event) => setPreferred(event.target.checked)}
              type="checkbox"
            />
            <span>設為首選</span>
          </label>
          <div className="md:col-span-2">
            <button className={primaryButtonClass} disabled={pending} type="submit">
              {quoteExists ? "儲存報價" : "新增報價"}
            </button>
          </div>
        </div>
      </form>
      {notice ? <p className="px-4 pb-3 text-sm text-emerald-700">{notice}</p> : null}
      {error ? <p className="px-4 pb-3 text-sm text-red-700">{error}</p> : null}
    </article>
  );
}

export default function ProductsPage() {
  const { token } = useAuth();
  const data = useQuery(api.products.list, token ? { token } : "skip");

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-5 px-6 py-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900">商品清單</h1>
        <p className="max-w-5xl text-sm leading-relaxed text-slate-600">
          一款零件可以有多間供應商。規劃交期在零件上，用來計算安全存量、再訂購點和建議補貨量。更改規劃交期會影響補貨計算。供應商發貨天數只是報價資料，不會覆蓋零件的規劃交期。最低訂購量只作主檔，不會當成開單下限。單價以港幣元計。
        </p>
      </section>
      <SupplierForm />
      {data === undefined ? (
        <p className="text-sm text-slate-600">載入中</p>
      ) : (
        <section aria-label="零件與供應商報價清單" className="space-y-5">
          {data.parts.map((part) => (
            <PartCard key={part.part_id} part={part} suppliers={data.suppliers} />
          ))}
        </section>
      )}
    </main>
  );
}
