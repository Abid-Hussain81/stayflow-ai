import { MAX_GUESTS } from "@/types/hotel";
import { z } from "zod";
import { roomAvailabilitySchema, roomRequirements } from "@/types/hotel";

export const preferences = roomRequirements.extend({
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  guests: z.number().int().min(1).max(MAX_GUESTS),
  children: z.number().int().min(0).max(MAX_GUESTS - 1).optional(),
}).strict();

export const plannerRequest = z.object({
  text: z.string().trim().min(1).max(1200),
  context: preferences.partial().optional(),
  lastQuestion: z.string().max(500).optional(),
}).strict();

// No price quotes, inventory, identifiers or free-form claims from the model.
export const intentSchema = z.object({
  exactOnly: z.boolean().nullable().optional(),
  singleRoom: z.boolean().nullable().optional(),
  separateBeds: z.boolean().nullable().optional(),
  budgetBasis: z.enum(["nightly", "stay"]).nullable().optional(),
  scope: z.enum(["compare", "commit"]).optional(),
  action: z.enum(["search_rooms", "get_room_details", "check_availability", "price_recheck", "knowledge", "unsupported"]),
  dates: z.enum(["explicit", "today", "tomorrow", "this_weekend", "next_weekend", "ambiguous", "unchanged"]),
  checkIn: z.string().nullable(),
  checkOut: z.string().nullable(),
  nights: z.number().int().nullable(),
  guests: z.number().int().nullable(),
  adults: z.number().int().nullable().optional(),
  children: z.number().int().nullable().optional(),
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

const results = z.array(z.object({
  room: roomAvailabilitySchema,
  differences: z.array(z.string()),
})).max(8);

export const planSchema = z.object({
  rejected: z.boolean().optional(),
  exploratory: z.boolean().optional(),
  comparison: z.object({ filters: preferences, results }).optional(),
  message: z.string().max(600),
  context: preferences.partial(),
  filters: preferences.optional(),
  results,
  facts: z.array(z.object({
    title: z.string(), content: z.string(), source: z.enum(["/#hotel-policies", "/#rooms"]),
  })).max(8),
}).refine(plan => (!plan.comparison || plan.exploratory === true) && (!plan.exploratory || (!plan.filters && !plan.results.length)), "Comparison cannot also commit results");
export type Plan = z.infer<typeof planSchema>;
