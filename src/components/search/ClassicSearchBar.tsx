"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { searchQuery } from "@/lib/search";
import { addDays, dateFromToday } from "@/lib/dates";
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
    <form
      className={
        compact
          ? "grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.65fr_0.8fr_0.8fr_auto]"
          : "grid gap-4 sm:grid-cols-2"
      }
      onSubmit={handleSubmit}
    >
      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-stone-700">
        Check-in Date
        <input
          className="min-w-0 w-full rounded-xl border border-stone-300 px-3 py-3 text-stone-950 outline-none transition focus:border-emerald-900"
          type="date"
          min={dateFromToday(0)}
          value={currentFilters.checkIn}
          onChange={(event) =>
            updateFilters({
              ...currentFilters,
              checkIn: event.target.value,
              checkOut: currentFilters.checkOut <= event.target.value
                ? addDays(event.target.value, 1)
                : currentFilters.checkOut,
            })
          }
          required
        />
      </label>

      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-stone-700">
        Check-out Date
        <input
          className="min-w-0 w-full rounded-xl border border-stone-300 px-3 py-3 text-stone-950 outline-none transition focus:border-emerald-900"
          type="date"
          min={addDays(currentFilters.checkIn, 1)}
          max={addDays(currentFilters.checkIn, 365)}
          value={currentFilters.checkOut}
          onChange={(event) =>
            updateFilters({
              ...currentFilters,
              checkOut: event.target.value,
            })
          }
          required
        />
      </label>

      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-stone-700">
        Guests
        <select
          className="min-w-0 w-full rounded-xl border border-stone-300 px-3 py-3 text-stone-950 outline-none transition focus:border-emerald-900"
          value={currentFilters.guests}
          onChange={(event) =>
            updateFilters({
              ...currentFilters,
              guests: Number(event.target.value),
            })
          }
        >
          {[1, 2, 3, 4].map((guestCount) => (
            <option key={guestCount} value={guestCount}>
              {guestCount} {guestCount === 1 ? "guest" : "guests"}
            </option>
          ))}
        </select>
      </label>

      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-stone-700">
        Max $ / night
        <input
          className="w-full rounded-xl border border-stone-300 px-3 py-3 text-stone-950 focus:border-emerald-900"
          type="number"
          min={0}
          max={100000}
          placeholder="Any price"
          value={currentFilters.maxPrice ?? ""}
          onChange={(event) => updateFilters({
            ...currentFilters,
            maxPrice: event.target.value === "" ? undefined : Number(event.target.value),
          })}
        />
      </label>

      <label className="flex items-center gap-3 text-sm font-medium text-stone-700">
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
        Quiet Zone Only
      </label>

      <button
        className="h-[52px] self-end rounded-xl bg-emerald-950 px-6 font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
        type="submit"
        disabled={isSearching}
      >
        {isSearching ? "Searching..." : "Search rooms"}
      </button>
    </form>
  );
}
