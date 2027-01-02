import type { RoomAvailabilityDTO, RoomRequirements, SearchFilters } from "@/types/hotel";

export function requirementsFor({ quietZone, maxPrice, amenities, singleRoom, separateBeds, exactOnly }: RoomRequirements) {
  return { quietZone, maxPrice, amenities, singleRoom, separateBeds, exactOnly };
}

export function differences(
  room: Pick<RoomAvailabilityDTO, "roomCount" | "nightlyRateCents" | "isQuietZone" | "amenities">,
  filters: RoomRequirements,
) {
  const notes: string[] = [];
  if (filters.singleRoom && room.roomCount !== 1) notes.push("Requires multiple rooms");
  // No room in this catalog has a verified independent adult bed layout.
  if (filters.separateBeds) notes.push("Separate beds unverified");
  if (filters.quietZone && !room.isQuietZone) notes.push("Outside the Quiet Zone");
  if (filters.maxPrice !== undefined && room.nightlyRateCents * room.roomCount > filters.maxPrice * 100) {
    notes.push("Above your nightly budget");
  }
  for (const requested of filters.amenities ?? []) {
    const words = requested.toLowerCase().split(/\s+/);
    const found = room.amenities.some(value => {
      const terms = value.toLowerCase().split(/\s+/);
      return words.every(word => terms.includes(word));
    });
    if (!found) notes.push(requested + " availability unknown");
  }
  return notes;
}

export function checkoutPath(room: RoomAvailabilityDTO, filters: Pick<SearchFilters, "checkIn" | "checkOut" | "guests" | "children">) {
  return "/checkout?" + new URLSearchParams({
    roomId: room.id, roomSlug: room.slug, checkIn: filters.checkIn, checkOut: filters.checkOut,
    ...(filters.children ? { children: String(filters.children) } : {}),
    guests: String(filters.guests), quotedTotal: String(room.totalPriceCents),
  });
}
