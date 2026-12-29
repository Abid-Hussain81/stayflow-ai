import { Suspense } from "react";

import { CheckoutExperience } from "@/components/checkout/CheckoutExperience";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl animate-pulse">
            <div className="h-12 w-full rounded bg-stone-200" />
            <div className="mt-8 h-[560px] rounded-md bg-stone-200" />
          </div>
        </main>
      }
    >
      <CheckoutExperience />
    </Suspense>
  );
}
