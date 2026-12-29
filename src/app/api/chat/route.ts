import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { limitRequest } from "@/lib/request-limit";
import { logSearchFailure } from "@/lib/search-diagnostics";
import { planStay } from "@/services/planner.service";
import { plannerRequest } from "@/types/planner";

export const maxDuration = 30;
const limit = 8192;

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function POST(request: Request) {
  const limited = limitRequest(request, "chat");
  if (limited) return limited;
  let body;
  try {
    body = plannerRequest.safeParse(await readBody(request));
  } catch (error) {
    return new Response("Invalid request", { status: error instanceof RangeError ? 413 : 400 });
  }
  if (!body.success) return new Response("Invalid request", { status: 400 });
  if (!process.env.GEMINI_API_KEY?.trim() && !process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN && !process.env.VERCEL) {
    return new Response("AI unavailable", { status: 503 });
  }

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(22000)]);
  try {
    const plan = await Promise.race([
      planStay(body.data, signal),
      new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    ]);
    const stream = createUIMessageStream({
      execute({ writer }) {
        writer.write({ type: "start" });
        writer.write({ type: "data-plan", data: plan });
        writer.write({ type: "finish" });
      },
    });
    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    logSearchFailure("planner", error);
    // The gateway wraps verification failures as internal errors. Never forward provider text.
    if (process.env.NODE_ENV === "development" && error instanceof Error &&
        "statusCode" in error && error.statusCode === 403 &&
        error.cause instanceof Error && error.cause.message.includes("customer_verification_required")) {
      return new Response("Planning unavailable", {
        status: 503, headers: { "X-Planner-Error": "gateway-verification" },
      });
    }
    const limited = error instanceof Error && "statusCode" in error && error.statusCode === 429;
    return new Response("Planning unavailable", { status: limited ? 429 : signal.aborted ? 504 : 503 });
  }
}
