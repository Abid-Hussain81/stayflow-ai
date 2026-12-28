import { guestOwner } from "@/lib/guest-session";
import { NextResponse } from "next/server";
import { z } from "zod";

import { confirmRoomHold } from "@/services/booking.service";

const confirmSchema = z.object({
  specialRequests: z.string().trim().max(1000).optional(),
  holdId: z.string().uuid(),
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

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const booking = await confirmRoomHold(parsed.data.holdId, await guestOwner(), parsed.data.specialRequests);
    return NextResponse.json({ booking });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ROOM_HOLD_EXPIRED_OR_NOT_FOUND"
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 },
      );
    }

    console.error("Booking confirmation failed", error);
    return NextResponse.json(
      { error: "BOOKING_CONFIRMATION_FAILED" },
      { status: 500 },
    );
  }
}
