"use client";

import { ReactNode, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { canAccessPath, homePath } from "@/src/access/rules";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { useAuth } from "./auth";

export function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { ready, user, logout } = useAuth();

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      if (pathname !== "/login") router.replace("/login");
      return;
    }
    if (pathname === "/login" || !canAccessPath(user.role, pathname)) {
      router.replace(homePath(user.role));
    }
  }, [ready, user, pathname, router]);

  if (!ready) {
    if (pathname === "/login") return <>{children}</>;
    return <div className="min-h-screen bg-background" />;
  }
  if (!user) {
    if (pathname !== "/login") return <div className="min-h-screen bg-background" />;
    return <>{children}</>;
  }
  if (pathname === "/login" || !canAccessPath(user.role, pathname)) {
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader
        user={user}
        onLogout={() => {
          void logout();
        }}
      />
      <div className="flex-1">{children}</div>
      <SiteFooter />
    </div>
  );
}
