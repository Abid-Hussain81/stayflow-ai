import { limitRequest } from "@/lib/request-limit";
import { transcribe } from "ai";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const limited = limitRequest(request, "voice");
  if (limited) return limited;
  if (Number(request.headers.get("content-length")) > 4_200_000) {
    return NextResponse.json({ error: "Recording too large." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");

  if (!(audio instanceof File)) {
    return NextResponse.json(
      { error: "AUDIO_FILE_REQUIRED" },
      { status: 400 },
    );
  }

  if (!audio.size || audio.size > 4_000_000 || !audio.type.startsWith("audio/")) {
    return NextResponse.json({ error: "Use an audio clip under 4 MB." }, { status: 400 });
  }

  try {
    const result = await transcribe({
      model: "groq/whisper-large-v3-turbo",
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(15000),
      audio: new Uint8Array(await audio.arrayBuffer()),
    });

    return NextResponse.json({ text: result.text });
  } catch {
    return NextResponse.json(
      { error: "VOICE_TRANSCRIPTION_FAILED" },
      { status: 500 },
    );
  }
}
