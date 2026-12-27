import { and, eq, gt, lt, or, sql, type SQLWrapper } from "drizzle-orm";

import { db } from "@/db";
import { bookings, roomTypes } from "@/db/schema";

export const ROOM_HOLD_DURATION_MINUTES = 15;

export interface AvailabilityParams {
  checkIn: string;
  checkOut: string;
  guests: number;
  maxNightlyRateCents?: number;
  quietZoneOnly?: boolean;
}

export interface RoomHoldInput {
  roomTypeId: string;
  guestName: string;
  guestEmail: string;
  guestsCount: number;
  checkIn: string;
  checkOut: string;
}

function parseDate(value: string, fieldName: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`INVALID_${fieldName.toUpperCase()}`);
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`INVALID_${fieldName.toUpperCase()}`);
  }

  return date;
}

function validateStay(checkIn: string, checkOut: string) {
  const checkInDate = parseDate(checkIn, "checkIn");
  const checkOutDate = parseDate(checkOut, "checkOut");

  if (checkOutDate <= checkInDate) {
    throw new Error("INVALID_STAY_DATES");
  }

  const nights = Math.round(
    (checkOutDate.getTime() - checkInDate.getTime()) /
      (1000 * 60 * 60 * 24),
  );

  return { nights };
}

function validateGuests(guests: number) {
  if (!Number.isInteger(guests) || guests < 1) {
    throw new Error("INVALID_GUEST_COUNT");
  }
}

function activeBookingCondition(
  roomTypeId: SQLWrapper | string,
  checkIn: string,
  checkOut: string,
) {
  return and(
    eq(bookings.roomTypeId, roomTypeId),
    lt(bookings.checkIn, checkOut),
    gt(bookings.checkOut, checkIn),
    or(
      eq(bookings.status, "CONFIRMED"),
      and(eq(bookings.status, "HOLD"), gt(bookings.expiresAt, sql`NOW()`)),
    ),
  );
}

export async function checkRoomAvailability(params: AvailabilityParams) {
  validateGuests(params.guests);
  const { nights } = validateStay(params.checkIn, params.checkOut);

  const conditions = [sql`${roomTypes.maxGuests} >= ${params.guests}`];

  if (params.maxNightlyRateCents !== undefined) {
    if (
      !Number.isInteger(params.maxNightlyRateCents) ||
      params.maxNightlyRateCents < 0
    ) {
      throw new Error("INVALID_MAX_NIGHTLY_RATE");
    }
    conditions.push(
      sql`${roomTypes.nightlyRateCents} <= ${params.maxNightlyRateCents}`,
    );
  }

  if (params.quietZoneOnly) {
    conditions.push(eq(roomTypes.isQuietZone, true));
  }

  const rows = await db
    .select({
      id: roomTypes.id,
      slug: roomTypes.slug,
      name: roomTypes.name,
      description: roomTypes.description,
      totalUnits: roomTypes.totalUnits,
      nightlyRateCents: roomTypes.nightlyRateCents,
      maxGuests: roomTypes.maxGuests,
      isQuietZone: roomTypes.isQuietZone,
      amenities: roomTypes.amenities,
      imageUrl: roomTypes.imageUrl,
      occupiedUnits: sql<number>`COUNT(${bookings.id})::int`,
    })
    .from(roomTypes)
    .leftJoin(
      bookings,
      activeBookingCondition(roomTypes.id, params.checkIn, params.checkOut),
    )
    .where(and(...conditions))
    .groupBy(roomTypes.id);

  return rows
    .map((room) => {
      const availableNow = room.totalUnits - room.occupiedUnits;

      return {
        ...room,
        availableNow,
        nights,
        totalPriceCents: room.nightlyRateCents * nights,
      };
    })
    .filter((room) => room.availableNow > 0);
}

export async function createRoomHold(input: RoomHoldInput) {
  validateGuests(input.guestsCount);
  const { nights } = validateStay(input.checkIn, input.checkOut);

  if (!input.guestName.trim() || !input.guestEmail.trim()) {
    throw new Error("INVALID_GUEST_DETAILS");
  }

  return db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(roomTypes)
      .where(eq(roomTypes.id, input.roomTypeId))
      .for("update");

    if (!room) {
      throw new Error("ROOM_NOT_FOUND");
    }

    if (input.guestsCount > room.maxGuests) {
      throw new Error("GUEST_COUNT_EXCEEDS_ROOM_CAPACITY");
    }

    const [occupancy] = await tx
      .select({
        occupied: sql<number>`COUNT(${bookings.id})::int`,
      })
      .from(bookings)
      .where(
        activeBookingCondition(
          input.roomTypeId,
          input.checkIn,
          input.checkOut,
        ),
      );

    if (room.totalUnits - occupancy.occupied <= 0) {
      throw new Error("ROOM_UNAVAILABLE_OR_HELD");
    }

    const expiresAt = new Date(
      Date.now() + ROOM_HOLD_DURATION_MINUTES * 60 * 1000,
    );

    const [hold] = await tx
      .insert(bookings)
      .values({
        roomTypeId: input.roomTypeId,
        guestName: input.guestName.trim(),
        guestEmail: input.guestEmail.trim(),
        guestsCount: input.guestsCount,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        totalPriceCents: room.nightlyRateCents * nights,
        status: "HOLD",
        expiresAt,
      })
      .returning();

    return {
      hold,
      roomName: room.name,
      expiresInMinutes: ROOM_HOLD_DURATION_MINUTES,
    };
  });
}

export async function resetActiveHolds() {
  return db
    .update(bookings)
    .set({ status: "CANCELLED" })
    .where(eq(bookings.status, "HOLD"))
    .returning({ id: bookings.id });
}
