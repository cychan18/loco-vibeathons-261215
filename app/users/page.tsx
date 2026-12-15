"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { roleLabel, statusLabel, type Role } from "@/src/access/rules";
import { useAuth } from "../components/auth";
import { chineseMutationError } from "../components/format";

const inputClass =
  "h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

type UserRow = {
  username: string;
  display_name: string;
  role: Role;
  status: "active" | "inactive" | "deleted";
};

export default function UsersPage() {
  const { token, user } = useAuth();
  const users = useQuery(api.users.list, token ? { token } : "skip");
  const createUser = useMutation(api.users.create);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("technician");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setPending(true);
    setError(null);
    try {
      await createUser({ token, username, display_name: displayName, role, password });
      setUsername("");
      setDisplayName("");
      setRole("technician");
      setPassword("");
    } catch (caught) {
      setError(chineseMutationError(caught, "新增用戶失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6 md:px-6">
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:p-5">
        <h1 className="text-headline-lg font-bold text-on-surface">用戶</h1>
        <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(event) => void onCreate(event)}>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>用戶名</span>
            <input className={inputClass} onChange={(event) => setUsername(event.target.value)} value={username} />
          </label>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>顯示名</span>
            <input className={inputClass} onChange={(event) => setDisplayName(event.target.value)} value={displayName} />
          </label>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>角色</span>
            <select className={inputClass} onChange={(event) => setRole(event.target.value as Role)} value={role}>
              <option value="admin">管理員</option>
              <option value="dispatcher">調度員</option>
              <option value="technician">技術員</option>
            </select>
          </label>
          <label className="space-y-1 text-label-md text-on-surface-variant">
            <span>密碼</span>
            <input
              className={inputClass}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              value={password}
            />
          </label>
          <button
            className="h-10 rounded-lg bg-primary-container px-4 text-label-lg font-semibold text-on-primary disabled:opacity-60 md:col-span-2"
            disabled={pending}
            type="submit"
          >
            {pending ? "新增中…" : "新增用戶"}
          </button>
        </form>
        {error ? <p className="mt-3 text-body-sm text-error">{error}</p> : null}
      </section>
      <section className="space-y-3">
        {users === undefined ? (
          <p className="text-body-md text-on-surface-variant">正在載入用戶。</p>
        ) : (
          users.map((row) => row.status === "deleted" ? null : (
            <article className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4" key={row.username}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-title-md font-semibold text-on-surface">
                    {row.display_name}
                    <span className="ml-2 text-label-md font-normal text-on-surface-variant">{row.username}</span>
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    {roleLabel(row.role)} · {statusLabel(row.status)}
                  </p>
                </div>
                <button
                  className="h-9 rounded-lg border border-outline-variant px-3 text-label-md text-on-surface"
                  onClick={() => setEditing((current) => (current === row.username ? null : row.username))}
                  type="button"
                >
                  {editing === row.username ? "收起" : "編輯"}
                </button>
              </div>
              {editing === row.username && token && user ? (
                <UserEditor actor={user.username} row={row} token={token} />
              ) : null}
            </article>
          ))
        )}
      </section>
    </main>
  );
}

function UserEditor({
  actor,
  row,
  token,
}: {
  actor: string;
  row: UserRow;
  token: string;
}) {
  const updateUser = useMutation(api.users.update);
  const resetPassword = useMutation(api.users.resetPassword);
  const removeUser = useMutation(api.users.remove);
  const self = actor === row.username;
  const [displayName, setDisplayName] = useState(row.display_name);
  const [role, setRole] = useState<Role>(row.role);
  const [status, setStatus] = useState<"active" | "inactive">(row.status === "inactive" ? "inactive" : "active");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setDone(null);
    try {
      await updateUser({
        token,
        username: row.username,
        display_name: displayName,
        role: self ? row.role : role,
        status: self ? "active" : status,
      });
      setDone("已儲存用戶。");
    } catch (caught) {
      setError(chineseMutationError(caught, "儲存用戶失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  async function onReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setDone(null);
    try {
      await resetPassword({ token, username: row.username, password });
      setPassword("");
      setDone(self ? "已更新密碼，其他裝置需要重新登入。" : "已重設密碼，該用戶需要重新登入。");
    } catch (caught) {
      setError(chineseMutationError(caught, "重設密碼失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    setPending(true);
    setError(null);
    setDone(null);
    try {
      await removeUser({ token, username: row.username });
      setDone("已刪除用戶。");
    } catch (caught) {
      setError(chineseMutationError(caught, "刪除用戶失敗，請再試一次。"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 space-y-4 border-t border-outline-variant pt-4">
      <form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => void onSave(event)}>
        <label className="space-y-1 text-label-md text-on-surface-variant">
          <span>顯示名</span>
          <input className={inputClass} onChange={(event) => setDisplayName(event.target.value)} value={displayName} />
        </label>
        <label className="space-y-1 text-label-md text-on-surface-variant">
          <span>角色</span>
          <select
            className={inputClass}
            disabled={self}
            onChange={(event) => setRole(event.target.value as Role)}
            value={self ? row.role : role}
          >
            <option value="admin">管理員</option>
            <option value="dispatcher">調度員</option>
            <option value="technician">技術員</option>
          </select>
        </label>
        <label className="space-y-1 text-label-md text-on-surface-variant">
          <span>狀態</span>
          <select
            className={inputClass}
            disabled={self}
            onChange={(event) => setStatus(event.target.value as "active" | "inactive")}
            value={self ? "active" : status}
          >
            <option value="active">啟用</option>
            <option value="inactive">停用</option>
          </select>
        </label>
        <button
          className="h-10 rounded-lg bg-primary-container px-4 text-label-lg font-semibold text-on-primary disabled:opacity-60 md:col-span-3"
          disabled={pending}
          type="submit"
        >
          儲存
        </button>
      </form>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void onReset(event)}>
        <label className="min-w-48 flex-1 space-y-1 text-label-md text-on-surface-variant">
          <span>新密碼</span>
          <input
            className={inputClass}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>
        <button
          className="h-10 rounded-lg border border-outline-variant px-4 text-label-lg text-on-surface disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          重設密碼
        </button>
        {self ? null : (
          <button
            className="h-10 rounded-lg border border-outline-variant px-4 text-label-lg text-error disabled:opacity-60"
            disabled={pending}
            onClick={() => void onDelete()}
            type="button"
          >
            刪除
          </button>
        )}
      </form>
      {self ? <p className="text-body-sm text-on-surface-variant">不可以更改自己的角色，亦不可以停用或刪除自己。</p> : null}
      {error ? <p className="text-body-sm text-error">{error}</p> : null}
      {done ? <p className="text-body-sm text-on-surface">{done}</p> : null}
    </div>
  );
}
