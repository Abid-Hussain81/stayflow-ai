"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { ClassicSearchBar } from "./ClassicSearchBar";
import { useConcierge } from "@/components/chat/ConciergeProvider";
import { Conversation, Suggestions, Spark } from "@/components/chat/Conversation";
import { addDays } from "@/lib/dates";
import { readSearch } from "@/lib/search";

export function RoomFinder() {
  const [ai, setAi] = useState(true);
  const { context, setContext, busy, draft, setDraft, send, messages, reset } = useConcierge();
  const tabs = useRef<HTMLDivElement>(null);
  const defaults = readSearch(new URLSearchParams());
  const classic = { ...defaults, ...context };
  if (classic.checkOut <= classic.checkIn || classic.checkOut > addDays(classic.checkIn, 365)) {
    classic.checkOut = addDays(classic.checkIn, 1);
  }
  function navigate(event: KeyboardEvent) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? false : event.key === "End" ? true : !ai;
    setAi(next);
    tabs.current?.querySelectorAll("button")[Number(next)]?.focus();
  }
  return (
    <section className="scroll-mt-32 rounded-[28px] border border-white/90 bg-[#fdfcf9]/95 p-4 shadow-[0_24px_70px_-24px_rgba(35,49,38,0.32)] sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">Find your room</h2>
        {ai && messages.length > 0 && <button type="button" disabled={busy} onClick={reset} className="text-xs text-emerald-900 underline">Start over</button>}
      </div>
      <div ref={tabs} role="tablist" aria-label="Room finder" onKeyDown={navigate}
        className="mb-5 grid grid-cols-2 rounded-2xl border border-stone-200 bg-[#eeeee8] p-1">
        {["Search rooms", "Plan with AI"].map((name, i) => (
          <button type="button" key={name} role="tab" id={"mode-" + i} aria-selected={ai === !!i}
            aria-controls={"finder-" + i} tabIndex={ai === !!i ? 0 : -1} onClick={() => setAi(!!i)}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold text-emerald-950 transition focus-visible:outline-2 aria-selected:bg-white aria-selected:shadow-sm sm:text-sm">
            {i === 1 && <Spark />}{name}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-labelledby="mode-0" id="finder-0" hidden={ai}>
        <ClassicSearchBar filters={classic} onChange={setContext} />
      </div>
      <div role="tabpanel" aria-labelledby="mode-1" id="finder-1" hidden={!ai}>
        {messages.length > 0 && <Conversation onClassic={() => setAi(false)} />}
        <form onSubmit={e => { e.preventDefault(); send(); }} className="space-y-4">
          <div className="rounded-2xl border border-emerald-900/25 bg-white px-4 py-3 focus-within:ring-2 focus-within:ring-emerald-800">
            <label htmlFor="stay-prompt" className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
              <Spark /> {messages.length ? "Refine your stay" : "What’s your ideal stay?"}
            </label>
            <textarea id="stay-prompt" value={draft} onChange={e => setDraft(e.target.value)}
              rows={messages.length ? 2 : 4} maxLength={1200} required
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault(); send();
                }
              }}
              placeholder="Two guests, April 12–15. We’d love a quiet room with a balcony under $250 a night."
              className="mt-2 block w-full resize-none text-base leading-6 outline-none placeholder:text-stone-500" />
          </div>
          {!messages.length && <Suggestions />}
          <button type="submit" disabled={busy || !draft.trim()}
            className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-950 px-3 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-default disabled:opacity-65">
            <Spark /> {busy ? "Planning your stay…" : messages.length ? "Send request" : "Plan my stay"}
          </button>
        </form>
      </div>
    </section>
  );
}
