"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../../components/auth";
import { chineseMutationError } from "../../components/format";

const inputClass =
  "h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

export default function SiteDetailPage() {
  const params = useParams<{ locationId: string }>();
  const locationId = decodeURIComponent(params.locationId ?? "");
  const router = useRouter();
  const { token } = useAuth();
  const site = useQuery(api.sites.get, token ? { token, location_id: locationId } : "skip");
  const updateSite = useMutation(api.sites.update);
  const removeSite = useMutation(api.sites.remove);
  const [name, setName] = useState("");
  const [district, setDistrict] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const hydratedId = useRef<string | null>(null);

  useEffect(() => {
    if (!site || hydratedId.current === site.location_id) return;
    hydratedId.current = site.location_id;
    setName(site.name);
    setDistrict(site.district);
    setStatus(site.status === "inactive" ? "inactive" : "active");
  }, [site]);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setPending(true);
    setError(null);
    setDone(null);
    try {
      await updateSite({ token, location_id: locationId, name, district, status });
      setDone("已儲存站點。");
    } catch (caught) {
      setError(chineseMutationError(caught, "儲存站點失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    if (!token) return;
    setPending(true);
    setError(null);
    setDone(null);
    try {
      await removeSite({ token, location_id: locationId });
      router.replace("/sites");
    } catch (caught) {
      setError(chineseMutationError(caught, "刪除站點失敗，請再試一次。"));
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:px-6">
      <Link className="text-label-md font-medium text-primary" href="/sites">
        返回站點清單
      </Link>
      {site === undefined ? (
        <p className="text-body-md text-on-surface-variant">正在載入站點。</p>
      ) : site === null ? (
        <p className="text-body-md text-on-surface-variant">找不到站點。</p>
      ) : (
        <>
          <section className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:p-5">
            <div>
              <h1 className="text-headline-lg font-bold text-on-surface">{site.name}</h1>
              <p className="mt-1 text-label-md text-on-surface-variant tabular-nums">{site.location_id}</p>
            </div>
            <form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => void onSave(event)}>
              <label className="space-y-1 text-label-md text-on-surface-variant">
                <span>名稱</span>
                <input className={inputClass} onChange={(event) => setName(event.target.value)} value={name} />
              </label>
              <label className="space-y-1 text-label-md text-on-surface-variant">
                <span>地區</span>
                <input className={inputClass} onChange={(event) => setDistrict(event.target.value)} value={district} />
              </label>
              <label className="space-y-1 text-label-md text-on-surface-variant">
                <span>狀態</span>
                <select
                  className={inputClass}
                  onChange={(event) => setStatus(event.target.value as "active" | "inactive")}
                  value={status}
                >
                  <option value="active">啟用</option>
                  <option value="inactive">停用</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-2 md:col-span-3">
                <button
                  className="h-10 rounded-lg bg-primary-container px-4 text-label-lg font-semibold text-on-primary disabled:opacity-60"
                  disabled={pending}
                  type="submit"
                >
                  儲存
                </button>
                <button
                  className="h-10 rounded-lg border border-outline-variant px-4 text-label-lg text-on-surface disabled:opacity-60"
                  disabled={pending}
                  onClick={() => void onDelete()}
                  type="button"
                >
                  刪除
                </button>
              </div>
            </form>
            {error ? <p className="text-body-sm text-error">{error}</p> : null}
            {done ? <p className="text-body-sm text-on-surface">{done}</p> : null}
          </section>
          <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
            <h2 className="border-b border-outline-variant px-4 py-3 text-headline-sm font-semibold text-on-surface">
              現存庫存
            </h2>
            {site.lines.length === 0 ? (
              <p className="px-4 py-6 text-body-sm text-on-surface-variant">暫無庫存。</p>
            ) : (
              <table className="w-full border-collapse text-left text-body-sm">
                <thead className="text-label-md text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2 font-medium">零件</th>
                    <th className="px-4 py-2 text-right font-medium">實物數量</th>
                    <th className="px-4 py-2 text-right font-medium">在途數量</th>
                  </tr>
                </thead>
                <tbody>
                  {site.lines.map((line) => (
                    <tr className="border-t border-outline-variant" key={line.part_id}>
                      <td className="px-4 py-2 text-on-surface">
                        <span className="mr-2 tabular-nums text-on-surface-variant">{line.part_id}</span>
                        {line.part_name}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-on-surface">{line.physical_qty}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-on-surface">{line.in_transit_qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </main>
  );
}
