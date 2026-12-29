"use client";

import { RoomCard } from "@/components/search/RoomCard";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatStayDate } from "@/lib/dates";
import { checkoutPath } from "@/lib/room-matching";
import { searchQuery } from "@/lib/search";
import { parseBookingHoldResult, type RoomAvailabilityDTO, type SearchFilters } from "@/types/hotel";
import type { Plan } from "@/types/planner";
import { BookingHoldSummary } from "./BookingHoldSummary";
import { useConcierge } from "./ConciergeProvider";

function HoldAction({ room, filters }: { room: RoomAvailabilityDTO; filters: SearchFilters }) {
  const { holds, setHolds, setOpen } = useConcierge();
  const key = checkoutPath(room, filters);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  async function hold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/bookings/hold", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn: filters.checkIn, checkOut: filters.checkOut, guestsCount: filters.guests,
          roomTypeId: room.id, expectedTotalCents: room.totalPriceCents,
          guestName: values.get("name"), guestEmail: values.get("email"),
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setStale(true);
        setError(data.error === "PRICE_CHANGED" ? "The rate changed. Review the new total before holding." : "This room is no longer available. Select another room.");
        return;
      }
      const result = parseBookingHoldResult(data);
      if (!res.ok || !result) throw new Error();
      setHolds(prev => ({ ...prev, [key]: result }));
    } catch {
      setError("Unable to place this hold. Please check your details and try again.");
    } finally {
      setBusy(false);
    }
  }
  if (holds[key]) return <BookingHoldSummary result={holds[key]} onBrowse={() => setOpen(false)} />;
  return <>
    <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
      <Link href={key} onClick={() => setOpen(false)} className="rounded-lg bg-emerald-950 px-4 py-3 text-white">
        {stale ? "Review availability" : room.roomCount > 1 ? "Review rooms" : "Review room"}
      </Link>
      {!stale && <button type="button" className="py-2 text-emerald-900 underline" aria-expanded={form}
        onClick={() => setForm(!form)}>{form ? "Cancel" : room.roomCount > 1 ? "Hold rooms" : "Hold room"}</button>}
    </div>
    {form && !stale && <form onSubmit={hold} className="space-y-2">
      <p className="text-xs">Details go directly to reservations. No payment is taken.</p>
      <input className="w-full rounded-lg border border-stone-300 p-2" name="name" aria-label="Guest name" placeholder="Full name" maxLength={120} required />
      <input className="w-full rounded-lg border border-stone-300 p-2" name="email" aria-label="Guest email" placeholder="Email" type="email" maxLength={254} required />
      <button disabled={busy} className="w-full rounded-lg bg-emerald-950 p-2 text-white">{busy ? "Checking…" : "Confirm 30-minute hold"}</button>
    </form>}
    {error && <p role="alert" className="text-amber-900">{error}</p>}
  </>;
}

export function RoomOptionsCard({ plan }: { plan: Plan }) {
  const { setOpen } = useConcierge();
  const f = plan.filters;
  if (!f) return null;
  const dates = formatStayDate(f.checkIn) + " – " + formatStayDate(f.checkOut);
  return <div className="space-y-3">
    <div className="rounded-xl bg-[#e9f1eb] p-3 text-xs leading-5 text-emerald-950">
      <p className="font-semibold">{dates}</p>
      <p>{[f.guests + (f.guests === 1 ? " guest" : " guests"), f.quietZone && "Quiet Zone",
        f.maxPrice != null && "Up to $" + f.maxPrice + "/night", ...f.amenities ?? []].filter(Boolean).join(" · ")}</p>
      <Link href={"/rooms?" + searchQuery(f)} onClick={() => setOpen(false)} className="font-semibold underline">Edit search</Link>
    </div>
    {plan.results.map(({room, differences}) => (
      <RoomCard key={room.id} room={room} offer={room} notes={differences}>
        <HoldAction room={room} filters={f} />
      </RoomCard>
    ))}
  </div>;
}
