import assert from "node:assert/strict";

import { config } from "dotenv";
import { eq } from "drizzle-orm";

config({ path: ".env.local" });

async function main() {
  const [{ db, closeDatabase }, { bookings, roomTypes }, bookingService] =
    await Promise.all([
      import("@/db"),
      import("@/db/schema"),
      import("@/services/booking.service"),
    ]);

  const testSlug = "booking-service-smoke-test";
  const testDates = {
    checkIn: "2027-02-12",
    checkOut: "2027-02-14",
  };

  let testRoom: { id: string } | undefined;

  try {
    const existingRoom = await db
      .select({ id: roomTypes.id })
      .from(roomTypes)
      .where(eq(roomTypes.slug, testSlug))
      .limit(1);

    if (existingRoom[0]) {
      await db
        .delete(bookings)
        .where(eq(bookings.roomTypeId, existingRoom[0].id));
      await db.delete(roomTypes).where(eq(roomTypes.id, existingRoom[0].id));
    }

    const [room] = await db
      .insert(roomTypes)
      .values({
        slug: testSlug,
        name: "Booking Service Smoke Test",
        description: "Temporary room used to verify booking-domain behavior.",
        totalUnits: 1,
        nightlyRateCents: 15000,
        maxGuests: 2,
        isQuietZone: true,
        amenities: ["Test"],
        imageUrl: "/images/test.jpg",
      })
      .returning();
    testRoom = room;

    const availableBefore = await bookingService.checkRoomAvailability({
      ...testDates,
      guests: 2,
    });
    assert(availableBefore.some((candidate) => candidate.id === room.id));

    const result = await bookingService.createRoomHold({
      roomTypeId: room.id,
      guestName: "Test Guest",
      guestEmail: "test@example.com",
      guestsCount: 2,
      ...testDates,
    });

    assert.equal(result.expiresInMinutes, 15);
    assert.equal(result.hold.status, "HOLD");

    const availableDuringHold =
      await bookingService.checkRoomAvailability({
        ...testDates,
        guests: 2,
      });
    assert(!availableDuringHold.some((candidate) => candidate.id === room.id));

    await bookingService.resetActiveHolds();

    const concurrentResults = await Promise.allSettled([
      bookingService.createRoomHold({
        roomTypeId: room.id,
        guestName: "Concurrent Guest One",
        guestEmail: "concurrent-one@example.com",
        guestsCount: 2,
        ...testDates,
      }),
      bookingService.createRoomHold({
        roomTypeId: room.id,
        guestName: "Concurrent Guest Two",
        guestEmail: "concurrent-two@example.com",
        guestsCount: 2,
        ...testDates,
      }),
    ]);
    assert.equal(
      concurrentResults.filter((result) => result.status === "fulfilled")
        .length,
      1,
    );
    assert.equal(
      concurrentResults.filter((result) => result.status === "rejected")
        .length,
      1,
    );

    await bookingService.resetActiveHolds();

    const availableAfterReset =
      await bookingService.checkRoomAvailability({
        ...testDates,
        guests: 2,
      });
    assert(availableAfterReset.some((candidate) => candidate.id === room.id));

    console.log("Booking service smoke test passed.");
  } finally {
    try {
      if (testRoom) {
        await db
          .delete(bookings)
          .where(eq(bookings.roomTypeId, testRoom.id));
        await db.delete(roomTypes).where(eq(roomTypes.id, testRoom.id));
      }
    } finally {
      await closeDatabase();
    }
  }
}

main().catch((error: unknown) => {
  console.error("Booking service smoke test failed:", error);
  process.exitCode = 1;
});
