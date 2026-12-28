"use client";

import Link from "next/link";

import { searchQuery } from "@/lib/search";
import { formatCurrency } from "@/lib/format";
import type { RoomAvailabilityDTO } from "@/types/hotel";

interface RoomOptionsCardProps {
  rooms: RoomAvailabilityDTO[];
  checkIn: string;
  checkOut: string;
  guests: number;
  maxPrice?: number;
  quietZoneOnly?: boolean;
  onBrowse: () => void;
}

export function RoomOptionsCard({
  rooms,
  checkIn,
  checkOut,
  guests,
  maxPrice,
  quietZoneOnly,
  onBrowse,
}: RoomOptionsCardProps) {
  const query = searchQuery({ checkIn, checkOut, guests, quietZone: !!quietZoneOnly, maxPrice });
  const browse = (
    <Link href={`/rooms?${query}`} onClick={onBrowse} className="block text-sm font-medium text-emerald-900 underline">
      {rooms.length ? "Compare all matching rooms" : "Adjust dates or budget"}
    </Link>
  );
  if (rooms.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
        No rooms match those dates and guest preferences.
        {browse}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {browse}
      {rooms.slice(0, 3).map((room) => (
        <article
          className="rounded-2xl border border-stone-200 bg-white p-4"
          key={room.id}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-stone-950">{room.name}</h3>
              <p className="mt-1 text-xs text-stone-500">
                Up to {room.maxGuests} guests · {room.nights} nights
              </p>
            </div>
            <p className="text-right text-sm font-semibold text-stone-950">
              {formatCurrency(room.nightlyRateCents)}
              <span className="block text-[10px] font-normal text-stone-500">
                per night
              </span>
            </p>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
            <p className="text-sm font-semibold text-stone-950">
              {formatCurrency(room.totalPriceCents)} total
            </p>
            <Link
              className="rounded-lg bg-emerald-950 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900"
              onClick={onBrowse}
              href={`/checkout?roomId=${room.id}&roomSlug=${encodeURIComponent(room.slug)}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
            >
              Select &amp; Checkout
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
