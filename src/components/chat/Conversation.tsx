"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useConcierge } from "./ConciergeProvider";

export function Suggestions() {
  const { setDraft } = useConcierge();
  return (
    <div className="examples">
      {["A quiet weekend for two", "A room with a balcony"].map((prompt) => (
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

export function Conversation() {
  const { messages } = useConcierge();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = list.current;
    const last = element?.lastElementChild as HTMLElement | null;
    if (element && last) element.scrollTop = element.scrollHeight;
  }, [messages]);
  return (
    <div
      ref={list}
      role="log"
      aria-label="Planning conversation"
      className="transcript"
    >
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
                {plan.facts.map((fact) => (
                  <article key={fact.title} className="border-l pl-3">
                    <Link
                      className="font-semibold text-emerald-900 underline underline-offset-2"
                      href={fact.source}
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
    </div>
  );
}
