"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { useConcierge } from "../chat/ConciergeProvider";
import { Comparison } from "../chat/Comparison";
import { RefinementPanel } from "./RefinementPanel";
import { Sheet } from "../Sheet";
import { formatStayDate, nightsBetween } from "@/lib/dates";
import { ClassicSearchBar } from "@/components/search/ClassicSearchBar";
import { RoomGrid } from "@/components/search/RoomGrid";
import { checkoutPath } from "@/lib/room-matching";
import { readSearch, searchQuery } from "@/lib/search";
import type { RoomAvailabilityDTO, SearchFilters } from "@/types/hotel";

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
  const { offer, holds, setContext, busy } = useConcierge();
  const roomId = useSearchParams().get("roomId");
  function stayQuery(stay: SearchFilters) {
    const params = searchQuery(stay);
    if (roomId) params.set("roomId", roomId);
    return params.toString();
  }
  const query = stayQuery(filters);
  const match =
    !roomId && ai && offer?.filters && searchQuery(offer.filters).toString() === query
      ? offer.results
      : undefined;
  const [editing, edit] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setContext(filters);
  }, [filters, setContext]);
  const [draftFilters, setDraftFilters] = useState(filters);
  const [rooms, setRooms] = useState<RoomAvailabilityDTO[]>([]);
  const [loaded, setLoaded] = useState("");
  const isLoading = loaded !== query;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (match) return;
    const controller = new AbortController();

    fetch(`/api/rooms/search?${query}`, {
      cache: "no-store",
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
  }, [match, attempt, query]);

  const allResults = match ?? rooms.map((room) => ({ room, differences: [] }));
  const lowest = useSearchParams().get("lowest") === "1" && ai;
  const exact = allResults.filter((item) => !item.differences.length);
  const minimum = Math.min(...exact.map((item) => item.room.totalPriceCents));
  const results =
    lowest && exact.length
      ? exact.filter((item) => item.room.totalPriceCents === minimum)
      : exact;
  const nights = nightsBetween(filters.checkIn, filters.checkOut);
  const classic = "/rooms?" + query;
  function submitFilters(next: SearchFilters) {
    edit(false);
    if (stayQuery(next).toString() !== query) setLoaded("");
    routerPush("/rooms?" + stayQuery(next) + (ai ? "&mode=ai" : ""));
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
  function openEditor() {
    setDraftFilters(filters);
    edit(true);
  }
  const preferences = [
    filters.children
      ? filters.children + (filters.children === 1 ? " child" : " children")
      : null,
    filters.singleRoom && "One room only",
    filters.separateBeds && "Separate beds required",
    filters.exactOnly && "Exact matches only",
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
      </div>
      {roomId && (
        <button className="text-link" onClick={() => routerPush("/rooms?" + searchQuery(filters) + (ai ? "&mode=ai" : ""))}>
          Show all rooms for this stay
        </button>
      )}
      {ai && <RefinementPanel filters={filters} lowest={lowest} />}
      {match && !filters.exactOnly && !filters.singleRoom && !filters.separateBeds &&
        !exact.length && match.length > 0 && (
          <section className="summary" aria-label="Other options">
            <div>
              <strong>Alternatives only</strong>
              <p>Change your requirements before selecting one of these rooms.</p>
              <Comparison preview={{ filters, results: match }} />
            </div>
          </section>
        )}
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
            reviewFirst={!!roomId}
            onSelect={selectRoom}
          />
        )}
      </div>
    </main>
  );
}
