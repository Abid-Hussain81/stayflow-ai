"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useConcierge } from "./ConciergeProvider";
import { RoomOptionsCard } from "./RoomOptionsCard";

export function Spark() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
    <path d="M10 2c1 7 2 9 9 10-7 1-8 3-9 10-1-7-2-9-9-10 7-1 8-3 9-10Zm9-2c.4 3.7 1.3 4.6 5 5-3.7.4-4.6 1.3-5 5-.4-3.7-1.3-4.6-5-5 3.7-.4 4.6-1.3 5-5Z"/>
  </svg>;
}

export function Suggestions() {
  const { setDraft } = useConcierge();
  return <div className="flex flex-wrap gap-2">
    {["A quiet weekend for two", "Find a room with breakfast under $200/night", "Can I request a crib?"].map(prompt =>
      <button key={prompt} type="button" className="min-h-9 cursor-pointer rounded-2xl border border-emerald-900/15 bg-emerald-50/50 px-3 py-2 text-left text-xs font-medium text-emerald-950 hover:bg-emerald-100"
        onClick={() => setDraft(prompt)}>{prompt}</button>)}
  </div>;
}

export function Conversation({ onClassic }: { onClassic?: () => void }) {
  const { messages, busy, error, retry, setOpen } = useConcierge();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = list.current;
    const last = element?.lastElementChild as HTMLElement | null;
    if (element && last) element.scrollTop = last.offsetTop;
  }, [messages, busy, error]);
  return (
    <div ref={list} role="log" aria-label="Planning conversation"
      className={"relative space-y-4 overflow-y-auto overscroll-contain break-words text-sm leading-6 " +
        (onClassic ? "mb-4 max-h-[min(420px,50dvh)] pr-1" : "min-h-0 flex-1 p-4")}>
      {!messages.length && <div className="space-y-4 rounded-2xl bg-white p-4">
        <p>What would make your stay comfortable?</p><Suggestions />
      </div>}
      {messages.map(message => (
        <div key={message.id} className={message.role === "user"
          ? "ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-emerald-950 px-4 py-2 text-white"
          : "space-y-3 text-stone-800"}>
          {message.parts.map((part, i) => {
            if (part.type === "text") return <p key={i}>{part.text}</p>;
            if (part.type !== "data-plan") return null;
            const plan = part.data;
            return <div key={i} className="space-y-3">
              <p>{plan.message}</p>
              {plan.filters && <RoomOptionsCard plan={plan} />}
              {plan.facts.map(fact => (
                <article key={fact.title} className="rounded-xl border border-stone-200 bg-white px-3 py-2">
                  <Link className="font-semibold text-emerald-900 underline underline-offset-2" href={fact.source}
                    onClick={() => setOpen(false)}>{fact.title} ↗</Link>
                  <p>{fact.content}</p>
                </article>
              ))}
            </div>;
          })}
        </div>
      ))}
      {busy && <p role="status" className="animate-pulse text-emerald-900">Checking your request…</p>}
      {error && <div role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-950">
        <p>{process.env.NODE_ENV === "development" && error.message === "gateway-verification"
          ? "Vercel AI Gateway requires account verification. Add a card in the AI Gateway dashboard, then retry."
          : error.message.startsWith("Too many requests") ? error.message : "I couldn’t complete that request. You can still search using dates and guests."}</p>
        <div className="mt-2 flex flex-wrap gap-4 font-semibold underline">
          <button type="button" onClick={retry}>Retry</button>
          {onClassic ? <button type="button" onClick={onClassic}>Use classic search</button> :
            <Link href="/rooms" onClick={() => setOpen(false)}>Search rooms</Link>}
        </div>
      </div>}
    </div>
  );
}
