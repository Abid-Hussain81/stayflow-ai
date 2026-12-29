"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { readSearch, searchQuery } from "@/lib/search";
import { planSchema, type Plan } from "@/types/planner";
import type { BookingHoldResultDTO } from "@/types/hotel";

export function rememberHold(until: string) {
  try {
    const previous = Number(sessionStorage.getItem("pinecrest-until"));
    sessionStorage.setItem(
      "pinecrest-until",
      String(Math.max(previous, Date.parse(until))),
    );
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  window.dispatchEvent(
    new CustomEvent("pinecrest-hold", { detail: Date.parse(until) }),
  );
}

type Message = UIMessage<unknown, { plan: Plan }>;

function useSession() {
  const router = useRouter();
  const urlAtSend = useRef("");
  const request = useRef("");
  const source = useRef<"home" | "workspace" | "widget">("widget");
  const [reply, setReply] = useState<Plan>();
  const [offer, setOffer] = useState<Plan>();
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer: number;
    let deadline = 0;
    function refresh(event?: Event) {
      if (event instanceof CustomEvent)
        deadline = Math.max(deadline, event.detail);
      else if (event) deadline = 0;
      try {
        deadline = Math.max(
          deadline,
          Number(sessionStorage.getItem("pinecrest-until")),
        );
      } catch {}
      window.clearTimeout(timer);
      const left = deadline - Date.now();
      setActive(left > 0);
      if (left > 0) timer = window.setTimeout(refresh, left + 10);
    }
    refresh();
    window.addEventListener("pinecrest-hold", refresh);
    return () => {
      window.removeEventListener("pinecrest-hold", refresh);
      window.clearTimeout(timer);
    };
  }, []);
  function clearHolds() {
    setHolds({});
    try {
      sessionStorage.removeItem("pinecrest-until");
    } catch {}
    window.dispatchEvent(new Event("pinecrest-hold"));
  }
  const [draft, setDraft] = useState("");
  const [context, setContext] = useState<Plan["context"]>({});
  const [sourceUrl, setSourceUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [holds, setHolds] = useState<Record<string, BookingHoldResultDTO>>({});
  const transport = useMemo(
    () =>
      new DefaultChatTransport<Message>({
        api: "/api/chat",
        prepareSendMessagesRequest({ messages, body }) {
          const part = messages.at(-1)?.parts.find((p) => p.type === "text");
          return { body: { ...body, text: part?.text ?? "" } };
        },
        async fetch(url, options) {
          const response = await fetch(url, {
            ...options,
            signal: AbortSignal.any([
              AbortSignal.timeout(26000),
              ...(options?.signal ? [options.signal] : []),
            ]),
          });
          if (response.status === 429)
            throw new Error(
              "Too many requests. Please wait a minute and retry.",
            );
          if (
            process.env.NODE_ENV === "development" &&
            response.headers.get("X-Planner-Error") === "gateway-verification"
          ) {
            throw new Error("gateway-verification");
          }
          if (!response.ok)
            throw new Error(
              "Planning is unavailable. You can still search rooms.",
            );
          return response;
        },
      }),
    [],
  );
  const {
    messages,
    sendMessage,
    error,
    status,
    clearError,
    setMessages,
    stop,
  } = useChat<Message>({
    transport,
    onData(part) {
      if (part.type !== "data-plan") return;
      if (
        source.current === "workspace" &&
        urlAtSend.current !== window.location.pathname + window.location.search
      )
        return;
      const plan = planSchema.parse(part.data);
      if (source.current === "home") setDraft("");
      setContext(plan.context);
      setReply(plan);
      if (plan.filters) {
        setOffer(plan);
        const cheapest =
          source.current === "workspace" &&
          plan.results.some((item) => !item.differences.length) &&
          /^(?:please )?(?:show me |find me )?(?:a |the )?(?:cheaper|cheapest|least expensive) (?:room|option)[?.!]?$/i.test(
            request.current,
          );
        if (
          source.current !== "widget" &&
          window.location.pathname ===
            (source.current === "home" ? "/" : "/rooms")
        ) {
          const path =
            "/rooms?" +
            searchQuery(plan.filters) +
            "&mode=ai" +
            (cheapest ? "&lowest=1" : "");
          setSourceUrl(path);
          setOpen(false);
          if (source.current === "workspace") {
            if (path !== urlAtSend.current)
              router.push(path, { scroll: false });
          } else router.push(path);
        }
      } else if (
        source.current === "home" &&
        (plan.facts.length || !plan.message.includes("?"))
      ) {
        setOpen(true);
      }
    },
  });
  const busy = status === "submitted" || status === "streaming";
  function send(value = draft, origin: typeof source.current = "widget") {
    const text = value.trim();
    if (!text || busy) return;
    request.current = text;
    source.current = origin;
    const url = window.location.pathname + window.location.search;
    urlAtSend.current = url;
    const usePage = window.location.pathname === "/rooms" && sourceUrl !== url;
    const filters = usePage
      ? readSearch(new URLSearchParams(window.location.search))
      : context;
    const previous = messages
      .filter((m) => m.role === "user")
      .at(error ? -2 : -1);
    const question = previous?.parts.find((p) => p.type === "text")?.text;
    if (error) {
      clearError();
      setMessages(messages.slice(0, -1));
    }
    if (origin !== "home") setDraft("");
    setSourceUrl(url);
    if (usePage) setContext(filters);
    void sendMessage(
      { text },
      {
        body: {
          context: filters,
          lastQuestion: usePage ? undefined : question?.slice(0, 500),
        },
      },
    );
  }
  function reset() {
    void stop();
    clearError();
    setMessages([]);
    setDraft("");
    setContext({});
    setSourceUrl("");
    setReply(undefined);
    setOffer(undefined);
  }
  const retry = () =>
    send(
      messages.at(-1)?.parts.find((p) => p.type === "text")?.text ?? "",
      source.current,
    );
  return {
    active,
    clearHolds,
    offer,
    sourceUrl,
    setOffer,
    reply,
    messages,
    draft,
    setDraft,
    context,
    setContext,
    open,
    setOpen,
    busy,
    error,
    send,
    reset,
    retry,
    holds,
    setHolds,
  };
}

const ConciergeContext = createContext<ReturnType<typeof useSession> | null>(
  null,
);

export function ConciergeProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  return (
    <ConciergeContext.Provider value={session}>
      {children}
    </ConciergeContext.Provider>
  );
}

export function useConcierge() {
  const session = useContext(ConciergeContext);
  if (!session) throw new Error("Missing concierge provider");
  return session;
}
