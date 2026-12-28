// Per-process protection for the demo. Only trust proxy IPs on Vercel.
const counters = new Map<string, number>();
let minute = 0;

export function limitRequest(request: Request, route: "chat" | "voice" | "hold" | "payment") {
  const current = Math.floor(Date.now() / 60000);
  if (current !== minute) {
    minute = current;
    counters.clear();
  }
  const ip = process.env.VERCEL === "1" ? request.headers.get("x-real-ip") : null;
  const key = route + ":" + (ip || "local");
  const count = counters.get(key) ?? 0;
  const limit = { chat: 20, voice: 6, hold: 10, payment: 40 }[route];
  if (count >= limit || (counters.size >= 10000 && !count)) {
    return Response.json({ error: "RATE_LIMITED" }, {
      status: 429, headers: { "Retry-After": String(60 - Math.floor(Date.now() / 1000) % 60) },
    });
  }
  counters.set(key, count + 1);
  return null;
}
