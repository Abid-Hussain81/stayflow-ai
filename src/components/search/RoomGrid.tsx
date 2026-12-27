"use client";

export interface AvailableRoom {
  id: string;
  slug: string;
  name: string;
  description: string;
  totalUnits: number;
  nightlyRateCents: number;
  maxGuests: number;
  isQuietZone: boolean;
  amenities: string[];
  imageUrl: string;
  availableNow: number;
  nights: number;
  totalPriceCents: number;
}

interface RoomGridProps {
  rooms: AvailableRoom[];
  isSearching: boolean;
  hasSearched: boolean;
  error: string | null;
  onHold: (room: AvailableRoom) => void;
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function RoomGrid({
  rooms,
  isSearching,
  hasSearched,
  error,
  onHold,
}: RoomGridProps) {
  if (isSearching) {
    return (
      <p className="py-16 text-center text-stone-500">Checking live availability...</p>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
        {error}
      </div>
    );
  }

  if (hasSearched && rooms.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <h2 className="text-xl font-semibold text-stone-950">
          No rooms available
        </h2>
        <p className="mt-2 text-stone-600">
          Try different dates or remove the Quiet Zone filter.
        </p>
      </div>
    );
  }

  if (!hasSearched) {
    return null;
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {rooms.map((room) => (
        <article
          className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
          key={room.id}
        >
          <div className="flex h-44 items-end bg-gradient-to-br from-emerald-900 to-stone-700 p-6">
            <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-stone-900">
              {room.availableNow} available
            </span>
          </div>
          <div className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold text-stone-950">
                  {room.name}
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  Up to {room.maxGuests} guests
                  {room.isQuietZone ? " · Quiet Zone" : ""}
                </p>
              </div>
              <p className="text-right text-lg font-semibold text-stone-950">
                {formatCurrency(room.nightlyRateCents)}
                <span className="block text-xs font-normal text-stone-500">
                  per night
                </span>
              </p>
            </div>
            <p className="mt-4 text-stone-600">{room.description}</p>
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
            <div className="mt-6 flex items-center justify-between border-t border-stone-200 pt-5">
              <div>
                <p className="text-sm text-stone-500">
                  {room.nights} {room.nights === 1 ? "night" : "nights"}
                </p>
                <p className="text-xl font-semibold text-stone-950">
                  {formatCurrency(room.totalPriceCents)} total
                </p>
              </div>
              <button
                className="rounded-xl bg-stone-950 px-5 py-3 font-semibold text-white transition hover:bg-stone-800"
                type="button"
                onClick={() => onHold(room)}
              >
                Hold room
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
