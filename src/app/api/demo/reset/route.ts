import { guestOwner } from "@/lib/guest-session";
import { NextResponse } from "next/server";

import { resetActiveHolds } from "@/services/booking.service";

export async function POST() {
  try {
    const cancelled = await resetActiveHolds(await guestOwner());
    return NextResponse.json({ cancelled: cancelled.length });
  } catch (error) {
    console.error("Demo hold reset failed", error);
    return NextResponse.json(
      { error: "DEMO_RESET_FAILED" },
      { status: 500 },
    );
  }
}
