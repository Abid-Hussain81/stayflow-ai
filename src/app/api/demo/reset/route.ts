import { releaseCheckouts } from "@/services/payment.service";
import { guestOwner } from "@/lib/guest-session";
import { NextResponse } from "next/server";

import { resetActiveHolds } from "@/services/booking.service";

export async function POST() {
  try {
    const owner = await guestOwner();
    const cancelled = await resetActiveHolds(owner);
    const released = await releaseCheckouts(owner);
    return NextResponse.json({ cancelled: cancelled.length + released });
  } catch {
    console.error("Demo hold reset failed");
    return NextResponse.json(
      { error: "DEMO_RESET_FAILED" },
      { status: 500 },
    );
  }
}
