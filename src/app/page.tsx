import Image from "next/image";
import { RoomCard } from "@/components/search/RoomCard";
import { logSearchFailure } from "@/lib/search-diagnostics";
import Link from "next/link";
import { Suspense } from "react";

import { RoomFinder } from "@/components/search/RoomFinder";
import { policies } from "@/data/policies";
import { connection } from "next/server";
import { db } from "@/db";
import { roomTypes } from "@/db/schema";

export default function Home() {
  return (
    <main>
      <section className="hero">
        {/* Unsplash, photo-1441974231531-c6227db76b6e — unsplash.com/license */}
        <Image
          src="/woodland.jpg"
          fill
          sizes="100vw"
          alt=""
          preload
          className="object-cover"
        />
        <div>
          <p>Pacific Northwest</p>
          <h1>
            A quieter kind
            <br />
            of <em>escape.</em>
          </h1>
        </div>
      </section>
      <div id="room-search" className="wrap">
        <Suspense fallback={<div className="h-60" />}>
          <RoomFinder />
        </Suspense>
      </div>
      <section className="wrap signature" id="rooms">
        <h2>Rooms &amp; suites</h2>
        <Suspense fallback={<p role="status">Gathering room details…</p>}>
          <FeaturedRooms />
        </Suspense>
      </section>
      <section id="hotel-policies">
        <div className="wrap policies">
          <h2>Before you arrive</h2>
          <dl>
            {policies.map((policy) => (
              <div key={policy.category}>
                <dt>{policy.title}</dt>
                <dd>
                  {policy.category === "booking"
                    ? "We’ll hold your selection for 30 minutes. You can release it from the browser you used to book."
                    : policy.content}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}

async function FeaturedRooms() {
  await connection();
  const rooms = await db
    .select()
    .from(roomTypes)
    .orderBy(roomTypes.nightlyRateCents)
    .limit(4)
    .catch((error) => {
      logSearchFailure("catalog", error);
      return null;
    });
  if (!rooms?.length) {
    return (
      <p className="mt-8 text-stone-600">
        Room details are currently unavailable. Please check back soon.
      </p>
    );
  }
  return (
    <div className="suite-list">
      {rooms.map((room) => (
        <RoomCard key={room.slug} room={room}>
          <Link href="#room-search" className="text-link">
            Check dates →
          </Link>
        </RoomCard>
      ))}
    </div>
  );
}
