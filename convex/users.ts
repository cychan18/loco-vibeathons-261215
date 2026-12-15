import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { hashPassword, randomHex } from "../src/access/password";
import {
  displayNameError,
  normalizeUsername,
  passwordError,
  staffReferencesUser,
  userChangeError,
  usernameError,
  type AccountSnap,
  type Role,
} from "../src/access/rules";
import { findUser, requireUser, type AuthUser } from "./guard";

const roleArg = v.union(v.literal("admin"), v.literal("dispatcher"), v.literal("technician"));
const visibleStatus = v.union(v.literal("active"), v.literal("inactive"));

function snaps(users: AuthUser[]): AccountSnap[] {
  return users.map((user) => ({
    username: user.username,
    role: user.role,
    status: user.status,
  }));
}

async function allUsers(ctx: MutationCtx) {
  return await ctx.db.query("users").collect();
}

async function referencedStaffIds(ctx: MutationCtx): Promise<string[]> {
  const transactions = await ctx.db.query("inventory_transactions").collect();
  const orders = await ctx.db.query("purchase_orders").collect();
  return [
    ...transactions.map((row) => row.staff_id),
    ...orders.map((row) => row.staff_id),
  ];
}

async function bumpVersion(
  ctx: MutationCtx,
  user: AuthUser,
  keepToken?: string,
): Promise<number> {
  const sessionVersion = user.session_version + 1;
  await ctx.db.patch(user._id, { session_version: sessionVersion });
  if (!keepToken) return sessionVersion;
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", keepToken))
    .unique();
  if (session && session.username === user.username) {
    await ctx.db.patch(session._id, { session_version: sessionVersion });
  }
  return sessionVersion;
}

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin"]);
    const users = await ctx.db.query("users").collect();
    return users
      .filter((user) => user.status !== "deleted")
      .map((user) => ({
        username: user.username,
        display_name: user.display_name,
        role: user.role,
        status: user.status,
      }))
      .sort((a, b) => a.username.localeCompare(b.username));
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    username: v.string(),
    display_name: v.string(),
    role: roleArg,
    password: v.string(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token, ["admin"]);
    const username = normalizeUsername(args.username);
    const usernameMessage = usernameError(username);
    if (usernameMessage) throw new Error(usernameMessage);
    const displayName = args.display_name.trim();
    const displayMessage = displayNameError(displayName);
    if (displayMessage) throw new Error(displayMessage);
    const passwordMessage = passwordError(args.password);
    if (passwordMessage) throw new Error(passwordMessage);
    const existing = await findUser(ctx, username);
    if (existing) throw new Error("用戶名已使用");
    const passwordSalt = randomHex(16);
    await ctx.db.insert("users", {
      username,
      display_name: displayName,
      role: args.role,
      password_hash: await hashPassword(args.password, passwordSalt),
      password_salt: passwordSalt,
      status: "active",
      session_version: 0,
      created_at: Date.now(),
    });
    return username;
  },
});

export const update = mutation({
  args: {
    token: v.string(),
    username: v.string(),
    display_name: v.string(),
    role: roleArg,
    status: visibleStatus,
  },
  handler: async (ctx, args) => {
    const actor = await requireUser(ctx, args.token, ["admin"]);
    const username = normalizeUsername(args.username);
    const target = await findUser(ctx, username);
    if (!target || target.status === "deleted") throw new Error("找不到用戶");
    const displayName = args.display_name.trim();
    const displayMessage = displayNameError(displayName);
    if (displayMessage) throw new Error(displayMessage);
    const accounts = snaps(await allUsers(ctx));
    const message = userChangeError({
      actorUsername: actor.username,
      accounts,
      targetUsername: target.username,
      nextRole: args.role,
      nextStatus: args.status,
    });
    if (message) throw new Error(message);
    const patch: { display_name: string; role: Role; status: "active" | "inactive"; session_version?: number } = {
      display_name: displayName,
      role: args.role,
      status: args.status,
    };
    if (args.status !== "active") {
      patch.session_version = target.session_version + 1;
    }
    await ctx.db.patch(target._id, patch);
    return target.username;
  },
});

export const resetPassword = mutation({
  args: {
    token: v.string(),
    username: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const actor = await requireUser(ctx, args.token, ["admin"]);
    const passwordMessage = passwordError(args.password);
    if (passwordMessage) throw new Error(passwordMessage);
    const target = await findUser(ctx, normalizeUsername(args.username));
    if (!target || target.status === "deleted") throw new Error("找不到用戶");
    const passwordSalt = randomHex(16);
    const sessionVersion = await bumpVersion(
      ctx,
      target,
      actor.username === target.username ? args.token : undefined,
    );
    await ctx.db.patch(target._id, {
      password_salt: passwordSalt,
      password_hash: await hashPassword(args.password, passwordSalt),
      session_version: sessionVersion,
    });
    return target.username;
  },
});

export const remove = mutation({
  args: {
    token: v.string(),
    username: v.string(),
  },
  handler: async (ctx, args) => {
    const actor = await requireUser(ctx, args.token, ["admin"]);
    const target = await findUser(ctx, normalizeUsername(args.username));
    if (!target || target.status === "deleted") throw new Error("找不到用戶");
    const referenced = staffReferencesUser(
      await referencedStaffIds(ctx),
      target.username,
      target.display_name,
    );
    if (referenced) throw new Error("這個用戶已有紀錄，只可以停用");
    const message = userChangeError({
      actorUsername: actor.username,
      accounts: snaps(await allUsers(ctx)),
      targetUsername: target.username,
      nextRole: target.role,
      nextStatus: "deleted",
    });
    if (message) throw new Error(message);
    await ctx.db.patch(target._id, {
      status: "deleted",
      session_version: target.session_version + 1,
    });
    return target.username;
  },
});
