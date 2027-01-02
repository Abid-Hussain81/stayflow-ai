"use client";

import { Comparison } from "../chat/Comparison";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import type { SearchFilters } from "@/types/hotel";
import { useConcierge } from "../chat/ConciergeProvider";
import { Composer } from "../chat/Composer";
import { Conversation } from "../chat/Conversation";
import { HotelIcon } from "../HotelIcon";

export function RefinementPanel({
  filters,
  lowest,
}: {
  filters: SearchFilters;
  lowest: boolean;
}) {
  const { messages, reply, sourceUrl, send, busy, error, retry } =
    useConcierge();
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const current = sourceUrl === "/rooms?" + useSearchParams().toString();
  const latest = current ? reply : undefined;
  const suggestions = [
    !lowest && "Cheapest room",
    !filters.quietZone && "Only quiet rooms",
    filters.maxPrice != null ? "Remove budget limit" : "Under $250 per night",
    "Check-in time?",
  ]
    .filter((text): text is string => !!text)
    .slice(0, 3);
  function toggle() {
    setExpanded(!expanded);
    if (!expanded)
      requestAnimationFrame(() => {
        panel.current?.scrollIntoView({ block: "start" });
        panel.current?.querySelector("input")?.focus({ preventScroll: true });
      });
  }
  return (
    <>
      <button
        className="refine"
        aria-expanded={expanded}
        aria-controls="refinement"
        onClick={toggle}
      >
        <HotelIcon name="chat" size={18} />
        Refine with AI <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      <section
        ref={panel}
        id="refinement"
        className="refinement"
        aria-label="Refine with AI"
        data-expanded={expanded}
      >
        <div className="refine-answer">
          <h2>
            <HotelIcon name="chat" size={19} />
            Refine with AI
          </h2>
          {error && current ? (
            <p role="alert">
              {error.message.startsWith("Too many")
                ? error.message
                : "I couldn’t update your search. Your results are unchanged."}{" "}
              <button className="text-link" onClick={retry}>
                Retry
              </button>
            </p>
          ) : (
            <div role="status">
              {busy ? (
                "Checking your request…"
              ) : (
                <>
                  <p>
                    {lowest && latest?.filters
                      ? "Showing the lowest total for your stay."
                      : (latest?.message ??
                        "Adjust your preferences or ask about your stay.")}
                  </p>
                  <Comparison preview={latest?.comparison} />
                  {latest?.facts.map((fact) => (
                    <details key={fact.title}>
                      <summary>{fact.title}</summary>
                      <p>
                        {fact.content}{" "}
                        <Link className="text-link" href={fact.source}>
                          Source
                        </Link>
                      </p>
                    </details>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
        <div className="refine-controls">
          <Composer />
          <div className="refine-chips">
            {suggestions.map((text) => (
              <button
                key={text}
                disabled={busy}
                onClick={() => send(text, "workspace")}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
        {!!messages.length && (
          <details className="refine-history">
            <summary>Conversation history</summary>
            <Conversation />
          </details>
        )}
      </section>
    </>
  );
}
