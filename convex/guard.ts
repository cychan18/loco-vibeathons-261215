import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { hexEqual, hashPassword } from "../src/access/password";
import type { Role } from "../src/access/rules";

export type AuthCtx = QueryCtx | MutationCtx;
export type AuthUser = Doc<"users">;

const LOGIN_ERROR = "用戶名或密碼不正確";
const DUMMY_SALT = "00000000000000000000000000000000";

export async function findUser(ctx: AuthCtx, username: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_username", (q) => q.eq("username", username))
    .unique();
}

export async function requireUser(ctx: AuthCtx, token: string, roles?: readonly Role[]) {
  if (!token) throw new Error("請先登入");
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!session) throw new Error("請先登入");
  const user = await findUser(ctx, session.username);
  if (!user || user.status !== "active" || user.session_version !== session.session_version) {
    throw new Error("請先登入");
  }
  if (roles && !roles.includes(user.role)) throw new Error("沒有權限");
  return user;
}

export async function passwordMatches(
  password: string,
  user: { password_salt: string; password_hash: string; status: string } | null,
): Promise<boolean> {
  const salt = user?.password_salt ?? DUMMY_SALT;
  const hash = await hashPassword(password, salt);
  if (!user || user.status !== "active") return false;
  return hexEqual(hash, user.password_hash);
}

export function loginError(): string {
  return LOGIN_ERROR;
}

export async function staffLabel(ctx: AuthCtx, staffId: string): Promise<string> {
  const user = await findUser(ctx, staffId);
  return user?.display_name ?? staffId;
}
