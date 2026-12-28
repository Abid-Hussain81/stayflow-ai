"use client";

import Image from "next/image";
import { useState } from "react";

import { roomImage } from "@/data/rooms";
import { formatStayDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { RoomAvailabilityDTO } from "@/types/hotel";

interface RoomGridProps {
  rooms: RoomAvailabilityDTO[];
  isLoading: boolean;
  error: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  onSelect: (room: RoomAvailabilityDTO) => void;
}

function RoomDetailInspector({
  room,
  checkIn,
  checkOut,
  guests,
  onClose,
  onSelect,
}: {
  room: RoomAvailabilityDTO;
  checkIn: string;
  checkOut: string;
  guests: number;
  onClose: () => void;
  onSelect: (room: RoomAvailabilityDTO) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-stone-950/45 p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${room.name} details`}
    >
      <div className="h-full w-full max-w-xl overflow-y-auto rounded-3xl bg-[#f7f5f0] shadow-2xl">
        <div className="relative h-72">
          <Image
            alt={room.name}
            className="object-cover"
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            src={roomImage(room)}
          />
          <button
            className="absolute right-4 top-4 rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-stone-900 shadow"
            type="button"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
                {room.isQuietZone ? "Quiet Zone Suite" : "Boutique Suite"}
              </p>
              <h2 className="mt-2 text-3xl font-semibold">{room.name}</h2>
            </div>
            <p className="text-right text-lg font-semibold">
              {formatCurrency(room.nightlyRateCents)}
              <span className="block text-xs font-normal text-stone-500">
                per night
              </span>
            </p>
          </div>

          <p className="mt-5 leading-7 text-stone-600">{room.description}</p>

          <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <span className="block text-xs text-stone-500">Max occupancy</span>
              <span className="mt-1 block font-semibold">
                Up to {room.maxGuests} guests
              </span>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <span className="block text-xs text-stone-500">Stay</span>
              <span className="mt-1 block font-semibold">
                {room.nights} {room.nights === 1 ? "night" : "nights"}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <h3 className="font-semibold">Amenities</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {room.amenities.map((amenity) => (
                <span
                  className="rounded-full bg-white px-3 py-2 text-xs text-stone-700"
                  key={amenity}
                >
                  {amenity}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-stone-200 pt-6">
            <h3 className="font-semibold">Stay policies</h3>
            <p className="mt-3 text-sm leading-6 text-stone-600">
              Check-in is from 3:00 PM. Direct-booking guests receive 1:00 PM
              late checkout when available. Complimentary crib setup is available
              on request. A room hold expires after 30 minutes.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-600">
              {formatStayDate(checkIn)} — {formatStayDate(checkOut)} · {guests}{" "}
              {guests === 1 ? "guest" : "guests"}
            </p>
            <div className="mt-3 flex items-end justify-between gap-4">
              <p className="text-sm text-stone-500">
                {room.nights} × {formatCurrency(room.nightlyRateCents)}
              </p>
              <p className="text-2xl font-semibold">
                {formatCurrency(room.totalPriceCents)}
              </p>
            </div>
            <button
              className="mt-5 w-full rounded-xl bg-emerald-950 px-5 py-3 font-semibold text-white transition hover:bg-emerald-900"
              type="button"
              onClick={() => onSelect(room)}
            >
              Select Room &amp; Proceed to Checkout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RoomGrid({
  rooms,
  isLoading,
  error,
  checkIn,
  checkOut,
  guests,
  onSelect,
}: RoomGridProps) {
  const [selectedRoom, setSelectedRoom] =
    useState<RoomAvailabilityDTO | null>(null);

  if (isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            className="h-96 animate-pulse rounded-3xl bg-stone-200"
            key={item}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
        {error}
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center">
        <h2 className="text-2xl font-semibold">No rooms available</h2>
        <p className="mt-3 text-stone-600">
          Try different dates, increase your budget or remove the Quiet Zone filter.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {rooms.map((room) => (
          <article
            className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
            key={room.id}
          >
            <div className="relative h-64">
              <Image
                alt={room.name}
                className="object-cover"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                src={roomImage(room)}
              />
              <span className="absolute bottom-4 left-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-stone-900">
                {room.availableNow} available
              </span>
            </div>

            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">{room.name}</h2>
                  <p className="mt-1 text-sm text-stone-500">
                    Up to {room.maxGuests} guests
                    {room.isQuietZone ? " · Quiet Zone" : ""}
                  </p>
                </div>
                <p className="text-right text-lg font-semibold">
                  {formatCurrency(room.nightlyRateCents)}
                  <span className="block text-xs font-normal text-stone-500">
                    per night
                  </span>
                </p>
              </div>

              <p className="mt-4 text-sm leading-6 text-stone-600">
                {room.description}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {room.amenities.map((amenity) => (
                  <span
                    className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-700"
                    key={amenity}
                  >
                    {amenity}
                  </span>
                ))}
              </div>

              <div className="mt-6 flex items-end justify-between border-t border-stone-200 pt-5">
                <div>
                  <p className="text-xs text-stone-500">
                    {room.nights} {room.nights === 1 ? "night" : "nights"}
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    {formatCurrency(room.totalPriceCents)} total
                  </p>
                </div>
                <button
                  className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold transition hover:border-emerald-900 hover:text-emerald-900"
                  type="button"
                  onClick={() => setSelectedRoom(room)}
                >
                  View Details &amp; Select
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {selectedRoom ? (
        <RoomDetailInspector
          room={selectedRoom}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          onClose={() => setSelectedRoom(null)}
          onSelect={onSelect}
        />
      ) : null}
    </>
  );
}
