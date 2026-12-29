"use client";

import Image from "next/image";

import { roomImage } from "@/data/rooms";
import { formatStayDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { RoomAvailabilityDTO } from "@/types/hotel";

export function CheckoutSummary({
  room,
  checkIn,
  checkOut,
  guests,
}: {
  room: RoomAvailabilityDTO;
  checkIn: string;
  checkOut: string;
  guests: number;
}) {
  const image = roomImage(room);

  return (
    <aside className="sticky top-[94px] rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="relative h-52 overflow-hidden rounded-2xl">
        <Image
          alt={room.name}
          className="object-cover"
          fill
          sizes="(max-width: 768px) 100vw, 33vw"
          src={image}
        />
      </div>

      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
        Reservation summary
      </p>
      <h2 className="mt-2 text-2xl font-semibold">{room.roomCount > 1 && room.roomCount + " × "}{room.name}</h2>
      {room.isQuietZone ? (
        <span className="mt-3 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
          Quiet Zone
        </span>
      ) : null}

      <dl className="mt-6 space-y-4 border-y border-stone-200 py-5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Check-in</dt>
          <dd className="font-medium">{formatStayDate(checkIn)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Check-out</dt>
          <dd className="font-medium">{formatStayDate(checkOut)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Guests</dt>
          <dd className="font-medium">
            {guests} {guests === 1 ? "guest" : "guests"}
          </dd>
        </div>
      </dl>

      <div className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <span className="text-stone-600">
            {room.roomCount > 1 && room.roomCount + " rooms × "}{formatCurrency(room.nightlyRateCents)} × {room.nights}{" "}
            {room.nights === 1 ? "night" : "nights"}
          </span>
          <span>{formatCurrency(room.totalPriceCents)}</span>
        </div>
        <div className="flex justify-between gap-4 text-stone-600">
          <span>Taxes &amp; fees</span>
          <span>$0 demo</span>
        </div>
      </div>

      <div className="mt-5 flex items-end justify-between border-t border-stone-200 pt-5">
        <span className="font-semibold">Total Due</span>
        <span className="text-2xl font-semibold">
          {formatCurrency(room.totalPriceCents)}
        </span>
      </div>
    </aside>
  );
}
