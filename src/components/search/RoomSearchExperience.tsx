"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { useConcierge } from "../chat/ConciergeProvider";
import { ChatPanel } from "../chat/ConciergeWidget";
import { Sheet } from "../Sheet";
import { formatStayDate, nightsBetween } from "@/lib/dates";
import { ClassicSearchBar } from "@/components/search/ClassicSearchBar";
import { RoomGrid } from "@/components/search/RoomGrid";
import { checkoutPath } from "@/lib/room-matching";
import { readSearch, searchQuery } from "@/lib/search";
import type { RoomAvailabilityDTO, SearchFilters } from "@/types/hotel";

const desktop = "(min-width:1081px)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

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
      ai={searchParams.get("mode") === "ai"}
      filters={filters}
      routerPush={(path) => router.push(path)}
    />
  );
}

function RoomSearchContent({
  ai,
  filters,
  routerPush,
}: {
  ai: boolean;
  filters: SearchFilters;
  routerPush: (path: string) => void;
}) {
  const { offer, holds, setContext, setOpen } = useConcierge();
  const query = searchQuery(filters).toString();
  const match =
    ai && offer?.filters && searchQuery(offer.filters).toString() === query
      ? offer.results
      : undefined;
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(desktop).matches,
    () => false,
  );
  const [editing, edit] = useState(false);
  const [sheet, show] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setContext(filters);
    setOpen(false);
  }, [filters, setContext, setOpen]);
  const [draftFilters, setDraftFilters] = useState(filters);
  const [rooms, setRooms] = useState<RoomAvailabilityDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (match) return;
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
          throw new Error(
            response.status === 400
              ? "Check the dates and guest count. Stays must be 1 to 365 nights."
              : "Unable to load live availability.",
          );
        }
        setRooms(data.rooms ?? []);
      })
      .catch((fetchError: unknown) => {
        if (
          fetchError instanceof DOMException &&
          fetchError.name === "AbortError"
        ) {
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
  }, [filters, match, attempt]);

  const results = match ?? rooms.map((room) => ({ room, differences: [] }));
  const nights = nightsBetween(filters.checkIn, filters.checkOut);
  const classic = "/rooms?" + query;
  function submitFilters(next: SearchFilters) {
    edit(false);
    routerPush("/rooms?" + searchQuery(next) + (ai ? "&mode=ai" : ""));
  }
  function selectRoom(room: RoomAvailabilityDTO) {
    const path = checkoutPath(room, filters);
    const params = new URLSearchParams(path.split("?")[1]);
    searchQuery(filters).forEach((value, key) => {
      if (key === "amenity") params.append(key, value);
      else params.set(key, value);
    });
    if (holds[path] && Date.parse(holds[path].hold.expiresAt) > Date.now())
      params.set("holdId", holds[path].hold.id);
    routerPush("/checkout?" + params + (ai ? "&mode=ai" : ""));
  }
  const returnClassic = () => routerPush(classic);
  return (
    <main className={"wrap availability" + (ai ? " workspace" : "")}>
      <header className="line">
        <h1>{ai ? "Your stay" : "Rooms & suites"}</h1>
        <button
          className="text-link"
          onClick={() => routerPush(ai ? classic : classic + "&mode=ai")}
        >
          {ai ? "Return to classic search" : "Plan with AI"}
        </button>
      </header>
      {ai && (
        <div className="summary line">
          <div>
            {nights > 0
              ? formatStayDate(filters.checkIn) +
                " – " +
                formatStayDate(filters.checkOut) +
                " · " +
                nights +
                (nights === 1 ? " night" : " nights")
              : "Check your dates"}{" "}
            · {filters.guests} {filters.guests === 1 ? "guest" : "guests"}
            <p>
              {[
                filters.quietZone && "Quiet Zone",
                filters.maxPrice != null &&
                  "Up to $" + filters.maxPrice + "/night",
                ...(filters.amenities ?? []),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button
            className="text-link"
            aria-expanded={editing}
            onClick={() => edit(!editing)}
          >
            {editing ? "Close editor" : "Edit search"}
          </button>
          <button className="btn refine" onClick={() => show(true)}>
            Refine with AI
          </button>
        </div>
      )}
      {(!ai || editing) && (
        <ClassicSearchBar
          compact
          filters={draftFilters}
          isSearching={!match && isLoading}
          onChange={(next) => {
            setDraftFilters(next);
            if (next.guests !== draftFilters.guests) submitFilters(next);
          }}
          onSubmit={submitFilters}
        />
      )}
      <div className="columns">
        {ai && wide && (
          <aside className="side">
            <ChatPanel workspace onClassic={returnClassic} />
          </aside>
        )}
        {ai && !wide && sheet && (
          <Sheet label="Refine with AI" close={() => show(false)}>
            <ChatPanel
              workspace
              close={() => show(false)}
              onClassic={returnClassic}
            />
          </Sheet>
        )}
        {!match && isLoading ? (
          <p className="loading" role="status">
            Checking availability…
          </p>
        ) : !match && error ? (
          <p role="alert">
            {error}{" "}
            <button
              className="text-link"
              onClick={() => {
                setError(null);
                setIsLoading(true);
                retry(attempt + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : (
          <RoomGrid
            key={JSON.stringify(results)}
            results={results}
            filters={filters}
            onSelect={selectRoom}
          />
        )}
      </div>
    </main>
  );
}
