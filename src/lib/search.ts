import { dateFromToday } from "@/lib/dates";
import type { SearchFilters } from "@/types/hotel";

export function readSearch(params: URLSearchParams): SearchFilters {
  const maxPrice = Number(params.get("maxPrice") ?? -1);
  return {
    checkIn: params.get("checkIn") || dateFromToday(1),
    checkOut: params.get("checkOut") || dateFromToday(3),
    guests: Math.min(4, Math.max(1, Number(params.get("guests")) || 2)),
    quietZone: params.get("quietZone") === "true",
    maxPrice: Number.isInteger(maxPrice) && maxPrice >= 0 ? maxPrice : undefined,
  };
}

export function searchQuery(filters: SearchFilters) {
  const params = new URLSearchParams({
    checkIn: filters.checkIn, checkOut: filters.checkOut,
    guests: String(filters.guests), quietZone: String(filters.quietZone),
  });
  if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
  return params;
}
