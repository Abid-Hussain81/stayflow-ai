"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { roomGallery } from "@/data/rooms";
import { formatCurrency } from "@/lib/format";
import { sleepingCapacity } from "@/lib/occupancy";
import { readSearch, searchQuery } from "@/lib/search";
import { nightsBetween } from "@/lib/dates";
import { MAX_GUESTS, roomAvailabilitySchema, type BookingHoldResultDTO, type RoomAvailabilityDTO } from "@/types/hotel";
import { HotelIcon } from "../HotelIcon";
import { StayDates } from "./StayDates";

type Room = BookingHoldResultDTO["room"];

function Gallery({ room }: { room: Room }) {
  const photos = roomGallery(room);
  const [index, select] = useState(0);
  const [failed, markFailed] = useState<string[]>([]);
  const current = photos[index];
  return (
    <figure className="room-gallery">
      <div className="room-frame">
        {failed.includes(current.src) ? <span>Photo unavailable</span> : (
          <Image src={current.src} alt={current.label} fill sizes="(max-width: 900px) 100vw, 740px"
            loading="eager" className="object-cover" onError={() => markFailed(old => [...old, current.src])} />
        )}
        {photos.length > 1 && <>
          <button aria-label="Previous photo" onClick={() => select((index + photos.length - 1) % photos.length)}>‹</button>
          <button aria-label="Next photo" onClick={() => select((index + 1) % photos.length)}>›</button>
        </>}
      </div>
      <figcaption>
        {photos.map(({ src, label }, i) => (
          <button key={src} aria-pressed={i === index} aria-label={"Show " + label} onClick={() => select(i)}>
            {failed.includes(src) ? i + 1 : <Image src={src} alt="" fill sizes="84px" className="object-cover"
              onError={() => markFailed(old => [...old, src])} />}
          </button>
        ))}
        <span aria-live="polite">{index + 1} / {photos.length} · Illustrative photos</span>
      </figcaption>
    </figure>
  );
}

// The parent keys this component by the entire query. A prior quote cannot
// remain actionable while the guest changes their stay.
function Quote({ query, id }: { query: string; id: string }) {
  const router = useRouter();
  const [attempt, retry] = useState(0);
  const [quote, setQuote] = useState<RoomAvailabilityDTO | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/rooms/search?" + query, {
          cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
        });
        if (response.status === 400) {
          if (!request.signal.aborted) setError("Please check your dates and guest count.");
          return;
        }
        if (!response.ok) throw new Error();
        const rooms = roomAvailabilitySchema.array().max(1).parse((await response.json()).rooms);
        const room = rooms[0];
        const stay = readSearch(new URLSearchParams(query));
        if (room && (room.id !== id || room.nights !== nightsBetween(stay.checkIn, stay.checkOut) ||
            room.roomCount > room.availableNow ||
            room.totalPriceCents !== room.nightlyRateCents * room.nights * room.roomCount)) throw new Error();
        if (!request.signal.aborted) setQuote(room ?? null);
      } catch {
        if (!request.signal.aborted) setError("We couldn’t verify availability. Please try again.");
      }
    }
    void load();
    return () => request.abort();
  }, [attempt, query, id]);

  if (error) return <div role="alert">{error} <button className="text-link" onClick={() => {
    setError("");
    retry(n => n + 1);
  }}>Retry</button></div>;
  if (quote === undefined) return <p role="status">Checking availability…</p>;
  if (!quote) return <p role="status">No verified match for this room. Try other dates or view all rooms with your filters.</p>;
  return <>
    <div role="status" className="stay-quote">
      <p>{formatCurrency(quote.nightlyRateCents)} × {quote.roomCount} {quote.roomCount === 1 ? "room" : "rooms"} × {quote.nights} {quote.nights === 1 ? "night" : "nights"}</p>
      <div className="line"><strong>Stay total</strong><strong>{formatCurrency(quote.totalPriceCents)}</strong></div>
    </div>
    <button className="btn" onClick={() => router.push("/rooms?" + query)}>
      Review this stay <HotelIcon name="arrow" size={17} />
    </button>
    <small>No room is held or payment taken at this step.</small>
  </>;
}

export function RoomDetails({ room }: { room: Room }) {
  const params = useSearchParams();
  const [stay, setStay] = useState(() => readSearch(new URLSearchParams(params.toString())));
  const capacity = sleepingCapacity(room);
  const query = searchQuery(stay);
  const all = "/rooms?" + query;
  query.set("roomId", room.id);
  const children = stay.children ?? 0;
  const restrictions = [
    stay.quietZone && "Quiet Zone",
    stay.maxPrice != null && "Up to $" + stay.maxPrice + "/night",
    stay.singleRoom && "One room only", stay.exactOnly && "Exact matches only",
    stay.separateBeds && "Separate beds required", ...(stay.amenities ?? []),
  ].filter(Boolean);
  function update(next: typeof stay) {
    setStay(next);
    window.history.replaceState(null, "", "?" + searchQuery(next));
  }
  return (
    <main className="wrap room-overview">
      <Link href="/#rooms" className="text-link">← Rooms &amp; suites</Link>
      <h1>{room.name}</h1>
      <div className="room-specs">
        <HotelIcon name="bed" />{capacity ? "Sleeps " + capacity + " per room" : "Capacity unverified"}
        {room.isQuietZone && <><HotelIcon name="moon" size={18} /> Quiet Zone</>}
      </div>
      <div className="room-layout">
        <Gallery room={room} />
        <section className="stay-panel" aria-label="Your stay">
          <h2>From <strong>{formatCurrency(room.nightlyRateCents)}</strong> per room / night</h2>
          <div className="bar">
            <StayDates checkIn={stay.checkIn} checkOut={stay.checkOut} onChange={dates => update({ ...stay, ...dates })} />
            <label className="guest-field">Total guests
              <select value={stay.guests} onChange={e => update({ ...stay, guests: Number(e.target.value) })}>
                {Array.from({length: MAX_GUESTS}, (_, i) => i + 1).map(n =>
                  <option key={n} disabled={n <= children} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="guest-field">Children included
              <select value={children} onChange={e => update({ ...stay, children: Number(e.target.value) })}>
                {Array.from({length: MAX_GUESTS}, (_, i) => i).filter(n => n < stay.guests).map(n =>
                  <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          {!!restrictions.length && <p>{restrictions.join(" · ")}</p>}
          <Quote key={query.toString()} query={query.toString()} id={room.id} />
          <Link className="text-link" href={all}>View all rooms for these dates</Link>
        </section>
        <section className="room-facts">
          <h2>Inside the room</h2>
          <p>{room.description}</p>
          <ul>{room.amenities.map(name => <li key={name}>{name}</li>)}</ul>
          <h2>Sleeping arrangements</h2>
          <p>{capacity ? capacity + " standard sleeping places per room. " : "Sleeping capacity is unverified. "}
            Separate beds are not confirmed. Each child needs a standard sleeping place.
            {room.amenities.includes("Toddler Daybed") && " The toddler daybed and crib are excluded from capacity because eligibility is unverified."}
          </p>
        </section>
      </div>
    </main>
  );
}
