"use client";

import Link from "next/link";
import { useConcierge } from "../chat/ConciergeProvider";
import { searchQuery } from "@/lib/search";
import { preferences } from "@/types/planner";
import { useState } from "react";

export function Navbar() {
  const { active, context, clearHolds } = useConcierge();
  const parsed = preferences.safeParse(context);
  const rooms = parsed.success
    ? "/rooms?" + searchQuery(parsed.data)
    : "/rooms";
  const [status, setStatus] = useState<
    "idle" | "resetting" | "success" | "error"
  >("idle");

  async function resetHolds() {
    setStatus("resetting");

    try {
      const response = await fetch("/api/demo/reset", { method: "POST" });
      if (!response.ok) {
        throw new Error("Release failed");
      }
      clearHolds();
      if (
        window.location.pathname === "/rooms" ||
        window.location.pathname === "/checkout"
      ) {
        window.location.reload();
        return;
      }
      setStatus("success");
      window.setTimeout(() => setStatus("idle"), 2500);
    } catch {
      setStatus("error");
      window.setTimeout(() => setStatus("idle"), 3000);
    }
  }

  const statusText =
    status === "resetting"
      ? "Releasing..."
      : status === "success"
        ? "Your holds released"
        : status === "error"
          ? "Release failed"
          : "";

  return (
    <header className="mast">
      <nav className="wrap line">
        <Link className="brand" href="/">
          <svg
            width="40"
            height="50"
            viewBox="0 0 44 54"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          >
            <path d="M4 46V22a18 18 0 1 1 36 0v24Z" stroke="var(--brass)" />
            <path d="M22 49V12l-6 12 6-4 6 4-6-12M19 22l-8 11 11-6 11 6-8-11M17 30 7 43l15-8 15 8-10-13" />
          </svg>
          <span>
            Pinecrest<small>Boutique Hotel</small>
          </span>
        </Link>
        <Link href={rooms}>Rooms &amp; suites</Link>
        <Link href="/#hotel-policies">Hotel policies</Link>
        <Link className="btn" href="/#room-search">
          Find a room
        </Link>
      </nav>
      {(active || statusText) && (
        <div className="management" role="status">
          {statusText || "You have an active hold."}{" "}
          {active && (
            <button
              className="text-link"
              disabled={status === "resetting"}
              onClick={resetHolds}
            >
              Release my holds
            </button>
          )}
        </div>
      )}
    </header>
  );
}
