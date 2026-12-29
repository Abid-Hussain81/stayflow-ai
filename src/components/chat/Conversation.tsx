"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useConcierge } from "./ConciergeProvider";
import { RoomOptionsCard } from "./RoomOptionsCard";

export function Suggestions({ refine = false }: { refine?: boolean }) {
  const { setDraft } = useConcierge();
  return (
    <div className="examples">
      {(refine
        ? ["Show me a cheaper room", "Only quiet rooms"]
        : ["A quiet weekend for two", "A room with a balcony"]
      ).map((prompt) => (
        <button
          key={prompt}
          type="button"
          className="text-link"
          onClick={(e) => {
            setDraft(prompt);
            e.currentTarget
              .closest("section,form")
              ?.querySelector<HTMLElement>("textarea,input")
              ?.focus();
          }}
        >
          {prompt}
        </button>
      ))}
    </div>
  );
}

export function Conversation({ onClassic }: { onClassic?: () => void }) {
  const { messages, busy, error, retry, setOpen } = useConcierge();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = list.current;
    const last = element?.lastElementChild as HTMLElement | null;
    if (element && last) element.scrollTop = element.scrollHeight;
  }, [messages, busy, error]);
  return (
    <div
      ref={list}
      role="log"
      aria-label="Planning conversation"
      className="transcript"
    >
      {!messages.length && (
        <div className="space-y-4 ">
          <p>What would make your stay comfortable?</p>
          <Suggestions />
        </div>
      )}
      {messages.map((message) => (
        <div
          key={message.id}
          className={
            message.role === "user" ? "guest-note" : "space-y-3 text-stone-800"
          }
        >
          {message.parts.map((part, i) => {
            if (part.type === "text") return <p key={i}>{part.text}</p>;
            if (part.type !== "data-plan") return null;
            const plan = part.data;
            return (
              <div key={i} className="space-y-3">
                <p>{plan.message}</p>
                {!onClassic && plan.filters && <RoomOptionsCard plan={plan} />}
                {plan.facts.map((fact) => (
                  <article key={fact.title} className="border-l pl-3">
                    <Link
                      className="font-semibold text-emerald-900 underline underline-offset-2"
                      href={fact.source}
                      onClick={() => setOpen(false)}
                    >
                      {fact.title} ↗
                    </Link>
                    <p>{fact.content}</p>
                  </article>
                ))}
              </div>
            );
          })}
        </div>
      ))}
      {onClassic && messages.length > 0 && !busy && !error && (
        <Suggestions refine />
      )}
      {busy && (
        <p role="status" className="animate-pulse text-emerald-900">
          Checking your request…
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-md bg-amber-50 p-3 text-amber-950">
          <p>
            {process.env.NODE_ENV === "development" &&
            error.message === "gateway-verification"
              ? "Vercel AI Gateway requires account verification. Add a card in the AI Gateway dashboard, then retry."
              : error.message.startsWith("Too many requests")
                ? error.message
                : "I couldn’t complete that request. You can still search using dates and guests."}
          </p>
          <div className="mt-2 flex flex-wrap gap-4 font-semibold underline">
            <button type="button" onClick={retry}>
              Retry
            </button>
            {onClassic ? (
              <button type="button" onClick={onClassic}>
                Use classic search
              </button>
            ) : (
              <Link href="/rooms" onClick={() => setOpen(false)}>
                Search rooms
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
