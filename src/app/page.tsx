import { QuietRoomLink } from "@/components/search/QuietRoomLink";
import { HotelIcon } from "@/components/HotelIcon";
import { demoImages } from "@/data/rooms";
import Image from "next/image";
import { RoomCard } from "@/components/search/RoomCard";
import { logSearchFailure } from "@/lib/search-diagnostics";
import Link from "next/link";
import { Suspense, type ComponentProps } from "react";

import { RoomFinder } from "@/components/search/RoomFinder";
import { policies } from "@/data/policies";
import { connection } from "next/server";
import { getDatabase } from "@/db";
import { roomTypes } from "@/db/schema";

const arrivalTopics: Record<
  string,
  {
    icon: ComponentProps<typeof HotelIcon>["name"];
    question: string;
  }
> = {
  arrival: {
    icon: "clock",
    question: "When can I check in or request a late checkout?",
  },
  family: { icon: "bed", question: "Can I request a crib?" },
  booking: { icon: "calendar", question: "How long will you hold my room?" },
  transport: { icon: "car", question: "Can you arrange airport pickup?" },
};

export default function Home() {
  return (
    <main className="hotel-home">
      <section className="hero">
        <div className="intro">
          <h1>
            Your Northwest stay,
            <br />
            <em>your way.</em>
          </h1>
          <p>
            From garden patios to forest views, find your room at Pinecrest.
          </p>
        </div>
        <div className="hero-room">
          <Image
            src={demoImages["garden-courtyard-king"]}
            alt="Illustrative bedroom with warm bedside lamps and a garden view"
            fill
            sizes="100vw"
            preload
            className="object-cover"
          />
        </div>
      </section>
      <div id="room-search" className="wrap">
        <Suspense fallback={<div className="h-60" />}>
          <RoomFinder />
        </Suspense>
      </div>
      <section className="wrap signature" id="rooms">
        <header className="collection">
          <div>
            <p className="section-label">Stay at Pinecrest</p>
            <h2>Rooms &amp; suites</h2>
          </div>
          <p>
            Four room styles, from a courtyard king to a penthouse with a
            private terrace.
          </p>
        </header>
        <Suspense fallback={<p role="status">Gathering room details…</p>}>
          <FeaturedRooms />
        </Suspense>
        <p className="caption">
          Room photographs are illustrative. Check room details for features
          included in your stay.
        </p>
      </section>
      <section className="wrap quiet-stay" aria-labelledby="quiet-title">
        <div className="woodland">
          <Image
            src="/woodland.jpg"
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 620px"
            className="object-cover"
          />
        </div>
        <div className="quiet-copy">
          <p className="section-label">
            <HotelIcon name="moon" size={18} /> Pinecrest Quiet Zone
          </p>
          <h2 id="quiet-title">A little more peace and quiet</h2>
          <p>
            Choose the Garden Courtyard King for its private patio and acoustic
            glass, or wake up to forest views in the Pinecrest Canopy Suite.
          </p>
          <QuietRoomLink />
        </div>
      </section>

      <section
        className="wrap policies"
        id="hotel-policies"
        aria-labelledby="arrival-title"
      >
        <header>
          <p className="section-label">Plan your visit</p>
          <h2 id="arrival-title">Before you arrive</h2>
          <p>
            For a crib, airport pickup or late checkout, add a note under
            Special requests when you book.
          </p>
        </header>
        <div className="arrival-topics">
          {policies.map(({ category, content, title }) => {
            const topic = arrivalTopics[category] ?? {
              icon: "bed",
              question: title,
            };
            return (
              <details key={category} open={category === "arrival"}>
                <summary>
                  <HotelIcon name={topic.icon} size={21} />
                  {topic.question}
                  <span aria-hidden="true" />
                </summary>
                <p>{content}</p>
              </details>
            );
          })}
        </div>
      </section>
    </main>
  );
}

async function loadFeaturedRooms() {
  return getDatabase()
    .select()
    .from(roomTypes)
    .orderBy(roomTypes.nightlyRateCents)
    .limit(4);
}

async function FeaturedRooms() {
  await connection();
  const rooms = await loadFeaturedRooms().catch((error) => {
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
          <Link
            href="#room-search"
            className="text-link"
            aria-label={`Check dates for ${room.name}`}
          >
            Check dates <HotelIcon name="arrow" size={16} />
          </Link>
        </RoomCard>
      ))}
    </div>
  );
}
