"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { statusLabel } from "@/src/access/rules";
import { useAuth } from "../components/auth";
import { chineseMutationError } from "../components/format";

const inputClass =
  "h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

export default function SitesPage() {
  const router = useRouter();
  const { token } = useAuth();
  const sites = useQuery(api.sites.list, token ? { token } : "skip");
  const createSite = useMutation(api.sites.create);
  const [name, setName] = useState("");
  const [district, setDistrict] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setPending(true);
    setError(null);
    try {
      const locationId = await createSite({ token, name, district });
      setName("");
      setDistrict("");
      router.push(`/sites/${locationId}`);
    } catch (caught) {
      setError(chineseMutationError(caught, "新增站點失敗，請再試一次。"));
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:px-6">
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:p-5">
        <h1 className="text-headline-lg font-bold text-on-surface">站點</h1>
        <p className="mt-1 text-body-sm text-on-surface-variant">維修 Kiosk。中央總倉不在這張清單。</p>
        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => void onCreate(event)}>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>名稱</span>
            <input className={inputClass} onChange={(event) => setName(event.target.value)} value={name} />
          </label>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>地區</span>
            <input className={inputClass} onChange={(event) => setDistrict(event.target.value)} value={district} />
          </label>
          <button
            className="h-10 self-end rounded-lg bg-primary-container px-4 text-label-lg font-semibold text-on-primary disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "新增中…" : "新增站點"}
          </button>
        </form>
        {error ? <p className="mt-3 text-body-sm text-error">{error}</p> : null}
      </section>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <table className="w-full border-collapse text-left text-body-sm">
          <thead className="border-b border-outline-variant bg-surface-container-low text-label-md text-on-surface-variant">
            <tr>
              <th className="px-4 py-2 font-medium">編號</th>
              <th className="px-4 py-2 font-medium">名稱</th>
              <th className="px-4 py-2 font-medium">地區</th>
              <th className="px-4 py-2 font-medium">狀態</th>
            </tr>
          </thead>
          <tbody>
            {sites === undefined ? (
              <tr>
                <td className="px-4 py-6 text-on-surface-variant" colSpan={4}>
                  正在載入站點。
                </td>
              </tr>
            ) : sites.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-on-surface-variant" colSpan={4}>
                  未有站點。
                </td>
              </tr>
            ) : (
              sites.map((site) => (
                <tr className="border-t border-outline-variant" key={site.location_id}>
                  <td className="px-4 py-2">
                    <Link className="font-semibold text-primary tabular-nums" href={`/sites/${site.location_id}`}>
                      {site.location_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-on-surface">{site.name}</td>
                  <td className="px-4 py-2 text-on-surface">{site.district}</td>
                  <td className="px-4 py-2 text-on-surface">{statusLabel(site.status)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
