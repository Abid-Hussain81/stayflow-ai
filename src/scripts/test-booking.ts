import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { dateFromToday } from "@/lib/dates";

config({ path: ".env.local" });

async function main() {
  const [{ db, closeDatabase }, { bookings, roomTypes }, service] = await Promise.all([
    import("@/db"), import("@/db/schema"), import("@/services/booking.service"),
  ]);
  const owner = randomUUID();
  const other = randomUUID();
  const dates = { checkIn: dateFromToday(30), checkOut: dateFromToday(32) };
  const middle = dateFromToday(31);
  const id = randomUUID();
  let inserted = false;
  try {
    await db.insert(roomTypes).values({
      id, slug: "test-" + id, name: "Temporary test suite",
      description: "Booking service test", totalUnits: 2, nightlyRateCents: 15000,
      maxGuests: 2, isQuietZone: true, amenities: [], imageUrl: "/images/test.jpg",
    });
    inserted = true;
    const input = {
      ...dates, roomTypeId: id, guestName: "Test", guestEmail: "test@example.com",
      guestsCount: 2, specialRequests: "Crib",
    };
    const available = async (maxNightlyRateCents?: number) => {
      const rooms = await service.checkRoomAvailability({ ...dates, guests: 2, maxNightlyRateCents });
      return rooms.find(room => room.id === id)?.availableNow ?? 0;
    };
    assert.equal(await available(14999), 0);
    assert.equal(await available(15000), 2);
    await assert.rejects(service.createRoomHold({ ...input, checkIn: dateFromToday(-1) }, owner), /INVALID_STAY/);
    await assert.rejects(service.checkRoomAvailability({ ...dates, checkOut: dates.checkIn, guests: 2 }), /INVALID_STAY/);
    const first = await service.createRoomHold({ ...input, checkOut: middle }, owner);
    const second = await service.createRoomHold({ ...input, checkIn: middle }, other);
    assert.equal(first.expiresInMinutes, 30);
    assert.equal(first.hold.totalPriceCents, 15000);
    assert.equal(await available(), 1);
    assert.equal((await service.getRoomHold(first.hold.id, owner)).hold.specialRequests, "Crib");
    await assert.rejects(service.getRoomHold(first.hold.id, other), /NOT_FOUND/);
    await assert.rejects(service.confirmRoomHold(first.hold.id, other), /NOT_FOUND/);

    const race = await Promise.allSettled([
      service.createRoomHold(input, owner), service.createRoomHold(input, other),
    ]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    assert.match(String(race.find(r => r.status === "rejected")?.reason), /ROOM_UNAVAILABLE/);
    assert.equal(await available(), 0);
    await service.confirmRoomHold(first.hold.id, owner, "Late check-in");
    await assert.rejects(service.confirmRoomHold(first.hold.id, owner), /NOT_FOUND/);
    const [confirmed] = await db.select().from(bookings).where(eq(bookings.id, first.hold.id));
    assert.equal(confirmed.specialRequests, "Late check-in");
    assert.equal(confirmed.status, "CONFIRMED");
    await service.resetActiveHolds(owner);
    assert.equal((await service.getRoomHold(second.hold.id, other)).hold.status, "HOLD");
    await service.resetActiveHolds(other);
    assert.equal(await available(), 1);
    const expired = await service.createRoomHold(input, owner);
    await db.update(bookings).set({ expiresAt: new Date(0) }).where(eq(bookings.id, expired.hold.id));
    await assert.rejects(service.confirmRoomHold(expired.hold.id, owner), /NOT_FOUND/);
    assert.equal(await available(), 1);
    console.log("Booking tests passed: nightly inventory, race, ownership, expiry, dates, budget and requests.");
  } finally {
    try {
      if (inserted) {
        await db.delete(bookings).where(eq(bookings.roomTypeId, id));
        await db.delete(roomTypes).where(eq(roomTypes.id, id));
      }
    } finally {
      await closeDatabase();
    }
  }
}

main().catch((error: unknown) => {
  console.error("Booking service test failed:", error);
  process.exitCode = 1;
});
