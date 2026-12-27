import { Suspense } from "react";

import { ClassicBooking } from "@/components/search/ClassicBooking";

export default function Home() {
  return (
    <main className="min-h-screen bg-stone-100 px-6 py-16 text-stone-950">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-emerald-800">
            Pinecrest Boutique Hotel
          </p>
          <h1 className="mt-4 text-5xl font-semibold tracking-tight">
            Find your room
          </h1>
          <p className="mt-4 text-lg leading-8 text-stone-600">
            Search live direct-booking availability for your stay.
          </p>
        </header>
        <Suspense
          fallback={
            <div className="h-64 rounded-3xl bg-white shadow-xl shadow-stone-900/10" />
          }
        >
          <ClassicBooking />
        </Suspense>
      </div>
    </main>
  );
}
