"use client";

import { useRef, useState, type FormEvent } from "react";
import { Conversation } from "./Conversation";
import { useConcierge } from "./ConciergeProvider";

export function ConciergeWidget() {
  const { draft: input, setDraft: setInput, open: isOpen, setOpen: setIsOpen,
    busy: isResponding, send, reset } = useConcierge();
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  async function toggleRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      return;
    }

    setVoiceError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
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
        stream.getTracks().forEach((track) => track.stop());

        try {
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          const form = new FormData();
          form.append("audio", blob, "concierge-recording.webm");

          const response = await fetch("/api/voice/transcribe", {
            method: "POST",
            body: form,
          });
          const data = (await response.json()) as {
            text?: string;
            error?: string;
          };

          if (!response.ok || !data.text) {
            throw new Error(data.error || "Voice transcription failed.");
          }

          setInput(data.text.slice(0, 1200));
        } catch (voiceException) {
          setVoiceError(
            voiceException instanceof Error
              ? voiceException.message
              : "Voice transcription failed.",
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setVoiceError("Microphone access is unavailable.");
      setIsRecording(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
      {isOpen ? (
        <section aria-label="Pinecrest AI Concierge" className="flex h-[min(680px,calc(100dvh-7rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-stone-300 bg-[#f7f5f0] shadow-2xl sm:w-[390px]">
          <header className="flex items-center justify-between border-b border-stone-200 bg-emerald-950 px-5 py-4 text-white">
            <div>
              <p className="text-sm font-semibold">Pinecrest AI Concierge</p>
              <p className="text-xs text-emerald-100">
                Text or voice · live room availability
              </p>
            </div>
            <button type="button" disabled={isResponding} className="ml-auto text-xs underline" onClick={reset}>Reset</button>
            <button
              className="rounded-full px-3 py-2 text-lg text-white/80 hover:bg-white/10"
              type="button"
              aria-label="Close concierge"
              onClick={() => { if (isRecording) mediaRecorderRef.current?.stop(); setIsOpen(false); }}
            >
              ×
            </button>
          </header>

          <Conversation />
          {voiceError && <p role="alert" className="px-4 py-2 text-xs text-red-700">{voiceError}</p>}

          <form
            className="flex gap-2 border-t border-stone-200 bg-white p-3"
            onSubmit={submitText}
          >
            <button
              className={
                isRecording
                  ? "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-600 text-white"
                  : "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-stone-300 text-stone-700 hover:border-emerald-900"
              }
              type="button"
              aria-label={
                isRecording ? "Stop voice recording" : "Start voice recording"
              }
              onClick={toggleRecording}
            >
              {isRecording ? "■" : "●"}
            </button>
            <input
              className="min-w-0 flex-1 rounded-full border border-stone-300 px-4 text-sm outline-none focus:border-emerald-900"
              aria-label="Message the concierge"
              maxLength={1200}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about your stay..."
            />
            <button
              className="rounded-full bg-emerald-950 px-4 text-sm font-semibold text-white disabled:opacity-50"
              type="submit"
              disabled={isResponding || !input.trim()}
            >
              Send
            </button>
          </form>
        </section>
      ) : (
        <button
          className="rounded-full bg-emerald-950 px-5 py-4 text-sm font-semibold text-white shadow-xl shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:bg-emerald-900"
          type="button"
          onClick={() => setIsOpen(true)}
        >
          Ask Pinecrest AI
        </button>
      )}
    </div>
  );
}
