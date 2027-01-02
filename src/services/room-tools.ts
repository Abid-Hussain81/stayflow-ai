import { sleepingCapacity } from "@/lib/occupancy";
import { z } from "zod";
import { getDatabase } from "@/db";
import { roomTypes } from "@/db/schema";
import { preferences } from "@/types/planner";
import { roomAvailabilitySchema } from "@/types/hotel";
import { checkRoomAvailability } from "@/services/booking.service";
import { differences } from "@/lib/room-matching";
import { dateFromToday, nightsBetween } from "@/lib/dates";

const stay = preferences.refine(f => (f.children ?? 0) < f.guests && f.checkIn >= dateFromToday(0) &&
  nightsBetween(f.checkIn, f.checkOut) >= 1 && nightsBetween(f.checkIn, f.checkOut) <= 365,
  "Invalid stay dates");
const detail = roomAvailabilitySchema.pick({
  name: true, amenities: true, description: true, isQuietZone: true, maxGuests: true,
});
const detailsInput = z.object({ name: z.string().trim().min(1).max(100).optional() }).strict();

export async function getRoomDetails(input: z.input<typeof detailsInput>) {
  const { name } = detailsInput.parse(input);
  const rows = await getDatabase().select({
    slug: roomTypes.slug, name: roomTypes.name, description: roomTypes.description, amenities: roomTypes.amenities,
    isQuietZone: roomTypes.isQuietZone, maxGuests: roomTypes.maxGuests,
  }).from(roomTypes).limit(32);
  return z.array(detail.extend({ standardPlaces: z.number().optional() })).parse(rows.map(room => ({ ...room, standardPlaces: sleepingCapacity(room) }))).filter(room => !name || room.name.toLowerCase().includes(name.toLowerCase()));
}

export async function checkAvailability(input: z.input<typeof stay>) {
  const { checkIn, checkOut, guests, children } = stay.parse(input);
  const rows = await checkRoomAvailability({ checkIn, checkOut, guests, children });
  return z.array(roomAvailabilitySchema).parse(rows);
}

export async function searchRooms(input: z.input<typeof stay>, load = checkAvailability) {
  const filters = stay.parse(input);
  const rooms = await load(filters);
  const ranked = rooms.map(room => ({ room, differences: differences(room, filters) }))
    .sort((a, b) => a.differences.length - b.differences.length ||
      a.room.totalPriceCents - b.room.totalPriceCents);
  const exact = ranked.filter(result => !result.differences.length);
  return exact.length || filters.exactOnly || filters.singleRoom || filters.separateBeds ? exact.slice(0, 8) : ranked.slice(0, 3);
}

const quote = z.object({ stay: preferences, roomId: z.uuid() }).strict();
export async function priceRecheck(input: z.input<typeof quote>) {
  const { stay, roomId } = quote.parse(input);
  return (await checkAvailability(stay)).find(room => room.id === roomId) ?? null;
}
