import Link from "next/link";
import { ReactNode } from "react";
import { ConvexClientProvider } from "./ConvexClientProvider";
import "./globals.css";

const NAV = [
  { href: "/", label: "調度" },
  { href: "/approvals", label: "批核" },
  { href: "/products", label: "商品" },
  { href: "/purchase", label: "採購" },
  { href: "/reports/purchases", label: "採購報表" },
  { href: "/warehouse", label: "站點庫存" },
  { href: "/kiosk", label: "站點登記" },
];

export const metadata = {
  title: "LocoBike 備件追蹤",
  description: "單車備件追蹤與補貨",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        <ConvexClientProvider>
          <header className="border-b border-stone-300 bg-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
              <strong>LocoBike 備件</strong>
              <nav className="flex flex-wrap gap-3 text-sm">
                {NAV.map((item) => (
                  <Link key={item.href} href={item.href} className="underline">
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          </header>
          {children}
        </ConvexClientProvider>
      </body>
    </html>
  );
}
