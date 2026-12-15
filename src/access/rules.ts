export type Role = "admin" | "dispatcher" | "technician";
export type AccountStatus = "active" | "inactive" | "deleted";
export type LocationStatus = "active" | "inactive" | "deleted";

export type AccountSnap = {
  username: string;
  role: Role;
  status: AccountStatus;
};

const USERNAME = /^[a-z0-9-]{3,32}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function usernameError(value: string): string | null {
  if (!USERNAME.test(normalizeUsername(value))) {
    return "用戶名只可使用小寫字母、數字和連字號，長度 3 至 32";
  }
  return null;
}

export function passwordError(value: string): string | null {
  if (value.length < 8) return "密碼至少 8 個字";
  if (value.length > 128) return "密碼最多 128 個字";
  return null;
}

export function displayNameError(value: string): string | null {
  const name = value.trim();
  if (name.length === 0) return "請填寫顯示名";
  if (name.length > 40) return "顯示名最多 40 個字";
  return null;
}

export function siteFieldError(value: string, label: string): string | null {
  const text = value.trim();
  if (text.length === 0) return `請填寫${label}`;
  if (text.length > 40) return `${label}最多 40 個字`;
  return null;
}

export function roleLabel(role: Role): string {
  if (role === "admin") return "管理員";
  if (role === "dispatcher") return "調度員";
  return "技術員";
}

export function statusLabel(status: AccountStatus | LocationStatus): string {
  if (status === "active") return "啟用";
  if (status === "inactive") return "停用";
  return "已刪除";
}

export function homePath(role: Role): string {
  return role === "technician" ? "/kiosk" : "/";
}

export function canAccessPath(role: Role, pathname: string): boolean {
  if (pathname === "/login") return true;
  if (role === "admin") return true;
  if (role === "technician") {
    return pathname === "/kiosk" || pathname === "/warehouse";
  }
  return pathname !== "/users" && !pathname.startsWith("/users/");
}

export const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/", label: "調度", roles: ["admin", "dispatcher"] },
  { href: "/approvals", label: "批核", roles: ["admin", "dispatcher"] },
  { href: "/products", label: "商品", roles: ["admin", "dispatcher"] },
  { href: "/purchase", label: "採購", roles: ["admin", "dispatcher"] },
  { href: "/reports/purchases", label: "採購報表", roles: ["admin", "dispatcher"] },
  { href: "/sites", label: "站點", roles: ["admin", "dispatcher"] },
  { href: "/warehouse", label: "站點庫存", roles: ["admin", "dispatcher", "technician"] },
  { href: "/kiosk", label: "站點登記", roles: ["admin", "dispatcher", "technician"] },
  { href: "/users", label: "用戶", roles: ["admin"] },
];

export function navFor(role: Role): { href: string; label: string }[] {
  return NAV.filter((item) => item.roles.includes(role)).map(({ href, label }) => ({ href, label }));
}

export function locationStatus(status: LocationStatus | undefined): LocationStatus {
  return status ?? "active";
}

export function nextKioskId(existingIds: readonly string[]): string {
  let max = 5;
  for (const id of existingIds) {
    const match = /^KIOSK-(\d+)$/.exec(id);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isInteger(value) && value > max) max = value;
  }
  return `KIOSK-${String(max + 1).padStart(2, "0")}`;
}

export function siteHasHistory(counts: {
  inventory: number;
  requests: number;
  transactions: number;
}): boolean {
  return counts.inventory > 0 || counts.requests > 0 || counts.transactions > 0;
}

export function staffReferencesUser(
  staffIds: readonly string[],
  username: string,
  displayName: string,
): boolean {
  return staffIds.some((id) => id === username || id === displayName);
}

export function userChangeError(input: {
  actorUsername: string;
  accounts: readonly AccountSnap[];
  targetUsername: string;
  nextRole: Role;
  nextStatus: AccountStatus;
}): string | null {
  const target = input.accounts.find((account) => account.username === input.targetUsername);
  if (!target || target.status === "deleted") return "找不到用戶";
  if (input.actorUsername === target.username && input.nextRole !== target.role) {
    return "不可以更改自己的角色";
  }
  if (input.actorUsername === target.username && input.nextStatus !== "active") {
    return "不可以停用或刪除自己";
  }
  const next = input.accounts.map((account) =>
    account.username === target.username
      ? { ...account, role: input.nextRole, status: input.nextStatus }
      : account,
  );
  const activeAdmins = next.filter((account) => account.role === "admin" && account.status === "active").length;
  const activeDispatchers = next.filter(
    (account) => account.role === "dispatcher" && account.status === "active",
  ).length;
  if (activeAdmins < 1) return "必須留下至少一個啟用中的管理員";
  if (activeDispatchers < 1) return "必須留下至少一個啟用中的調度員";
  return null;
}

export function kioskStorageKey(username: string): string {
  return `loco.kiosk.${username}`;
}
