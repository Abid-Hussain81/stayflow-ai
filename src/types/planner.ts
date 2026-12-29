import { MAX_GUESTS } from "@/types/hotel";
import { z } from "zod";
import { roomAvailabilitySchema } from "@/types/hotel";

const amenity = z.string().trim().min(1).max(48).regex(/^[\p{L}\p{N} &'/-]+$/u);
export const preferences = z.object({
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  guests: z.number().int().min(1).max(MAX_GUESTS),
  quietZone: z.boolean(),
  maxPrice: z.number().int().min(0).max(100000).optional(),
  amenities: z.array(amenity).max(6).optional(),
}).strict();

export const plannerRequest = z.object({
  text: z.string().trim().min(1).max(1200),
  context: preferences.partial().optional(),
  lastQuestion: z.string().max(500).optional(),
}).strict();

// No price quotes, inventory, identifiers or free-form claims from the model.
export const intentSchema = z.object({
  action: z.enum(["search_rooms", "get_room_details", "check_availability", "price_recheck", "knowledge", "unsupported"]),
  dates: z.enum(["explicit", "today", "tomorrow", "this_weekend", "next_weekend", "ambiguous", "unchanged"]),
  checkIn: z.string().nullable(),
  checkOut: z.string().nullable(),
  nights: z.number().int().nullable(),
  guests: z.number().int().nullable(),
  budget: z.number().nullable(),
  currency: z.string().nullable(),
  quietZone: z.boolean().nullable(),
  amenities: z.array(z.string()).nullable(),
  roomName: z.string().nullable(),
  knowledgeQuery: z.string().nullable(),
  clearBudget: z.boolean(),
}).strict();
export type Intent = z.infer<typeof intentSchema>;
export type PlannerRequest = z.infer<typeof plannerRequest>;

export const planSchema = z.object({
  message: z.string().max(600),
  context: preferences.partial(),
  filters: preferences.optional(),
  results: z.array(z.object({
    room: roomAvailabilitySchema,
    differences: z.array(z.string()),
  })).max(8),
  facts: z.array(z.object({
    title: z.string(), content: z.string(), source: z.enum(["/#hotel-policies", "/#rooms"]),
  })).max(8),
});
export type Plan = z.infer<typeof planSchema>;
