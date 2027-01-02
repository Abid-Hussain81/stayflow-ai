import { MAX_GUESTS } from "@/types/hotel";
import { logSearchFailure } from "@/lib/search-diagnostics";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { checkAvailability, priceRecheck } from "@/services/room-tools";
import { differences } from "@/lib/room-matching";

const searchSchema = z.object({
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.coerce.number().int().min(1).max(MAX_GUESTS).default(2),
  children: z.coerce.number().int().min(0).max(MAX_GUESTS - 1).optional(),
  maxPrice: z.coerce.number().int().min(0).max(100000).optional(),
  roomId: z.uuid().optional(),
  exactOnly: z.literal("true").transform(() => true).optional(),
  singleRoom: z.literal("true").transform(() => true).optional(),
  separateBeds: z.literal("true").transform(() => true).optional(),
  quietZone: z.enum(["true", "false"]).optional(),
});

export async function GET(request: NextRequest) {
  const parsed = searchSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const { roomId, quietZone, ...input } = parsed.data;
    const filters = { ...input, quietZone: quietZone === "true", amenities: request.nextUrl.searchParams.getAll("amenity") };
    const rooms = roomId
      ? [await priceRecheck({ stay: filters, roomId })].filter(room => room !== null)
      : await checkAvailability(filters);
    return NextResponse.json({ rooms: rooms.filter(room => !differences(room, filters).length) });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "INVALID_FILTERS" }, { status: 400 });
    if (
      error instanceof Error &&
      ["INVALID_CHECKIN", "INVALID_CHECKOUT", "INVALID_STAY_DATES"].includes(
        error.message,
      )
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    logSearchFailure("availability", error);
    return NextResponse.json(
      { error: "ROOM_SEARCH_FAILED" },
      { status: 500 },
    );
  }
}
