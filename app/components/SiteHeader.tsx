"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navFor, roleLabel, type Role } from "@/src/access/rules";
import { hongKongDateLabel } from "./format";
import { Icon } from "./Icon";

export function SiteHeader({
  user,
  onLogout,
}: {
  user: { display_name: string; role: Role };
  onLogout: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const today = hongKongDateLabel();
  const nav = navFor(user.role);

  return (
    <header className="sticky top-0 z-50 border-b border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 md:px-6">
        <Link href={user.role === "technician" ? "/kiosk" : "/"} className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-on-primary">
            <Icon name="pedal_bike" size={18} />
          </span>
          <span className="text-headline-md font-bold tracking-tight text-on-surface">單車零件調度</span>
        </Link>
        <nav
          aria-label="主導覽"
          className="no-scrollbar order-last flex w-full gap-1 overflow-x-auto lg:order-none lg:w-auto lg:flex-1"
        >
          {nav.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "whitespace-nowrap rounded-lg bg-surface-container-low px-3 py-1.5 text-label-lg font-semibold text-primary"
                    : "whitespace-nowrap rounded-lg px-3 py-1.5 text-label-lg font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-label-md text-on-surface-variant">
          <span className="hidden items-center gap-1.5 tabular-nums md:inline-flex">
            <Icon name="schedule" size={18} />
            <span suppressHydrationWarning>{today}</span>
          </span>
          <span className="hidden h-4 w-px bg-outline-variant md:block" />
          <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
            <Icon name="badge" className="text-primary" size={18} />
            {user.display_name}
            <span className="font-normal text-on-surface-variant">{roleLabel(user.role)}</span>
          </span>
          <button
            className="rounded-lg px-2 py-1 text-label-lg font-medium text-on-surface hover:bg-surface-container-low"
            onClick={onLogout}
            type="button"
          >
            登出
          </button>
        </div>
      </div>
    </header>
  );
}
