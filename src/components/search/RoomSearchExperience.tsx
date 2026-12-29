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

const desktop = "(min-width:769px)";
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
  const { offer, holds, setContext, setOpen, busy } = useConcierge();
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
  const [sheetFor, show] = useState<typeof offer | null>(null);
  const sheet = sheetFor === offer;
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setContext(filters);
    setOpen(false);
  }, [filters, setContext, setOpen]);
  const [draftFilters, setDraftFilters] = useState(filters);
  const [rooms, setRooms] = useState<RoomAvailabilityDTO[]>([]);
  const [loaded, setLoaded] = useState("");
  const isLoading = loaded !== query;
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
        if (controller.signal.aborted) return;
        setError(null);
        setRooms(data.rooms ?? []);
      })
      .catch((fetchError: unknown) => {
        if (
          controller.signal.aborted ||
          (fetchError instanceof DOMException &&
            fetchError.name === "AbortError")
        ) {
          return;
        }
        setRooms([]);
        setError(
          fetchError instanceof TypeError
            ? "We couldn’t connect. Check your connection and try again."
            : fetchError instanceof Error
              ? fetchError.message
              : "Unable to load live availability.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoaded(query);
        }
      });

    return () => controller.abort();
  }, [filters, match, attempt, query]);

  const allResults = match ?? rooms.map((room) => ({ room, differences: [] }));
  const lowest = useSearchParams().get("lowest") === "1" && ai;
  const exact = allResults.filter((item) => !item.differences.length);
  const minimum = Math.min(...exact.map((item) => item.room.totalPriceCents));
  const results =
    lowest && exact.length
      ? exact.filter((item) => item.room.totalPriceCents === minimum)
      : allResults;
  const nights = nightsBetween(filters.checkIn, filters.checkOut);
  const classic = "/rooms?" + query;
  function submitFilters(next: SearchFilters) {
    edit(false);
    if (searchQuery(next).toString() !== query) setLoaded("");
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
    if (lowest) params.set("lowest", "1");
    routerPush("/checkout?" + params + (ai ? "&mode=ai" : ""));
  }
  const returnClassic = () => routerPush(classic);
  function openEditor() {
    setDraftFilters(filters);
    edit(true);
  }
  const preferences = [
    filters.quietZone && "Quiet Zone",
    filters.maxPrice != null && "Up to $" + filters.maxPrice + "/night",
    ...(filters.amenities ?? []),
  ].filter(Boolean);
  return (
    <main className={"wrap availability" + (ai ? " workspace" : "")}>
      <header className="line">
        <h1>Choose your room</h1>
        <span role="status">
          {!match && (isLoading || error)
            ? ""
            : results.length +
              " " +
              (results.length === 1 ? "option" : "options")}
        </span>
        <button
          className="text-link"
          onClick={() => routerPush(ai ? classic : classic + "&mode=ai")}
        >
          {ai ? "Return to classic search" : "Plan with AI"}
        </button>
      </header>
      <div className="summary line">
        <div>
          <strong>
            {nights > 0
              ? formatStayDate(filters.checkIn) +
                " – " +
                formatStayDate(filters.checkOut)
              : "Check your dates"}
          </strong>
          <span>
            {" "}
            · {nights} {nights === 1 ? "night" : "nights"} · {filters.guests}{" "}
            {filters.guests === 1 ? "guest" : "guests"}
          </span>
          {lowest && (
            <button
              className="text-link lowest"
              onClick={() => routerPush(classic + "&mode=ai")}
            >
              Lowest total · Show all
            </button>
          )}
          {!!preferences.length && (
            <span className="preferences">{preferences.join(" · ")}</span>
          )}
        </div>
        <button
          className="text-link"
          aria-haspopup="dialog"
          onClick={openEditor}
        >
          Edit search
        </button>
        {ai && (
          <button className="btn refine" onClick={() => show(offer)}>
            Refine with concierge
          </button>
        )}
      </div>
      {editing && (
        <Sheet label="Edit search" variant="editor" close={() => edit(false)}>
          <header className="line">
            <h2>Edit search</h2>
            <button
              className="close"
              aria-label="Close editor"
              onClick={() => edit(false)}
            >
              ×
            </button>
          </header>
          <ClassicSearchBar
            compact
            filters={draftFilters}
            onChange={setDraftFilters}
            onSubmit={submitFilters}
          />
        </Sheet>
      )}
      <div className="columns" aria-busy={ai && busy}>
        {ai && wide && (
          <aside className="side">
            <ChatPanel workspace onClassic={returnClassic} />
          </aside>
        )}
        {ai && !wide && sheet && (
          <Sheet
            variant="refinement"
            label="Refine with concierge"
            close={() => show(null)}
          >
            <ChatPanel
              workspace
              close={() => show(null)}
              onClassic={returnClassic}
            />
          </Sheet>
        )}
        {!match && isLoading ? (
          <div className="loading" role="status">
            Checking availability…
            <div />
            <div />
          </div>
        ) : !match && error ? (
          <p className="empty" role="alert">
            {error}{" "}
            <button
              className="text-link"
              onClick={() => {
                setError(null);
                setLoaded("");
                retry(attempt + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : (
          <RoomGrid
            key={query}
            results={results}
            filters={filters}
            onSelect={selectRoom}
          />
        )}
      </div>
    </main>
  );
}
