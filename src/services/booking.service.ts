import { and, eq, gt, sql } from "drizzle-orm";

import { dateFromToday, nightsBetween } from "@/lib/dates";
import { db } from "@/db";
import { bookings, roomTypes } from "@/db/schema";

export const ROOM_HOLD_DURATION_MINUTES = 30;

export interface AvailabilityParams {
  checkIn: string;
  checkOut: string;
  guests: number;
  maxNightlyRateCents?: number;
  quietZoneOnly?: boolean;
}

export interface RoomHoldInput {
  roomTypeId: string;
  specialRequests?: string;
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

  if (checkIn < dateFromToday(0) || checkOutDate <= checkInDate) {
    throw new Error("INVALID_STAY_DATES");
  }

  const nights = Math.round(
    (checkOutDate.getTime() - checkInDate.getTime()) /
      (1000 * 60 * 60 * 24),
  );

  if (nights > 365) throw new Error("INVALID_STAY_DATES");
  return { nights };
}

function validateGuests(guests: number) {
  if (!Number.isInteger(guests) || guests < 1) {
    throw new Error("INVALID_GUEST_COUNT");
  }
}

// Count each night separately. A departure frees the unit for that night.
function peakOccupancy(checkIn: string, checkOut: string) {
  return sql<number>`COALESCE((
    SELECT COUNT(*)::int
    FROM bookings b
    CROSS JOIN LATERAL generate_series(
      greatest(b.check_in, ${checkIn}::date)::timestamp,
      (least(b.check_out, ${checkOut}::date) - 1)::timestamp,
      interval '1 day'
    ) AS night(day)
    WHERE b.room_type_id = room_types.id
      AND b.check_in < ${checkOut}::date AND b.check_out > ${checkIn}::date
      AND (b.status = 'CONFIRMED' OR (b.status = 'HOLD' AND b.expires_at > NOW()))
    GROUP BY night.day
    ORDER BY COUNT(*) DESC LIMIT 1
  ), 0)`;
}

function ownedHold(holdId: string, ownerHash: string) {
  return and(
    eq(bookings.id, holdId),
    eq(bookings.ownerHash, ownerHash),
    eq(bookings.status, "HOLD"),
    gt(bookings.expiresAt, sql`NOW()`),
  );
}

function guestHold(row: typeof bookings.$inferSelect) {
  const { id, roomTypeId, guestName, guestEmail, guestsCount, checkIn, checkOut,
    specialRequests, totalPriceCents, status, expiresAt, createdAt } = row;
  return { id, roomTypeId, guestName, guestEmail, guestsCount, checkIn, checkOut,
    specialRequests, totalPriceCents, status, expiresAt, createdAt };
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
      occupiedUnits: peakOccupancy(params.checkIn, params.checkOut),
    })
    .from(roomTypes)
    .where(and(...conditions))
    .orderBy(roomTypes.nightlyRateCents);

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

export async function createRoomHold(input: RoomHoldInput, ownerHash: string) {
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
      .select({ occupied: peakOccupancy(input.checkIn, input.checkOut) })
      .from(roomTypes)
      .where(eq(roomTypes.id, room.id));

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
        ownerHash,
        specialRequests: input.specialRequests?.trim() || null,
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
      hold: guestHold(hold),
      room,
      roomName: room.name,
      roomSlug: room.slug,
      expiresInMinutes: ROOM_HOLD_DURATION_MINUTES,
    };
  });
}

export async function getRoomHold(holdId: string, ownerHash: string) {
  const [result] = await db
    .select({
      hold: bookings,
      room: roomTypes,
      roomName: roomTypes.name,
      roomSlug: roomTypes.slug,
    })
    .from(bookings)
    .innerJoin(roomTypes, eq(bookings.roomTypeId, roomTypes.id))
    .where(ownedHold(holdId, ownerHash))
    .limit(1);

  if (!result) {
    throw new Error("ROOM_HOLD_NOT_FOUND");
  }

  return {
    hold: guestHold(result.hold),
    room: {
      ...result.room,
      nightlyRateCents: result.hold.totalPriceCents / nightsBetween(result.hold.checkIn, result.hold.checkOut),
    },
    roomName: result.roomName,
    roomSlug: result.roomSlug,
    expiresInMinutes: ROOM_HOLD_DURATION_MINUTES,
  };
}

export async function confirmRoomHold(
  holdId: string, ownerHash: string, specialRequests?: string,
) {
  const [confirmed] = await db
    .update(bookings)
    .set({
      status: "CONFIRMED",
      expiresAt: null,
      specialRequests: specialRequests === undefined ? undefined : specialRequests.trim() || null,
    })
    .where(ownedHold(holdId, ownerHash))
    .returning({ id: bookings.id, status: bookings.status });

  if (!confirmed) throw new Error("ROOM_HOLD_EXPIRED_OR_NOT_FOUND");
  return confirmed;
}

export async function resetActiveHolds(ownerHash: string) {
  return db
    .update(bookings)
    .set({ status: "CANCELLED" })
    .where(and(
      eq(bookings.ownerHash, ownerHash),
      eq(bookings.status, "HOLD"),
      gt(bookings.expiresAt, sql`NOW()`),
    ))
    .returning({ id: bookings.id });
}
