"use client";

import type { FormEvent } from "react";

import type { AvailableRoom } from "@/components/search/RoomGrid";

export interface RoomHoldResult {
  hold: {
    id: string;
    roomTypeId: string;
    guestName: string;
    guestEmail: string;
    guestsCount: number;
    checkIn: string;
    checkOut: string;
    totalPriceCents: number;
    status: "HOLD";
    expiresAt: string;
  };
  roomName: string;
  expiresInMinutes: number;
}

interface RoomHoldPanelProps {
  room: AvailableRoom;
  checkIn: string;
  checkOut: string;
  guests: number;
  isHolding: boolean;
  error: string | null;
  result: RoomHoldResult | null;
  onSubmit: (guestName: string, guestEmail: string) => Promise<void>;
  onClose: () => void;
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function formatExpiration(expiresAt: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(expiresAt));
}

export function RoomHoldPanel({
  room,
  checkIn,
  checkOut,
  guests,
  isHolding,
  error,
  result,
  onSubmit,
  onClose,
}: RoomHoldPanelProps) {
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await onSubmit(
      String(form.get("guestName") ?? ""),
      String(form.get("guestEmail") ?? ""),
    );
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Hold this room
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-stone-950">
            {room.name}
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            {checkIn} to {checkOut} · {guests}{" "}
            {guests === 1 ? "guest" : "guests"} ·{" "}
            {formatCurrency(room.totalPriceCents)}
          </p>
        </div>
        <button
          className="rounded-full px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"
          type="button"
          onClick={onClose}
        >
          Close
        </button>
      </div>

      {result ? (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
          <h3 className="text-lg font-semibold">
            Room held for {result.expiresInMinutes} minutes
          </h3>
          <p className="mt-2 text-sm">
            Your hold expires at {formatExpiration(result.hold.expiresAt)}.
            Complete payment before then to confirm the booking.
          </p>
        </div>
      ) : (
        <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
            Guest name
            <input
              className="rounded-xl border border-stone-300 px-4 py-3 text-stone-950 outline-none transition focus:border-stone-950"
              name="guestName"
              autoComplete="name"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
            Email
            <input
              className="rounded-xl border border-stone-300 px-4 py-3 text-stone-950 outline-none transition focus:border-stone-950"
              name="guestEmail"
              type="email"
              autoComplete="email"
              required
            />
          </label>
          {error ? (
            <p className="text-sm text-red-700 md:col-span-2">{error}</p>
          ) : null}
          <button
            className="rounded-xl bg-emerald-900 px-6 py-3 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 md:col-span-2"
            type="submit"
            disabled={isHolding}
          >
            {isHolding ? "Holding room..." : "Hold room for 15 minutes"}
          </button>
        </form>
      )}
    </section>
  );
}
