"use client";

import { HotelIcon } from "@/components/HotelIcon";
import { MAX_GUESTS } from "@/types/hotel";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { searchQuery } from "@/lib/search";
import { StayDates } from "./StayDates";
import { dateFromToday } from "@/lib/dates";
import type { SearchFilters } from "@/types/hotel";

export type { SearchFilters } from "@/types/hotel";

interface ClassicSearchBarProps {
  filters?: SearchFilters;
  onChange?: (filters: SearchFilters) => void;
  onSubmit?: (filters: SearchFilters) => void;
  isSearching?: boolean;
  compact?: boolean;
}

export function ClassicSearchBar({
  filters,
  onChange,
  onSubmit,
  isSearching = false,
  compact = false,
}: ClassicSearchBarProps) {
  const router = useRouter();
  const [internalFilters, setInternalFilters] = useState<SearchFilters>({
    checkIn: dateFromToday(1),
    checkOut: dateFromToday(3),
    guests: 2,
    quietZone: false,
  });
  const [initialRequirements] = useState(filters);
  const currentFilters = filters ?? internalFilters;

  function updateFilters(nextFilters: SearchFilters) {
    if (filters && onChange) {
      onChange(nextFilters);
    } else {
      setInternalFilters(nextFilters);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (onSubmit) {
      onSubmit(currentFilters);
      return;
    }

    const params = searchQuery(currentFilters);
    router.push(`/rooms?${params.toString()}`);
  }

  return (
    <form className={compact ? "bar compact" : "bar"} onSubmit={handleSubmit}>
      <StayDates
        checkIn={currentFilters.checkIn}
        checkOut={currentFilters.checkOut}
        onChange={(dates) => updateFilters({ ...currentFilters, ...dates })}
      />

      <label className="guest-field">
        <HotelIcon name="guests" />
        Guests
        <select
          className="min-w-0 w-full rounded-md border border-stone-300 px-3 py-3 text-stone-950 outline-none transition focus:border-emerald-900"
          value={currentFilters.guests}
          onChange={(event) =>
            updateFilters({
              ...currentFilters,
              guests: Number(event.target.value),
              children: undefined,
            })
          }
        >
          {Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).map(
            (guestCount) => (
              <option key={guestCount} value={guestCount}>
                {guestCount} {guestCount === 1 ? "guest" : "guests"}
              </option>
            ),
          )}
        </select>
      </label>

      <label className="quiet">
        <input
          className="h-4 w-4 accent-emerald-900"
          type="checkbox"
          checked={currentFilters.quietZone}
          onChange={(event) =>
            updateFilters({
              ...currentFilters,
              quietZone: event.target.checked,
            })
          }
        />
        Quiet Zone rooms only
      </label>

      {(["singleRoom", "separateBeds", "exactOnly"] as const).map(key =>
        (initialRequirements?.[key] || currentFilters[key]) && (
          <label className="quiet" key={key}>
            <input type="checkbox" checked={!!currentFilters[key]}
              onChange={event => updateFilters({ ...currentFilters, [key]: event.target.checked || undefined })} />
            {key === "singleRoom" ? "One room only" : key === "separateBeds" ? "Separate beds required" : "Exact matches only"}
          </label>
        ),
      )}
      <button className="btn" type="submit" disabled={isSearching}>
        <HotelIcon name="search" size={19} />
        {isSearching ? "Searching…" : compact ? "Update search" : "Search"}
      </button>
      {currentFilters.guests > 4 && (
        <p
          role="status"
          className="col-span-full rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
        >
          Each room sleeps up to 4. We’ll check for rooms of the same type and
          show one total for all {currentFilters.guests} guests.
        </p>
      )}
      {(currentFilters.maxPrice !== undefined ||
        !!currentFilters.amenities?.length) && (
        <div className="col-span-full flex flex-wrap items-center gap-2 text-sm">
          <span className="text-stone-600">Preferences</span>
          {currentFilters.maxPrice !== undefined && (
            <button
              type="button"
              className="text-link bg-emerald-50 px-3 py-2 text-emerald-950"
              onClick={() =>
                updateFilters({ ...currentFilters, maxPrice: undefined })
              }
            >
              Up to ${currentFilters.maxPrice}/night &times;
            </button>
          )}
          {currentFilters.amenities?.map((item, i) => (
            <button
              key={i}
              type="button"
              className="text-link bg-emerald-50 px-3 py-2 text-emerald-950"
              onClick={() =>
                updateFilters({
                  ...currentFilters,
                  amenities: currentFilters.amenities?.filter(
                    (_, n) => n !== i,
                  ),
                })
              }
            >
              {item} &times;
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
