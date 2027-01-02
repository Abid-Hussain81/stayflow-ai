import { standardPlaces } from "@/lib/occupancy";
import Stripe from "stripe";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { dateFromToday } from "@/lib/dates";

config({ path: ".env.local" });

async function main() {
  const [{ getDatabase, closeDatabase }, { bookings, roomTypes }, service] = await Promise.all([
    import("@/db"), import("@/db/schema"), import("@/services/booking.service"),
  ]);
  const payments = await import("@/services/payment.service");
  const { POST: webhook } = await import("@/app/api/stripe/webhook/route");
  process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
  const stripe = new Stripe("sk_test_fixture");
  const origin = "http://localhost:3000";
  const sessions = new Map<string, Stripe.Checkout.Session>();
  const refunds: string[] = [];
  Object.assign(stripe.checkout.sessions, {
    create: async (params: Stripe.Checkout.SessionCreateParams) => {
      const session = {
        ...params, id: "cs_test_" + randomUUID(), status: "open", payment_status: "unpaid",
        currency: "usd", amount_total: params.line_items![0].price_data!.unit_amount! * params.line_items![0].quantity!,
        url: "https://checkout.stripe.com/test/" + params.client_reference_id,
        livemode: false, payment_intent: "pi_test",
      } as unknown as Stripe.Checkout.Session;
      sessions.set(session.id, session);
      return session;
    },
    retrieve: async (key: string) => sessions.get(key),
  });
  Object.assign(stripe.refunds, { create: async (params: Stripe.RefundCreateParams) => refunds.push(String(params.payment_intent)) });
  const owner = randomUUID();
  const other = randomUUID();
  const dates = { checkIn: dateFromToday(30), checkOut: dateFromToday(32) };
  const middle = dateFromToday(31);
  const id = randomUUID();
  standardPlaces.set("test-" + id, 2);
  let inserted = false;
  try {
    await getDatabase().insert(roomTypes).values({
      id, slug: "test-" + id, name: "Temporary test suite",
      description: "Booking service test", totalUnits: 2, nightlyRateCents: 15000,
      maxGuests: 2, isQuietZone: true, amenities: [], imageUrl: "/images/test.jpg",
    });
    inserted = true;
    const input = {
      ...dates, roomTypeId: id, expectedTotalCents: 30000, guestName: "Test", guestEmail: "test@example.com",
      guestsCount: 2, specialRequests: "Crib",
    };
    const available = async (maxNightlyRateCents?: number) => {
      const rooms = await service.checkRoomAvailability({ ...dates, guests: 2, maxNightlyRateCents });
      return rooms.find(room => room.id === id)?.availableNow ?? 0;
    };
    assert.equal(await available(14999), 0);
    assert.equal(await available(15000), 2);
    const group = { ...input, guestsCount: 3, expectedTotalCents: 60000 };
    for (const requirements of [{ singleRoom: true }, { maxPrice: 250 }, { separateBeds: true }]) {
      await assert.rejects(service.createRoomHold({
        ...group, requirements: { quietZone: false, ...requirements },
      }, owner), /ROOM_REQUIREMENTS_CHANGED/);
    }
    const groupRooms = await service.checkRoomAvailability({ ...dates, guests: 3 });
    assert.equal(groupRooms.find(r => r.id === id)?.roomCount, 2);
    await assert.rejects(service.createRoomHold({ ...group, expectedTotalCents: 30000 }, owner), /PRICE_CHANGED/);
    await assert.rejects(service.createRoomHold({ ...group, children: 2 }, owner), /SLEEPING_ARRANGEMENT_UNCONFIRMED/);
    standardPlaces.delete("test-" + id);
    assert.equal(await available(), 0);
    await assert.rejects(service.createRoomHold(input, owner), /SLEEPING_ARRANGEMENT_UNCONFIRMED/);
    standardPlaces.set("test-" + id, 2);
    const pair = await service.createRoomHold(group, owner);
    assert.equal(pair.hold.roomCount, 2);
    assert.equal(await available(), 0);
    await assert.rejects(service.createRoomHold(input, other), /ROOM_UNAVAILABLE/);
    await payments.startCheckout(pair.hold.id, owner, "", stripe, origin);
    const groupSession = [...sessions.values()][0];
    assert.equal(groupSession.amount_total, 60000);
    assert.equal(await payments.settlePayment({ ...groupSession, status: "expired" }, stripe), "expired");
    sessions.clear();
    assert.equal(await available(), 2);
    await assert.rejects(service.createRoomHold({ ...input, checkIn: dateFromToday(-1) }, owner), /INVALID_STAY/);
    await assert.rejects(service.checkRoomAvailability({ ...dates, checkOut: dates.checkIn, guests: 2 }), /INVALID_STAY/);
    await assert.rejects(service.createRoomHold({ ...input, expectedTotalCents: 29999 }, owner), /PRICE_CHANGED/);
    const first = await service.createRoomHold({ ...input, expectedTotalCents: 15000, checkOut: middle }, owner);
    const second = await service.createRoomHold({ ...input, expectedTotalCents: 15000, checkIn: middle }, other);
    assert.equal(first.expiresInMinutes, 30);
    assert.equal(first.hold.totalPriceCents, 15000);
    assert.equal(await available(), 1);
    assert.equal((await service.getRoomHold(first.hold.id, owner)).hold.specialRequests, "Crib");
    await assert.rejects(service.getRoomHold(first.hold.id, other), /NOT_FOUND/);
    await assert.rejects(payments.startCheckout(first.hold.id, other, "", stripe, origin), /HOLD_UNAVAILABLE/);

    const race = await Promise.allSettled([
      service.createRoomHold(input, owner), service.createRoomHold(input, other),
    ]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    assert.match(String(race.find(r => r.status === "rejected")?.reason), /ROOM_UNAVAILABLE/);
    assert.equal(await available(), 0);
    const urls = await Promise.all([1,2].map(() =>
      payments.startCheckout(first.hold.id, owner, "Late check-in", stripe, origin)));
    assert.equal(urls[0], urls[1]);
    assert.equal(sessions.size, 1);
    const session = [...sessions.values()][0];
    assert.equal(session.amount_total, 15000);
    assert.equal(await payments.settlePayment(session, stripe), "pending");
    const paid = { ...session, status: "complete", payment_status: "paid" } as const;
    await assert.rejects(payments.settlePayment({ ...paid, amount_total: 1 }, stripe), /PAYMENT_MISMATCH/);
    await assert.rejects(payments.settlePayment({ ...paid, id: "cs_test_wrong" }, stripe), /SESSION_MISMATCH/);
    const payload = JSON.stringify({ type: "checkout.session.completed", livemode: false, data: { object: paid } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_fixture" });
    const deliver = (header: string) => webhook(new Request(origin + "/api/stripe/webhook", {
      method: "POST", body: payload, headers: { "stripe-signature": header },
    }));
    assert.equal((await deliver("bad")).status, 400);
    assert.equal((await deliver(signature)).status, 200);
    assert.equal((await deliver(signature)).status, 200);
    assert.equal((await payments.paymentStatus(first.hold.id, other)).state, "missing");
    assert.equal((await payments.paymentStatus(first.hold.id, owner)).state, "confirmed");
    const [confirmed] = await getDatabase().select().from(bookings).where(eq(bookings.id, first.hold.id));
    assert.equal(confirmed.specialRequests, "Late check-in");
    assert.equal(confirmed.status, "CONFIRMED");
    await service.resetActiveHolds(owner);
    assert.equal((await service.getRoomHold(second.hold.id, other)).hold.status, "HOLD");
    await service.resetActiveHolds(other);
    assert.equal(await available(), 1);
    const expired = await service.createRoomHold(input, owner);
    await payments.startCheckout(expired.hold.id, owner, "", stripe, origin);
    await getDatabase().update(bookings).set({ expiresAt: new Date(0) }).where(eq(bookings.id, expired.hold.id));
    await assert.rejects(payments.startCheckout(expired.hold.id, owner, "", stripe, origin), /HOLD_UNAVAILABLE/);
    const late = [...sessions.values()][1];
    assert.equal(await payments.settlePayment({ ...late, status: "complete", payment_status: "paid" }, stripe), "refund");
    assert.deepEqual(refunds, ["pi_test"]);
    assert.equal(await available(), 1);
    console.log("Booking tests passed: nightly inventory, race, ownership, expiry, dates, budget, requests, Stripe session reuse, signed webhooks and late refunds.");
  } finally {
    try {
      if (inserted) {
        await getDatabase().delete(bookings).where(eq(bookings.roomTypeId, id));
        await getDatabase().delete(roomTypes).where(eq(roomTypes.id, id));
      }
    } finally {
      standardPlaces.delete("test-" + id);
      await closeDatabase();
    }
  }
}

main().catch((error: unknown) => {
  console.error("Booking service test failed:", error);
  process.exitCode = 1;
});
