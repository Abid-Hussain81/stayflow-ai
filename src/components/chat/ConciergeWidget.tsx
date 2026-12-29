"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sheet } from "../Sheet";
import { usePathname } from "next/navigation";
import { Conversation } from "./Conversation";
import { useConcierge } from "./ConciergeProvider";

export function ConciergeWidget() {
  const path = usePathname();
  const { open, setOpen } = useConcierge();
  if (path.startsWith("/checkout")) return null;
  return (
    <>
      {open ? (
        <Sheet
          variant="help"
          label="Ask Pinecrest"
          close={() => setOpen(false)}
        >
          <ChatPanel close={() => setOpen(false)} />
        </Sheet>
      ) : null}
      <button
        aria-label="Ask Pinecrest"
        title="Ask Pinecrest"
        className="ask"
        onClick={() => setOpen(true)}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M6 17a9 9 0 1 1 6 2H9l-5 3 2-5Z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
        <span>Ask Pinecrest</span>
      </button>
    </>
  );
}

function ChatPanel({ close }: { close: () => void }) {
  const { busy: isResponding, reset } = useConcierge();
  return (
    <section className="chat">
      <header className="line">
        <h2>Ask Pinecrest</h2>
        <button
          type="button"
          className="text-link"
          disabled={isResponding}
          onClick={reset}
        >
          Reset
        </button>
        {close && (
          <button
            type="button"
            aria-label="Close concierge"
            className="close"
            onClick={close}
          >
            ×
          </button>
        )}
      </header>
      <Conversation />
      <Composer />
    </section>
  );
}

export function Composer({ workspace = false }: { workspace?: boolean }) {
  const {
    draft: input,
    setDraft: setInput,
    busy: isResponding,
    send,
  } = useConcierge();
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
  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(input, workspace ? "workspace" : "widget");
  }

  async function toggleRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      return;
    }

    setVoiceError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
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
          if (!alive.current) return;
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

          if (alive.current) setInput(data.text.slice(0, 1200));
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
    <>
      {voiceError && (
        <p role="alert" className="px-4 py-2 text-xs text-red-700">
          {voiceError}
        </p>
      )}

      <form className="composer" onSubmit={submitText}>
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
        <input
          className="min-w-0 flex-1 rounded-md border border-stone-300 px-4 text-sm outline-none focus:border-emerald-900"
          aria-label="Message the concierge"
          maxLength={1200}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={
            workspace ? "Ask a follow-up…" : "Ask about your stay..."
          }
        />
        <button
          className="rounded-md bg-emerald-950 px-4 text-sm font-semibold text-white disabled:opacity-50"
          type="submit"
          disabled={isResponding || !input.trim()}
        >
          Send
        </button>
      </form>
    </>
  );
}
