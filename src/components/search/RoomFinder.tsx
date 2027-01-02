"use client";

import { HotelIcon } from "@/components/HotelIcon";
import { useRef, useState, type KeyboardEvent } from "react";
import { ClassicSearchBar } from "./ClassicSearchBar";
import { useConcierge } from "@/components/chat/ConciergeProvider";
import { Comparison } from "../chat/Comparison";
import Link from "next/link";
import { VoiceInput } from "../chat/Composer";
import { Suggestions } from "@/components/chat/Conversation";
import { addDays } from "@/lib/dates";
import { readSearch } from "@/lib/search";

export function RoomFinder() {
  const [ai, setAi] = useState(true);
  const {
    context,
    setContext,
    busy,
    draft,
    setDraft,
    send,
    messages,
    reset,
    reply,
    error,
    retry,
  } = useConcierge();
  const tabs = useRef<HTMLDivElement>(null);
  const defaults = readSearch(new URLSearchParams());
  const classic = { ...defaults, ...context };
  if (
    classic.checkOut <= classic.checkIn ||
    classic.checkOut > addDays(classic.checkIn, 365)
  ) {
    classic.checkOut = addDays(classic.checkIn, 1);
  }
  function navigate(event: KeyboardEvent) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home" ? false : event.key === "End" ? true : !ai;
    setAi(next);
    tabs.current?.querySelectorAll("button")[Number(next)]?.focus();
  }
  return (
    <section className="finder">
      <div
        ref={tabs}
        role="tablist"
        aria-label="Room finder"
        onKeyDown={navigate}
        className="tabs"
      >
        {["Search rooms", "Plan with AI"].map((name, i) => (
          <button
            type="button"
            key={name}
            role="tab"
            id={"mode-" + i}
            aria-selected={ai === !!i}
            aria-controls={"finder-" + i}
            tabIndex={ai === !!i ? 0 : -1}
            onClick={() => setAi(!!i)}
            className="mode"
          >
            <HotelIcon name={i ? "chat" : "bed"} />
            {name}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-labelledby="mode-0" id="finder-0" hidden={ai}>
        <ClassicSearchBar filters={classic} onChange={setContext} />
      </div>
      <div role="tabpanel" aria-labelledby="mode-1" id="finder-1" hidden={!ai}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft, "home");
          }}
        >
          <div className="line">
            <label htmlFor="stay-prompt">
              {reply && !reply.filters
                ? "Ask a follow-up or describe your stay"
                : "What would make your stay special?"}
            </label>
            {!!messages.length && (
              <button
                className="text-link"
                type="button"
                disabled={busy}
                onClick={reset}
              >
                Start over
              </button>
            )}
          </div>
          <div className="prompt">
            <textarea
              rows={2}
              id="stay-prompt"
              readOnly={busy}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(draft, "home");
                }
              }}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={1200}
              required
              placeholder="Two adults, Jan 8–10, somewhere quiet under $250 a night."
            />
            {ai && <VoiceInput />}
            <button className="btn" disabled={busy || !draft.trim()}>
              <span role="status">{busy ? "Planning…" : "Find my stay"}</span>
            </button>
          </div>
          {!busy && !error && reply && !reply.filters && (
            <div className="home-answer" role="status">
              <p>{reply.message}</p>
              <Comparison preview={reply.comparison} />
              {reply.facts.map((fact) => (
                <div key={fact.title}>
                  <Link href={fact.source} className="text-link">
                    {fact.title} ↗
                  </Link>
                  <p>{fact.content}</p>
                </div>
              ))}
            </div>
          )}
          {error ? (
            <p role="alert">
              Planning is unavailable.{" "}
              <button type="button" className="text-link" onClick={retry}>
                Retry
              </button>{" "}
              or{" "}
              <button
                type="button"
                className="text-link"
                onClick={() => setAi(false)}
              >
                Search rooms
              </button>
            </p>
          ) : (
            <Suggestions />
          )}
        </form>
      </div>
    </section>
  );
}
