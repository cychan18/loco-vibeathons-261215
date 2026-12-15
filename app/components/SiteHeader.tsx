"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hongKongDateLabel } from "./format";
import { Icon } from "./Icon";

const NAV = [
  { href: "/", label: "調度" },
  { href: "/approvals", label: "批核" },
  { href: "/products", label: "商品" },
  { href: "/purchase", label: "採購" },
  { href: "/reports/purchases", label: "採購報表" },
  { href: "/warehouse", label: "站點庫存" },
  { href: "/kiosk", label: "站點登記" },
];

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const today = hongKongDateLabel();

  return (
    <header className="sticky top-0 z-50 border-b border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 md:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-on-primary">
            <Icon name="pedal_bike" size={18} />
          </span>
          <span className="text-headline-md font-bold tracking-tight text-on-surface">
            單車零件調度
          </span>
        </Link>
        <nav
          aria-label="主導覽"
          className="no-scrollbar order-last flex w-full gap-1 overflow-x-auto lg:order-none lg:w-auto lg:flex-1"
        >
          {NAV.map((item) => {
            const active = pathname === item.href;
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
        <div className="ml-auto hidden items-center gap-4 text-label-md text-on-surface-variant md:flex">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Icon name="schedule" size={18} />
            <span suppressHydrationWarning>{today}</span>
          </span>
          <span className="h-4 w-px bg-outline-variant" />
          <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
            <Icon name="badge" className="text-primary" size={18} />
            張調度員
          </span>
        </div>
      </div>
    </header>
  );
}
