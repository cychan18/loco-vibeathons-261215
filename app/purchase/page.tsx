import { Suspense } from "react";
import { PurchaseWorkspace } from "./PurchaseWorkspace";

export default function PurchasePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1440px] px-6 py-6 text-sm text-slate-600">載入中</main>
      }
    >
      <PurchaseWorkspace />
    </Suspense>
  );
}
