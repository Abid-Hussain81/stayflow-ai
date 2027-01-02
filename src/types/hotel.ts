import { z } from "zod";

export const MAX_GUESTS = 8;

export interface RoomAvailabilityDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  totalUnits: number;
  nightlyRateCents: number;
  maxGuests: number;
  isQuietZone: boolean;
  amenities: string[];
  imageUrl: string;
  roomCount: number;
  availableNow: number;
  nights: number;
  totalPriceCents: number;
}

export interface BookingHoldDTO {
  id: string;
  roomTypeId: string;
  guestName: string;
  guestEmail: string;
  roomCount: number;
  guestsCount: number;
  checkIn: string;
  checkOut: string;
  totalPriceCents: number;
  status: "HOLD";
  expiresAt: string;
  specialRequests: string | null;
  createdAt: string;
}

export interface BookingHoldResultDTO {
  room: Omit<RoomAvailabilityDTO, "roomCount" | "availableNow" | "nights" | "totalPriceCents">;
  hold: BookingHoldDTO;
  roomName: string;
  roomSlug: string;
  expiresInMinutes: number;
}

export const roomRequirements = z.object({
  exactOnly: z.boolean().optional(),
  singleRoom: z.boolean().optional(),
  separateBeds: z.boolean().optional(),
  quietZone: z.boolean(),
  maxPrice: z.number().int().min(0).max(100000).optional(),
  amenities: z.array(z.string().trim().min(1).max(48).regex(/^[\p{L}\p{N} &'/-]+$/u)).max(6).optional(),
}).strict();
export type RoomRequirements = z.infer<typeof roomRequirements>;

export interface SearchFilters extends RoomRequirements {
  checkIn: string;
  checkOut: string;
  guests: number;
  children?: number;
}

export const holdInputSchema = z.object({
  requirements: roomRequirements.optional(),
  roomTypeId: z.string().uuid(),
  expectedTotalCents: z.number().int().nonnegative(),
  guestName: z.string().trim().min(1).max(120),
  guestEmail: z.string().trim().email().max(254),
  specialRequests: z.string().trim().max(1000).optional(),
  guestsCount: z.number().int().min(1).max(MAX_GUESTS),
  children: z.number().int().min(0).max(MAX_GUESTS - 1).optional(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
}).refine(input => (input.children ?? 0) < input.guestsCount);

export const roomAvailabilitySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  totalUnits: z.number(),
  nightlyRateCents: z.number().int().nonnegative(),
  maxGuests: z.number().int().positive(),
  isQuietZone: z.boolean(),
  amenities: z.array(z.string()),
  imageUrl: z.string(),
  roomCount: z.number().int().positive(),
  availableNow: z.number().int().positive(),
  nights: z.number().int().positive().max(365),
  totalPriceCents: z.number().int().nonnegative(),
});

export const bookingHoldSchema = z.object({
  id: z.string(),
  roomTypeId: z.string(),
  guestName: z.string(),
  guestEmail: z.string(),
  roomCount: z.number().int().positive(),
  guestsCount: z.number(),
  checkIn: z.string(),
  checkOut: z.string(),
  totalPriceCents: z.number(),
  status: z.literal("HOLD"),
  expiresAt: z.string(),
  specialRequests: z.string().nullable(),
  createdAt: z.string(),
});

export const bookingHoldResultSchema = z.object({
  room: roomAvailabilitySchema.omit({ roomCount: true, availableNow: true, nights: true, totalPriceCents: true }),
  hold: bookingHoldSchema,
  roomName: z.string(),
  roomSlug: z.string(),
  expiresInMinutes: z.number(),
});

export const availabilityInputSchema = z.object({
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  guests: z.number().int().min(1).max(MAX_GUESTS),
  quietZoneOnly: z.boolean().optional(),
  maxPrice: z.number().int().nonnegative().max(100000).optional(),
});

export function parseRoomAvailabilityArray(value: unknown) {
  const parsed = z.array(roomAvailabilitySchema).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseBookingHoldResult(value: unknown) {
  const parsed = bookingHoldResultSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
