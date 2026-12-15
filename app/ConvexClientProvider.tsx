"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ReactNode } from "react";
import { AuthShell } from "./components/AuthShell";
import { AuthProvider } from "./components/auth";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) {
    return <>{children}</>;
  }
  return (
    <ConvexProvider client={convex}>
      <AuthProvider>
        <AuthShell>{children}</AuthShell>
      </AuthProvider>
    </ConvexProvider>
  );
}
