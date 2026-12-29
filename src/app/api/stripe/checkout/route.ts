import { z } from "zod";
import { guestOwner } from "@/lib/guest-session";
import { limitRequest } from "@/lib/request-limit";
import { startCheckout } from "@/services/payment.service";

const checkout = z.object({
  holdId: z.uuid(),
  specialRequests: z.string().trim().max(1000).optional(),
}).strict();

export async function POST(request: Request) {
  const limited = limitRequest(request, "hold");
  if (limited) return limited;
  const parsed = checkout.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  try {
    const url = await startCheckout(parsed.data.holdId, await guestOwner(), parsed.data.specialRequests);
    return Response.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "STRIPE_NOT_CONFIGURED") {
      return Response.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof Error && error.message === "HOLD_UNAVAILABLE") {
      return Response.json({ error: error.message }, { status: 409 });
    }
    return Response.json({ error: "CHECKOUT_UNAVAILABLE" }, { status: 502 });
  }
}
