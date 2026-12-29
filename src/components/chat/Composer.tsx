"use client";
import { useEffect, useRef, useState } from "react";
import { useConcierge } from "./ConciergeProvider";

// Normalize browser-specific WebM/Opus and MP4 recordings to mono PCM.
async function speechWav(blob: Blob) {
  const rate = 16000;
  const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(
    await blob.arrayBuffer(),
  );
  const samples = audio.getChannelData(0);
  if (!samples.length || samples.length > rate * 65) throw new Error();
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const tag = (offset: number, value: string) =>
    new Uint8Array(bytes, offset, value.length).set(
      new TextEncoder().encode(value),
    );
  tag(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, bytes.byteLength - 44, true);
  samples.forEach((sample, i) =>
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true),
  );
  return new Blob([bytes], { type: "audio/wav" });
}

export function VoiceInput() {
  const { setDraft, busy } = useConcierge();
  const [pending, setPending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function toggleRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      return;
    }

    setVoiceError(null);
    setPending(true);
    let stream: MediaStream | undefined;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      setPending(false);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      const stopTimer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60000);
      recorder.onstop = async () => {
        window.clearTimeout(stopTimer);
        setIsRecording(false);
        setPending(true);
        recorder.stream.getTracks().forEach((track) => track.stop());

        try {
          if (!alive.current) return;
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          const form = new FormData();
          form.append("audio", await speechWav(blob), "request.wav");

          const response = await fetch("/api/voice/transcribe", {
            method: "POST",
            body: form,
            signal: AbortSignal.timeout(20000),
          });
          const data = (await response.json()) as {
            text?: string;
            error?: string;
          };

          const text = data.text?.trim();
          if (!response.ok || !text) throw new Error();
          if (alive.current)
            setDraft((previous) =>
              [previous, text].filter(Boolean).join(" ").slice(0, 1200),
            );
        } catch {
          if (alive.current)
            setVoiceError(
              "Voice input failed. Try the microphone again or type your request.",
            );
        } finally {
          if (alive.current) setPending(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setPending(false);
      setVoiceError(
        "Microphone unavailable. Check permissions and retry, or type your request.",
      );
      setIsRecording(false);
    }
  }

  return (
    <div className="voice-input">
      <button
        className={
          isRecording
            ? "grid h-11 w-11 shrink-0 place-items-center rounded-md bg-red-600 text-white"
            : "grid h-11 w-11 shrink-0 place-items-center rounded-md border border-stone-300 text-stone-700 hover:border-emerald-900"
        }
        type="button"
        aria-label={
          isRecording ? "Stop voice recording" : "Start voice recording"
        }
        disabled={pending || busy}
        onClick={toggleRecording}
      >
        {isRecording ? (
          "■"
        ) : (
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.6"
          >
            <rect x="9" y="2" width="6" height="13" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" />
          </svg>
        )}
      </button>

      {pending && <span role="status">Processing…</span>}
      {voiceError && <span role="alert">{voiceError}</span>}
    </div>
  );
}

export function Composer() {
  const {
    draft: input,
    setDraft: setInput,
    busy: isResponding,
    send,
  } = useConcierge();
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send(input, "workspace");
      }}
    >
      <VoiceInput />
      <input
        className="min-w-0 flex-1 rounded-md border border-stone-300 px-4 text-sm outline-none focus:border-emerald-900"
        aria-label="Message the concierge"
        maxLength={1200}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Ask a follow-up…"
      />
      <button
        className="rounded-md bg-emerald-950 px-4 text-sm font-semibold text-white disabled:opacity-50"
        type="submit"
        disabled={isResponding || !input.trim()}
      >
        Send
      </button>
    </form>
  );
}
