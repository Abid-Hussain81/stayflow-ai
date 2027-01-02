import { dateFromToday } from "@/lib/dates";
import type { SearchFilters } from "@/types/hotel";

export function readSearch(params: URLSearchParams): SearchFilters {
  const maxPrice = Number(params.get("maxPrice") ?? -1);
  return {
    checkIn: params.get("checkIn") || dateFromToday(1),
    checkOut: params.get("checkOut") || dateFromToday(3),
    guests: Number(params.get("guests") ?? 2),
    ...(params.has("children") ? { children: Number(params.get("children")) } : {}),
    ...(params.get("exactOnly") === "true" && { exactOnly: true }),
    ...(params.get("singleRoom") === "true" && { singleRoom: true }),
    ...(params.get("separateBeds") === "true" && { separateBeds: true }),
    quietZone: params.get("quietZone") === "true",
    amenities: params.getAll("amenity").slice(0, 6),
    maxPrice: Number.isInteger(maxPrice) && maxPrice >= 0 ? maxPrice : undefined,
  };
}

export function searchQuery(filters: SearchFilters) {
  const params = new URLSearchParams({
    checkIn: filters.checkIn, checkOut: filters.checkOut,
    guests: String(filters.guests), quietZone: String(filters.quietZone),
  });
  for (const key of ["exactOnly", "singleRoom", "separateBeds"] as const) {
    if (filters[key]) params.set(key, "true");
  }
  if (filters.children !== undefined) params.set("children", String(filters.children));
  if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
  for (const amenity of filters.amenities ?? []) params.append("amenity", amenity);
  return params;
}
