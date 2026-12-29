import Stripe from "stripe";

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith("sk_test_")) throw new Error("STRIPE_NOT_CONFIGURED");
  return new Stripe(key, { maxNetworkRetries: 1, timeout: 8000 });
}

export function checkoutOrigin() {
  const site = process.env.APP_URL ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  const url = URL.canParse(site) ? new URL(site) : null;
  if (!url || (url.protocol !== "https:" &&
    !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new Error("STRIPE_NOT_CONFIGURED");
  }
  return url.origin;
}
