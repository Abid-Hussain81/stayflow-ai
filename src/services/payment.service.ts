import type Stripe from "stripe";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { getDatabase } from "@/db";
import { bookings, roomTypes } from "@/db/schema";
import { checkoutOrigin, stripeClient } from "@/lib/stripe";

export type PaymentSession = Pick<Stripe.Checkout.Session,
  "id" | "payment_status" | "status" | "amount_total" | "currency" |
  "metadata" | "livemode" | "payment_intent" | "mode" | "client_reference_id"
>;

export async function startCheckout(
  holdId: string, ownerHash: string, specialRequests: string | undefined,
  stripe = stripeClient(), origin = checkoutOrigin(),
) {
  return getDatabase().transaction(async tx => {
    // Lock the room type as well as the hold. Another reservation must not
    // acquire the last unit while the original hold rolls over to Stripe.
    const [record] = await tx.select({ hold: bookings, name: roomTypes.name })
      .from(bookings).innerJoin(roomTypes, eq(roomTypes.id, bookings.roomTypeId))
      .where(and(eq(bookings.id, holdId), eq(bookings.ownerHash, ownerHash),
        eq(bookings.status, "HOLD"), gt(bookings.expiresAt, sql`now()`)))
      .for("update");
    if (!record || !record.hold.expiresAt || record.hold.expiresAt.getTime() <= Date.now()) throw new Error("HOLD_UNAVAILABLE");
    const { hold, name } = record;
    const params = new URLSearchParams({
      holdId, checkIn: hold.checkIn, checkOut: hold.checkOut, guests: String(hold.guestsCount),
    });
    const session = hold.stripeSessionId
      ? await stripe.checkout.sessions.retrieve(hold.stripeSessionId)
      : await stripe.checkout.sessions.create({
          mode: "payment",
          allowed_payment_method_types: ["card"],
          customer_email: hold.guestEmail,
          client_reference_id: holdId,
          metadata: { holdId, app: "stayflow" },
          line_items: [{
            quantity: hold.roomCount,
            price_data: {
              currency: "usd",
              unit_amount: hold.totalPriceCents / hold.roomCount,
              product_data: {
                name,
                description: hold.checkIn + " to " + hold.checkOut + " / Guests: " + hold.guestsCount,
              },
            },
          }],
          expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
          success_url: origin + "/checkout/success?holdId=" + holdId,
          cancel_url: origin + "/checkout?" + params + "&cancelled=1",
        }, { idempotencyKey: "stayflow-checkout-" + hold.id });
    if (session.status === "complete") return origin + "/checkout/success?holdId=" + holdId;
    if (session.status !== "open" || !session.url || session.livemode) throw new Error("HOLD_UNAVAILABLE");

    await tx.update(bookings).set({
      stripeSessionId: session.id,
      expiresAt: new Date(session.expires_at * 1000),
      specialRequests: specialRequests === undefined ? undefined : specialRequests.trim() || null,
    }).where(eq(bookings.id, holdId));
    return session.url;
  });
}

// Only pass a session from a verified Stripe webhook or a server-side retrieval.
export async function settlePayment(session: PaymentSession, stripe = stripeClient()) {
  const holdId = session.metadata?.holdId;
  if (!holdId || session.metadata?.app !== "stayflow" || session.livemode ||
      session.client_reference_id !== holdId || session.mode !== "payment") return "ignored";

  const state = await getDatabase().transaction(async tx => {
    const [hold] = await tx.select().from(bookings)
      .where(and(eq(bookings.id, holdId), eq(bookings.stripeSessionId, session.id)))
      .for("update");
    if (!hold) throw new Error("SESSION_MISMATCH");
    if (hold.status === "CONFIRMED") return "confirmed";
    if (session.status === "expired") {
      await tx.update(bookings).set({ status: "CANCELLED" }).where(eq(bookings.id, holdId));
      return "expired";
    }
    if (session.status !== "complete" || session.payment_status !== "paid") return "pending";
    if (session.amount_total !== hold.totalPriceCents || session.currency !== "usd") {
      throw new Error("PAYMENT_MISMATCH");
    }

    // Never resurrect inventory released to someone else. Late payments are refunded.
    const [confirmed] = await tx.update(bookings).set({ status: "CONFIRMED", expiresAt: null })
      .where(and(eq(bookings.id, holdId), eq(bookings.status, "HOLD"),
        gt(bookings.expiresAt, sql`clock_timestamp()`)))
      .returning({ id: bookings.id });
    if (confirmed) return "confirmed";
    await tx.update(bookings).set({ status: "CANCELLED" }).where(eq(bookings.id, holdId));
    return "refund";
  });
  if (state === "refund") {
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!intent) throw new Error("MISSING_PAYMENT_INTENT");
    await stripe.refunds.create({ payment_intent: intent }, { idempotencyKey: "stayflow-late-" + session.id });
  }
  return state;
}

export async function paymentStatus(holdId: string, ownerHash: string) {
  const [record] = await getDatabase().select({
    status: bookings.status, session: bookings.stripeSessionId,
    bookingId: bookings.id, roomCount: bookings.roomCount, roomName: roomTypes.name, guestName: bookings.guestName,
    checkIn: bookings.checkIn, checkOut: bookings.checkOut,
  }).from(bookings).innerJoin(roomTypes, eq(roomTypes.id, bookings.roomTypeId))
    .where(and(eq(bookings.id, holdId), eq(bookings.ownerHash, ownerHash)));
  if (!record?.session) return { state: "missing" };
  const { status, session, ...booking } = record;
  if (status === "CONFIRMED") return { state: "confirmed", booking };
  const state = await settlePayment(await stripeClient().checkout.sessions.retrieve(session));
  return state === "confirmed" ? { state, booking } : { state };
}

export async function releaseCheckouts(ownerHash: string) {
  const holds = await getDatabase().select({ sessionId: bookings.stripeSessionId }).from(bookings)
    .where(and(eq(bookings.ownerHash, ownerHash), eq(bookings.status, "HOLD"),
      isNotNull(bookings.stripeSessionId), gt(bookings.expiresAt, sql`now()`)));
  for (const hold of holds) {
    if (!hold.sessionId) continue;
    const stripe = stripeClient();
    const session = await stripe.checkout.sessions.expire(hold.sessionId)
      .catch(() => stripe.checkout.sessions.retrieve(hold.sessionId!));
    if (session.status !== "expired") throw new Error("CHECKOUT_IN_PROGRESS");
    await settlePayment(session, stripe);
  }
  return holds.length;
}
