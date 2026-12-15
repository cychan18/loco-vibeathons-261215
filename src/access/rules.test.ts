import { describe, expect, it } from "vitest";
import {
  canAccessPath,
  displayNameError,
  homePath,
  navFor,
  nextKioskId,
  passwordError,
  siteHasHistory,
  staffReferencesUser,
  userChangeError,
  usernameError,
  type AccountSnap,
} from "./rules";

const accounts: AccountSnap[] = [
  { username: "admin", role: "admin", status: "active" },
  { username: "dispatcher", role: "dispatcher", status: "active" },
  { username: "technician", role: "technician", status: "active" },
];

describe("access rules", () => {
  it("sends technicians to kiosk registration and everyone else to dispatch", () => {
    expect(homePath("technician")).toBe("/kiosk");
    expect(homePath("admin")).toBe("/");
    expect(homePath("dispatcher")).toBe("/");
  });

  it("hides user management from dispatchers and limits technicians to two pages", () => {
    expect(canAccessPath("dispatcher", "/users")).toBe(false);
    expect(canAccessPath("dispatcher", "/sites")).toBe(true);
    expect(canAccessPath("technician", "/purchase")).toBe(false);
    expect(canAccessPath("technician", "/kiosk")).toBe(true);
    expect(canAccessPath("technician", "/warehouse")).toBe(true);
    expect(canAccessPath("admin", "/users")).toBe(true);
    expect(navFor("admin").map((item) => item.label)).toEqual([
      "調度",
      "批核",
      "商品",
      "採購",
      "採購報表",
      "站點",
      "站點庫存",
      "站點登記",
      "用戶",
    ]);
    expect(navFor("technician").map((item) => item.href)).toEqual(["/warehouse", "/kiosk"]);
  });

  it("issues the next numeric kiosk id without reusing deleted numbers", () => {
    expect(nextKioskId(["KIOSK-ST01", "WH-CENTRAL"])).toBe("KIOSK-06");
    expect(nextKioskId(["KIOSK-ST01", "KIOSK-06"])).toBe("KIOSK-07");
  });

  it("checks usernames, passwords, and display names", () => {
    expect(usernameError("  Admin  ")).toBeNull();
    expect(usernameError("ab")).not.toBeNull();
    expect(usernameError("bad name")).not.toBeNull();
    expect(passwordError("short")).not.toBeNull();
    expect(passwordError("loco-demo")).toBeNull();
    expect(displayNameError("  李師傅  ")).toBeNull();
    expect(displayNameError("   ")).not.toBeNull();
  });

  it("blocks removing the last admin or dispatcher, and blocks self-lockout", () => {
    expect(
      userChangeError({
        actorUsername: "admin",
        accounts,
        targetUsername: "admin",
        nextRole: "technician",
        nextStatus: "active",
      }),
    ).toMatch(/角色/);
    expect(
      userChangeError({
        actorUsername: "admin",
        accounts,
        targetUsername: "admin",
        nextRole: "admin",
        nextStatus: "inactive",
      }),
    ).toMatch(/自己/);
    expect(
      userChangeError({
        actorUsername: "admin",
        accounts,
        targetUsername: "dispatcher",
        nextRole: "technician",
        nextStatus: "active",
      }),
    ).toMatch(/調度員/);
    expect(
      userChangeError({
        actorUsername: "admin",
        accounts: [...accounts, { username: "admin-2", role: "admin", status: "active" }],
        targetUsername: "admin-2",
        nextRole: "technician",
        nextStatus: "active",
      }),
    ).toBeNull();
  });

  it("treats the username and the current display name as history", () => {
    expect(staffReferencesUser(["李師傅", "張調度員"], "technician", "李師傅")).toBe(true);
    expect(staffReferencesUser(["李師傅"], "technician", "李師")).toBe(false);
    expect(staffReferencesUser(["technician"], "technician", "李師傅")).toBe(true);
    expect(siteHasHistory({ inventory: 0, requests: 0, transactions: 1 })).toBe(true);
    expect(siteHasHistory({ inventory: 0, requests: 0, transactions: 0 })).toBe(false);
  });
});
