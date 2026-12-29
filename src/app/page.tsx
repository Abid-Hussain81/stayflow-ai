import { RoomCard } from "@/components/search/RoomCard";
import { logSearchFailure } from "@/lib/search-diagnostics";
import Link from "next/link";
import { Suspense } from "react";

import { RoomFinder } from "@/components/search/RoomFinder";
import { hotelPolicies } from "@/data/policies";
import { connection } from "next/server";
import { db } from "@/db";
import { roomTypes } from "@/db/schema";

const highlights = [
  {
    title: "Quiet Zone",
    text: "Triple-pane acoustic glass and peaceful room placement.",
  },
  {
    title: "Complimentary cribs",
    text: "Family-ready suites with crib setup at no extra charge.",
  },
  {
    title: "1:00 PM late checkout",
    text: "Available on request for direct bookings.",
  },
  {
    title: "Private airport transfer",
    text: "Optional pickup for a seamless arrival to the hotel.",
  },
];

export default function Home() {
  return (
    <main className="bg-[#f7f5f0] text-stone-950">
      <section className="relative overflow-hidden border-b border-stone-200">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(6,78,59,0.18),transparent_32%),linear-gradient(120deg,#f7f5f0,#e7e1d7)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-8 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-800">
              A quieter side of the Pacific Northwest
            </p>
            <h1 className="mt-5 text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              Welcome to The Pinecrest Boutique Hotel
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-stone-600">
              Thoughtful suites, forest views, and a direct-booking concierge
              ready to help shape your stay.
            </p>
          </div>

          <div className="min-w-0 scroll-mt-32 self-center" id="room-search">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-white/80" />}>
              <RoomFinder />
            </Suspense>
          </div>
        </div>
      </section>

      <section id="rooms" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">
              Signature suites
            </p>
            <h2 className="mt-3 text-4xl font-semibold tracking-tight">
              Four distinct ways to stay
            </h2>
          </div>
          <Link
            className="text-sm font-semibold text-emerald-900 hover:text-emerald-700"
            href="#room-search"
          >
            Check dates →
          </Link>
        </div>

        <Suspense fallback={<div className="mt-10 h-72 animate-pulse rounded-3xl bg-stone-100" />}>
          <FeaturedRooms />
        </Suspense>
      </section>

      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-px bg-stone-200 px-4 py-0 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
          {highlights.map((highlight) => (
            <article className="bg-white px-6 py-10" key={highlight.title}>
              <h2 className="font-semibold text-emerald-950">
                {highlight.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-stone-600">
                {highlight.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section
        className="scroll-mt-24 mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8"
        id="hotel-policies"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">
          Hotel policies
        </p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight">
          A calm, straightforward stay
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {hotelPolicies.map(policy => (
            <p key={policy} className="text-sm leading-7 text-stone-600">{policy}</p>
          ))}
        </div>
      </section>
    </main>
  );
}

async function FeaturedRooms() {
  await connection();
  const rooms = await db.select().from(roomTypes).orderBy(roomTypes.nightlyRateCents).limit(4)
    .catch(error => {
      logSearchFailure("catalog", error);
      return null;
    });
  if (!rooms?.length) {
    return <p className="mt-8 text-stone-600">Room details are currently unavailable. Please check back soon.</p>;
  }
  return (
    <div className="mt-10 grid gap-6 md:grid-cols-2">
      {rooms.map((room) => (
        <RoomCard key={room.slug} room={room}>
          <Link href="#room-search" className="block rounded-xl bg-emerald-950 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-800">Check dates →</Link>
        </RoomCard>
      ))}
    </div>
  );
}
