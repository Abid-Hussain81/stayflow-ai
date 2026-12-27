import { NextResponse } from "next/server";
import { z } from "zod";

import { createRoomHold } from "@/services/booking.service";

const holdSchema = z.object({
  roomTypeId: z.string().uuid(),
  guestName: z.string().trim().min(1).max(120),
  guestEmail: z.string().trim().email().max(254),
  guestsCount: z.coerce.number().int().min(1).max(6),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_REQUEST_BODY" },
      { status: 400 },
    );
  }

  const parsed = holdSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await createRoomHold(parsed.data);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (
        [
          "INVALID_CHECKIN",
          "INVALID_CHECKOUT",
          "INVALID_STAY_DATES",
          "INVALID_GUEST_COUNT",
          "INVALID_GUEST_DETAILS",
        ].includes(error.message)
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 },
        );
      }

      if (error.message === "ROOM_NOT_FOUND") {
        return NextResponse.json(
          { error: error.message },
          { status: 404 },
        );
      }

      if (
        [
          "ROOM_UNAVAILABLE_OR_HELD",
          "GUEST_COUNT_EXCEEDS_ROOM_CAPACITY",
        ].includes(error.message)
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 409 },
        );
      }
    }

    console.error("Room hold failed", error);
    return NextResponse.json(
      { error: "ROOM_HOLD_FAILED" },
      { status: 500 },
    );
  }
}
