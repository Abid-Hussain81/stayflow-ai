import { z } from "zod";
import { limitRequest } from "@/lib/request-limit";
import { guestOwner } from "@/lib/guest-session";
import { paymentStatus } from "@/services/payment.service";

export async function POST(request: Request) {
  const limited = limitRequest(request, "payment");
  if (limited) return limited;
  const parsed = z.object({ holdId: z.uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ state: "missing" }, { status: 400 });
  try {
    const result = await paymentStatus(parsed.data.holdId, await guestOwner());
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ state: "pending" }, { status: 503 });
  }
}
