"use client";

import type { FormEvent } from "react";

export interface SearchFilters {
  checkIn: string;
  checkOut: string;
  guests: number;
  quietZone: boolean;
}

interface ClassicSearchBarProps {
  filters: SearchFilters;
  isSearching: boolean;
  onChange: (filters: SearchFilters) => void;
  onSubmit: () => void;
}

export function ClassicSearchBar({
  filters,
  isSearching,
  onChange,
  onSubmit,
}: ClassicSearchBarProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      className="grid gap-4 rounded-3xl bg-white p-5 shadow-xl shadow-stone-900/10 md:grid-cols-[1fr_1fr_0.65fr_auto]"
      onSubmit={handleSubmit}
    >
      <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
        Check-in
        <input
          className="rounded-xl border border-stone-300 px-4 py-3 text-stone-950 outline-none transition focus:border-stone-950"
          type="date"
          value={filters.checkIn}
          onChange={(event) =>
            onChange({ ...filters, checkIn: event.target.value })
          }
          required
        />
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
        Check-out
        <input
          className="rounded-xl border border-stone-300 px-4 py-3 text-stone-950 outline-none transition focus:border-stone-950"
          type="date"
          value={filters.checkOut}
          min={filters.checkIn}
          onChange={(event) =>
            onChange({ ...filters, checkOut: event.target.value })
          }
          required
        />
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-stone-700">
        Guests
        <select
          className="rounded-xl border border-stone-300 px-4 py-3 text-stone-950 outline-none transition focus:border-stone-950"
          value={filters.guests}
          onChange={(event) =>
            onChange({ ...filters, guests: Number(event.target.value) })
          }
        >
          {[1, 2, 3, 4, 5, 6].map((guestCount) => (
            <option key={guestCount} value={guestCount}>
              {guestCount} {guestCount === 1 ? "guest" : "guests"}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-end">
        <button
          className="h-[52px] w-full rounded-xl bg-stone-950 px-6 font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
          type="submit"
          disabled={isSearching}
        >
          {isSearching ? "Searching..." : "Search rooms"}
        </button>
      </div>

      <label className="flex items-center gap-3 text-sm font-medium text-stone-700 md:col-span-4">
        <input
          className="h-4 w-4 accent-stone-950"
          type="checkbox"
          checked={filters.quietZone}
          onChange={(event) =>
            onChange({ ...filters, quietZone: event.target.checked })
          }
        />
        Quiet Zone only
      </label>
    </form>
  );
}
