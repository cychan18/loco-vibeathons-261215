import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { randomHex } from "../src/access/password";
import { normalizeUsername } from "../src/access/rules";
import { findUser, loginError, passwordMatches, requireUser } from "./guard";

export const login = mutation({
  args: {
    username: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const username = normalizeUsername(args.username);
    const user = username ? await findUser(ctx, username) : null;
    const matched = await passwordMatches(args.password, user);
    if (!user || !matched) throw new Error(loginError());
    const token = randomHex(32);
    await ctx.db.insert("sessions", {
      token,
      username: user.username,
      session_version: user.session_version,
      created_at: Date.now(),
    });
    return {
      token,
      username: user.username,
      display_name: user.display_name,
      role: user.role,
    };
  },
});

export const logout = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (session) await ctx.db.delete(session._id);
    return null;
  },
});

export const me = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    try {
      const user = await requireUser(ctx, args.token);
      return {
        username: user.username,
        display_name: user.display_name,
        role: user.role,
      };
    } catch {
      return null;
    }
  },
});
