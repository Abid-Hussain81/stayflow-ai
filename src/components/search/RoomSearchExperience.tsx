"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ClassicSearchBar } from "@/components/search/ClassicSearchBar";
import { RoomGrid } from "@/components/search/RoomGrid";
import { readSearch, searchQuery } from "@/lib/search";
import type {
  RoomAvailabilityDTO,
  SearchFilters,
} from "@/types/hotel";

export function RoomSearchExperience() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => readSearch(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  return (
    <RoomSearchContent
      key={searchParams.toString()}
      filters={filters}
      routerPush={(path) => router.push(path)}
    />
  );
}

function RoomSearchContent({
  filters,
  routerPush,
}: {
  filters: SearchFilters;
  routerPush: (path: string) => void;
}) {
  const [draftFilters, setDraftFilters] = useState(filters);
  const [rooms, setRooms] = useState<RoomAvailabilityDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const params = searchQuery(filters);

    fetch(`/api/rooms/search?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json()) as {
          rooms?: RoomAvailabilityDTO[];
          error?: unknown;
        };
        if (!response.ok) {
          throw new Error(response.status === 400 ? "Check the dates, guest count and budget. Stays must be 1 to 365 nights." : "Unable to load live availability.");
        }
        setRooms(data.rooms ?? []);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === "AbortError") {
          return;
        }
        setRooms([]);
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Unable to load live availability.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [filters]);

  function submitFilters(nextFilters: SearchFilters) {
    const params = searchQuery(nextFilters);
    routerPush(`/rooms?${params.toString()}`);
  }

  function selectRoom(room: RoomAvailabilityDTO) {
    const params = new URLSearchParams({
      roomId: room.id,
      roomSlug: room.slug,
      checkIn: filters.checkIn,
      checkOut: filters.checkOut,
      guests: String(filters.guests),
    });
    routerPush(`/checkout?${params.toString()}`);
  }


  return (
    <main className="min-h-screen bg-[#f7f5f0] px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">
            Live direct-booking availability
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            Rooms &amp; Suites
          </h1>
          <p className="mt-3 max-w-2xl text-stone-600">
            Refine your stay, compare the full room details, and proceed to a
            30-minute exclusive hold.
          </p>
        </header>

        <div className="lg:sticky lg:top-[73px] lg:z-30">
          <ClassicSearchBar
            compact
            filters={draftFilters}
            isSearching={isLoading}
            onChange={setDraftFilters}
            onSubmit={submitFilters}
          />
        </div>

        <RoomGrid
          rooms={rooms}
          isLoading={isLoading}
          error={error}
          checkIn={filters.checkIn}
          checkOut={filters.checkOut}
          guests={filters.guests}
          onSelect={selectRoom}
        />
      </div>
    </main>
  );
}
