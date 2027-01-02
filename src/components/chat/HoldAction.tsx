"use client";

import { rememberHold } from "./ConciergeProvider";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { checkoutPath, requirementsFor } from "@/lib/room-matching";
import {
  parseBookingHoldResult,
  type RoomAvailabilityDTO,
  type SearchFilters,
} from "@/types/hotel";
import { BookingHoldSummary } from "./BookingHoldSummary";
import { useConcierge } from "./ConciergeProvider";

export function HoldAction({
  room,
  filters,
}: {
  room: RoomAvailabilityDTO;
  filters: SearchFilters;
}) {
  const { holds, setHolds } = useConcierge();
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
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn: filters.checkIn,
          checkOut: filters.checkOut,
          requirements: requirementsFor(filters),
          guestsCount: filters.guests,
          children: filters.children,
          roomTypeId: room.id,
          expectedTotalCents: room.totalPriceCents,
          guestName: values.get("name"),
          guestEmail: values.get("email"),
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setStale(true);
        setError(
          data.error === "SLEEPING_ARRANGEMENT_UNCONFIRMED"
            ? "Sleeping arrangements could not be verified. Please choose a different room."
            : data.error === "PRICE_CHANGED"
              ? "The rate changed. Review the new total before holding."
              : "This room is no longer available. Select another room.",
        );
        return;
      }
      const result = parseBookingHoldResult(data);
      if (!res.ok || !result) throw new Error();
      rememberHold(result.hold.expiresAt);
      setHolds((prev) => ({ ...prev, [key]: result }));
    } catch {
      setError(
        "Unable to place this hold. Please check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (holds[key]) return <BookingHoldSummary result={holds[key]} />;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
        {stale && <Link href={key}>Review availability</Link>}
        {!stale && (
          <button
            type="button"
            className="text-link py-2"
            aria-expanded={form}
            onClick={() => setForm(!form)}
          >
            {form ? "Cancel" : room.roomCount > 1 ? "Hold rooms" : "Hold room"}
          </button>
        )}
      </div>
      {form && !stale && (
        <form onSubmit={hold} className="space-y-2">
          <p className="text-xs">
            Details go directly to reservations. No payment is taken.
          </p>
          <input
            className="w-full rounded-lg border border-stone-300 p-2"
            name="name"
            aria-label="Guest name"
            placeholder="Full name"
            maxLength={120}
            required
          />
          <input
            className="w-full rounded-lg border border-stone-300 p-2"
            name="email"
            aria-label="Guest email"
            placeholder="Email"
            type="email"
            maxLength={254}
            required
          />
          <button
            disabled={busy}
            className="w-full rounded-lg bg-emerald-950 p-2 text-white"
          >
            {busy ? "Checking…" : "Confirm 30-minute hold"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-amber-900">
          {error}
        </p>
      )}
    </>
  );
}
