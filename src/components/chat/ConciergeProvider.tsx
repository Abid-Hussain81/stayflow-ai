"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { readSearch } from "@/lib/search";
import { planSchema, type Plan } from "@/types/planner";
import type { BookingHoldResultDTO } from "@/types/hotel";

type Message = UIMessage<unknown, { plan: Plan }>;

function useSession() {
  const [draft, setDraft] = useState("");
  const [context, setContext] = useState<Plan["context"]>({});
  const [sourceUrl, setSourceUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [holds, setHolds] = useState<Record<string, BookingHoldResultDTO>>({});
  const transport = useMemo(() => new DefaultChatTransport<Message>({
    api: "/api/chat",
    prepareSendMessagesRequest({ messages, body }) {
      const part = messages.at(-1)?.parts.find(p => p.type === "text");
      return { body: { ...body, text: part?.text ?? "" } };
    },
    async fetch(url, options) {
      const response = await fetch(url, { ...options,
        signal: AbortSignal.any([AbortSignal.timeout(26000), ...(options?.signal ? [options.signal] : [])]),
      });
      if (response.status === 429) throw new Error("Too many requests. Please wait a minute and retry.");
      if (process.env.NODE_ENV === "development" && response.headers.get("X-Planner-Error") === "gateway-verification") {
        throw new Error("gateway-verification");
      }
      if (!response.ok) throw new Error("Planning is unavailable. You can still search rooms.");
      return response;
    },
  }), []);
  const { messages, sendMessage, error, status, clearError, setMessages, stop } = useChat<Message>({
    transport,
    onData(part) {
      if (part.type === "data-plan") setContext(planSchema.parse(part.data).context);
    },
  });
  const busy = status === "submitted" || status === "streaming";
  function send(value = draft) {
    const text = value.trim();
    if (!text || busy) return;
    const url = window.location.pathname + window.location.search;
    const usePage = window.location.pathname === "/rooms" && sourceUrl !== url;
    const filters = usePage ? readSearch(new URLSearchParams(window.location.search)) : context;
    const previous = messages.filter(m => m.role === "user").at(error ? -2 : -1);
    const question = previous?.parts.find(p => p.type === "text")?.text;
    if (error) {
      clearError();
      setMessages(messages.slice(0, -1));
    }
    setDraft("");
    setSourceUrl(url);
    if (usePage) setContext(filters);
    void sendMessage({ text }, { body: {
      context: filters,
      lastQuestion: usePage ? undefined : question?.slice(0, 500),
    } });
  }
  function reset() {
    void stop();
    clearError();
    setMessages([]);
    setDraft("");
    setContext({});
    setHolds({});
    setSourceUrl("");
  }
  const retry = () => send(messages.at(-1)?.parts.find(p => p.type === "text")?.text ?? "");
  return { messages, draft, setDraft, context, setContext, open, setOpen, busy, error,
    send, reset, retry, holds, setHolds };
}

const ConciergeContext = createContext<ReturnType<typeof useSession> | null>(null);

export function ConciergeProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  return <ConciergeContext.Provider value={session}>{children}</ConciergeContext.Provider>;
}

export function useConcierge() {
  const session = useContext(ConciergeContext);
  if (!session) throw new Error("Missing concierge provider");
  return session;
}
