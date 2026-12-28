"use client";

import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { readSearch } from "@/lib/search";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from "ai";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { BookingHoldSummary } from "@/components/chat/BookingHoldSummary";
import { RoomOptionsCard } from "@/components/chat/RoomOptionsCard";
import {
  availabilityInputSchema,
  parseBookingHoldResult,
  parseRoomAvailabilityArray,
} from "@/types/hotel";

type ChatPart = UIMessage["parts"][number];
type ToolPart = Extract<ChatPart, { type: `tool-${string}` }>;

function isToolPart(
  part: ChatPart,
  toolName: string,
): part is ToolPart {
  return part.type === `tool-${toolName}`;
}

type Actions = {
  onBrowse: () => void;
  approve: (id: string, approved: boolean) => void;
  roomNames: Map<string, string>;
};

function ToolOutput({ part, actions }: { part: ChatPart; actions: Actions }) {
  if (isToolPart(part, "getHotelPolicies") && part.state === "output-available") {
    return <Link href="/#hotel-policies" onClick={actions.onBrowse} className="text-emerald-900 underline">View hotel policies</Link>;
  }
  if (isToolPart(part, "checkAvailability")) {
    const rooms = parseRoomAvailabilityArray(part.output);
    const input = availabilityInputSchema.safeParse(part.input);

    if (!rooms || !input.success) {
      return null;
    }

    return (
      <RoomOptionsCard
        rooms={rooms}
        checkIn={input.data.checkIn}
        checkOut={input.data.checkOut}
        guests={input.data.guests}
        maxPrice={input.data.maxPrice}
        quietZoneOnly={input.data.quietZoneOnly}
        onBrowse={actions.onBrowse}
      />
    );
  }

  if (isToolPart(part, "createRoomHold")) {
    if (part.state === "approval-requested") {
      const approvalId = part.approval.id;
      const stay = part.input as { roomTypeId: string; checkIn: string; checkOut: string; guestsCount: number };
      const name = actions.roomNames.get(stay.roomTypeId);
      return (
        <div className="space-y-2 rounded-xl bg-stone-50 p-3">
          <strong>{name ?? "Please search for this room first."}</strong>
          <p>{stay.checkIn} to {stay.checkOut} for {stay.guestsCount} guests</p>
          <div className="flex gap-3">
            {name && <button className="rounded-lg bg-emerald-950 px-3 py-2 text-white" onClick={() => actions.approve(approvalId, true)}>Hold for 30 min</button>}
            <button onClick={() => actions.approve(approvalId, false)}>Cancel</button>
          </div>
        </div>
      );
    }
    if (part.state === "output-denied") return <p>Hold declined.</p>;
    if (part.state === "output-error") return <p>Unable to hold this room. Check availability again.</p>;
    const result = parseBookingHoldResult(part.output);
    return result ? <BookingHoldSummary result={result} onBrowse={actions.onBrowse} /> : null;
  }

  return null;
}

function MessageParts({ parts, actions }: { parts: UIMessage["parts"]; actions: Actions }) {
  const renderedParts: ReactNode[] = [];

  for (const [index, part] of parts.entries()) {
    if (part.type === "text" && part.text.trim()) {
      renderedParts.push(
        <p className="whitespace-pre-wrap" key={part.text}>
          {part.text}
        </p>,
      );
    } else if (part.type.startsWith("tool-")) {
      renderedParts.push(
        <ToolOutput actions={actions} key={`${part.type}-${index}`} part={part} />,
      );
    }
  }

  return <>{renderedParts}</>;
}

export function ConciergeWidget() {
  const transport = useMemo(
    () => new DefaultChatTransport({
      api: "/api/chat",
      body: () => {
        if (window.location.pathname !== "/rooms") return {};
        const { quietZone, ...filters } = readSearch(new URLSearchParams(window.location.search));
        return { search: { ...filters, quietZoneOnly: quietZone } };
      },
    }),
    [],
  );
  const { messages, sendMessage, status, error, addToolApprovalResponse } = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const open = () => setIsOpen(true);
    window.addEventListener("stayflow:concierge", open);
    return () => window.removeEventListener("stayflow:concierge", open);
  }, []);

  const messageList = useRef<HTMLDivElement>(null);
  const roomNames = new Map<string, string>();
  for (const message of messages) {
    for (const part of message.parts) {
      if (isToolPart(part, "checkAvailability")) {
        for (const room of parseRoomAvailabilityArray(part.output) ?? []) roomNames.set(room.id, room.name);
      }
    }
  }
  const actions: Actions = {
    onBrowse: () => setIsOpen(false),
    approve: (id, approved) => void addToolApprovalResponse({ id, approved }),
    roomNames,
  };

  useEffect(() => {
    const list = messageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, isOpen]);

  const pendingApproval = messages.at(-1)?.parts.some(part =>
    isToolPart(part, "createRoomHold") && part.state === "approval-requested",
  );
  const isResponding = status === "submitted" || status === "streaming";

  async function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || isResponding || pendingApproval) {
      return;
    }
    setInput("");
    await sendMessage({ text });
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

          setInput(data.text);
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
            <button
              className="rounded-full px-3 py-2 text-lg text-white/80 hover:bg-white/10"
              type="button"
              aria-label="Close concierge"
              onClick={() => { if (isRecording) mediaRecorderRef.current?.stop(); setIsOpen(false); }}
            >
              ×
            </button>
          </header>

          <div ref={messageList} role="log" className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="rounded-2xl bg-white p-4 text-sm leading-6 text-stone-600">
                <p>What would make your stay comfortable?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["Quiet rooms for two under $200 next weekend", "Which suites offer a crib?", "Can I check out late?"].map(prompt => (
                    <button key={prompt} type="button" className="rounded-xl border border-emerald-900/20 px-3 py-2 text-left text-emerald-950 hover:bg-emerald-50"
                      onClick={() => setInput(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <div
                className={
                  message.role === "user"
                    ? "ml-8 rounded-2xl bg-emerald-950 px-4 py-3 text-sm text-white"
                    : "mr-5 space-y-3 rounded-2xl bg-white px-4 py-3 text-sm text-stone-700"
                }
                key={message.id}
              >
                <MessageParts parts={message.parts} actions={actions} />
              </div>
            ))}

            {isResponding ? (
              <p className="text-xs text-stone-500">Concierge is thinking…</p>
            ) : null}
            {error ? (
              <p className="text-xs text-red-700">
                The concierge is unavailable. <Link onClick={actions.onBrowse} href="/rooms" className="underline">Search rooms instead</Link>.
              </p>
            ) : null}
            {voiceError ? (
              <p className="text-xs text-red-700">{voiceError}</p>
            ) : null}
          </div>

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
              maxLength={2000}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about your stay..."
            />
            <button
              className="rounded-full bg-emerald-950 px-4 text-sm font-semibold text-white disabled:opacity-50"
              type="submit"
              disabled={isResponding || pendingApproval || !input.trim()}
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
