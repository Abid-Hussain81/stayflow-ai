import { stripeClient } from "@/lib/stripe";
import { settlePayment } from "@/services/payment.service";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret?.startsWith("whsec_") || !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
    return new Response("Webhook unavailable", { status: 503 });
  }
  const stripe = stripeClient();
  let event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.livemode) return new Response("Test events only", { status: 400 });
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_succeeded") {
    try {
      await settlePayment(event.data.object, stripe);
    } catch {
      console.error("Stripe settlement failed", event.id);
      return new Response("Retry settlement", { status: 500 });
    }
  }
  return Response.json({ received: true });
}
