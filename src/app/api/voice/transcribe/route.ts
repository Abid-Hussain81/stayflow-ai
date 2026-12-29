import { limitRequest } from "@/lib/request-limit";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { transcribe } from "ai";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const limited = limitRequest(request, "voice");
  if (limited) return limited;
  if (Number(request.headers.get("content-length")) > 4_200_000) {
    return NextResponse.json(
      { error: "Recording too large." },
      { status: 413 },
    );
  }
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");

  if (!(audio instanceof File)) {
    return NextResponse.json({ error: "AUDIO_FILE_REQUIRED" }, { status: 400 });
  }

  if (
    !audio.size ||
    audio.size > 4_000_000 ||
    !audio.type.startsWith("audio/")
  ) {
    return NextResponse.json(
      { error: "Use an audio clip under 4 MB." },
      { status: 400 },
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelId = "gemini-3.5-transcribe";
  const auth = apiKey
    ? "google"
    : process.env.AI_GATEWAY_API_KEY
      ? "gateway"
      : process.env.VERCEL_OIDC_TOKEN
        ? "oidc"
        : "unconfigured";
  try {
    const result = await transcribe({
      model: apiKey
        ? createGoogleGenerativeAI({ apiKey }).transcription(modelId)
        : "google/" + modelId,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(15000),
      audio: new Uint8Array(await audio.arrayBuffer()),
    });

    if (!result.text.trim())
      return NextResponse.json(
        { error: "No speech detected." },
        { status: 422 },
      );
    return NextResponse.json({ text: result.text });
  } catch (error) {
    const upstream =
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;
    const timeout = error instanceof Error && error.name === "TimeoutError";
    console.error("[StayFlow] voice transcription failed", {
      modelId,
      auth,
      environment: process.env.VERCEL_ENV ?? "local",
      upstream,
      timeout,
      bytes: audio.size,
      mime: audio.type
        .split(";")[0]
        .slice(0, 32)
        .replace(/[^a-z0-9/.-]/gi, ""),
    });
    return NextResponse.json(
      { error: "Voice unavailable. Retry or type your request." },
      { status: timeout ? 504 : upstream === 429 ? 429 : 503 },
    );
  }
}
