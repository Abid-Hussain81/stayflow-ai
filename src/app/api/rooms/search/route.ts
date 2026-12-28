import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { checkRoomAvailability } from "@/services/booking.service";

const searchSchema = z.object({
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.coerce.number().int().min(1).max(4).default(2),
  maxPrice: z.coerce.number().int().min(0).max(100000).optional(),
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
    const rooms = await checkRoomAvailability({
      checkIn: parsed.data.checkIn,
      checkOut: parsed.data.checkOut,
      guests: parsed.data.guests,
      maxNightlyRateCents: parsed.data.maxPrice !== undefined
        ? parsed.data.maxPrice * 100
        : undefined,
      quietZoneOnly: parsed.data.quietZone === "true",
    });

    return NextResponse.json({ rooms });
  } catch (error) {
    if (
      error instanceof Error &&
      ["INVALID_CHECKIN", "INVALID_CHECKOUT", "INVALID_STAY_DATES"].includes(
        error.message,
      )
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Room search failed", error);
    return NextResponse.json(
      { error: "ROOM_SEARCH_FAILED" },
      { status: 500 },
    );
  }
}
