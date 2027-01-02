import { limitRequest } from "@/lib/request-limit";
import { guestOwner } from "@/lib/guest-session";
import { NextResponse } from "next/server";
import { holdInputSchema } from "@/types/hotel";

import { createRoomHold } from "@/services/booking.service";

export async function POST(request: Request) {
  const limited = limitRequest(request, "hold");
  if (limited) return limited;
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_REQUEST_BODY" },
      { status: 400 },
    );
  }

  const parsed = holdInputSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await createRoomHold(parsed.data, await guestOwner());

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
          "PRICE_CHANGED",
          "ROOM_REQUIREMENTS_CHANGED",
          "GUEST_COUNT_EXCEEDS_ROOM_CAPACITY",
          "SLEEPING_ARRANGEMENT_UNCONFIRMED",
        ].includes(error.message)
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 409 },
        );
      }
    }

    console.error("Room hold failed");
    return NextResponse.json(
      { error: "ROOM_HOLD_FAILED" },
      { status: 500 },
    );
  }
}
