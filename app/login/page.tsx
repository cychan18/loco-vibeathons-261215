"use client";

import { FormEvent, useState } from "react";
import { chineseMutationError } from "../components/format";
import { Icon } from "../components/Icon";
import { useAuth } from "../components/auth";

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login(username, password);
    } catch (caught) {
      setError(chineseMutationError(caught, "用戶名或密碼不正確"));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <form
        className="w-full max-w-sm space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm"
        onSubmit={(event) => void onSubmit(event)}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-container text-on-primary">
            <Icon name="pedal_bike" size={18} />
          </span>
          <h1 className="text-headline-md font-bold text-on-surface">單車零件調度</h1>
        </div>
        <label className="block space-y-1 text-label-md text-on-surface-variant">
          <span>用戶名</span>
          <input
            autoComplete="username"
            className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            onChange={(event) => setUsername(event.target.value)}
            required
            value={username}
          />
        </label>
        <label className="block space-y-1 text-label-md text-on-surface-variant">
          <span>密碼</span>
          <input
            autoComplete="current-password"
            className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </label>
        {error ? <p className="text-body-sm text-error">{error}</p> : null}
        <button
          className="flex h-11 w-full items-center justify-center rounded-lg bg-primary-container text-title-md font-semibold text-on-primary hover:bg-secondary disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "登入中…" : "登入"}
        </button>
      </form>
    </main>
  );
}
