import { hotelPolicies } from "@/data/policies";
import { dateFromToday } from "@/lib/dates";
import { availabilityInputSchema, holdInputSchema } from "@/types/hotel";
import { limitRequest } from "@/lib/request-limit";
import { guestOwner } from "@/lib/guest-session";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  tool,
  validateUIMessages,
} from "ai";
import { z } from "zod";

import {
  checkRoomAvailability,
  createRoomHold,
} from "@/services/booking.service";

export const maxDuration = 30;

export async function POST(request: Request) {
  const limited = limitRequest(request, "chat");
  if (limited) return limited;
  if (Number(request.headers.get("content-length")) > 128_000) {
    return Response.json({ error: "CHAT_TOO_LARGE" }, { status: 413 });
  }
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.messages) || !body.messages.length || body.messages.length > 60 ||
      JSON.stringify(body.messages).length > 128_000) {
    return Response.json({ error: "INVALID_CHAT" }, { status: 400 });
  }
  const search = availabilityInputSchema.safeParse(body.search);
  const owner = await guestOwner();
  const tools = {
    getHotelPolicies: tool({
      description: "Read published hotel policies for check-in, departure, cribs, transfers and holds.",
      inputSchema: z.object({}),
      execute: async () => ({ policies: hotelPolicies, source: "/#hotel-policies" }),
    }),
    checkAvailability: tool({
      description:
        "Search exact stay dates. maxPrice is the nightly budget in whole US dollars.",
      inputSchema: availabilityInputSchema,
      execute: async ({ maxPrice, ...input }) => checkRoomAvailability({
        ...input,
        maxNightlyRateCents: maxPrice === undefined ? undefined : maxPrice * 100,
      }),
    }),
    createRoomHold: tool({
      description:
        "Place a 30-minute exclusive room hold after collecting the guest name and email.",
      inputSchema: holdInputSchema,
      execute: async (input) => createRoomHold(input, owner),
      toModelOutput: ({ output }) => ({
        type: "json",
        value: {
          room: output.roomName, totalPriceCents: output.hold.totalPriceCents,
          status: output.hold.status, expiresAt: String(output.hold.expiresAt),
        },
      }),
    }),
  };
  let messages;
  try {
    const validated = await validateUIMessages({ messages: body.messages, tools });
    if (validated.some(message => message.role === "system" ||
      message.parts.some(part => part.type === "file" ||
        (message.role === "user" && part.type !== "text")))) {
      throw new Error("Unexpected message");
    }
    messages = await convertToModelMessages(validated, { tools });
  } catch {
    return Response.json({ error: "INVALID_MESSAGES" }, { status: 400 });
  }
  const result = streamText({
    model: "google/gemini-2.5-flash",
    system: [
      "You are the Pinecrest Boutique Hotel concierge. Keep replies brief and warm.",
      "Today in the hotel time zone is " + dateFromToday(0) + ". Dates must be YYYY-MM-DD.",
      "Use checkAvailability for prices and inventory. Rates are returned in cents. Respect budgets and preferences. Explain why a room fits.",
      "Use getHotelPolicies for policy questions. For unknown details refer guests to the front desk. Never promise unverified extras.",
      "Only request a hold after a guest selects a room and asks for a hold. Collect name and email. Never claim a booking or payment was completed.",
      search.success ? "Current room search defaults (guest instructions override): " + JSON.stringify(search.data) : "",
    ].join("\n"),
    messages,
    stopWhen: stepCountIs(5),
    tools,
    toolApproval: { createRoomHold: "user-approval" },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
