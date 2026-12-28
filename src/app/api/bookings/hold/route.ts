import { guestOwner } from "@/lib/guest-session";
import { NextResponse } from "next/server";
import { z } from "zod";

import { POST as createHold } from "@/app/api/bookings/holds/route";
import { getRoomHold } from "@/services/booking.service";

export const POST = createHold;

const holdQuerySchema = z.object({
  holdId: z.string().uuid(),
});

export async function GET(request: Request) {
  const parsed = holdQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await getRoomHold(parsed.data.holdId, await guestOwner());
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ROOM_HOLD_NOT_FOUND"
    ) {
      return NextResponse.json(
        { error: "ROOM_HOLD_NOT_FOUND" },
        { status: 404 },
      );
    }

    console.error("Room hold lookup failed", error);
    return NextResponse.json(
      { error: "ROOM_HOLD_LOOKUP_FAILED" },
      { status: 500 },
    );
  }
}
