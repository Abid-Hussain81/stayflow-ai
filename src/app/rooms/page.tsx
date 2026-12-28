import { Suspense } from "react";

import { RoomSearchExperience } from "@/components/search/RoomSearchExperience";

export default function RoomsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f7f5f0] px-4 py-10 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="h-12 w-64 animate-pulse rounded bg-stone-200" />
            <div className="mt-8 h-40 animate-pulse rounded-3xl bg-stone-200" />
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {[0, 1, 2, 3].map((item) => (
                <div
                  className="h-96 animate-pulse rounded-3xl bg-stone-200"
                  key={item}
                />
              ))}
            </div>
          </div>
        </main>
      }
    >
      <RoomSearchExperience />
    </Suspense>
  );
}
