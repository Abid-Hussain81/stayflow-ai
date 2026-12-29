"use client";

import { Sheet } from "../Sheet";
import { usePathname } from "next/navigation";
import { HotelBrand } from "./HotelBrand";
import Link from "next/link";
import { useConcierge } from "../chat/ConciergeProvider";
import { searchQuery } from "@/lib/search";
import { preferences } from "@/types/planner";
import { useState } from "react";

export function Navbar() {
  const [menu, setMenu] = useState(false);
  const path = usePathname();
  const { active, context, clearHolds, setOpen } = useConcierge();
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
        <HotelBrand />
        <div className="links">
          <Link href={rooms}>Rooms &amp; suites</Link>
          <Link href="/#hotel-policies">Plan your visit</Link>
          {!path.startsWith("/checkout") && (
            <button className="nav-help" onClick={() => setOpen(true)}>
              Ask Pinecrest
            </button>
          )}
        </div>
        <Link className="btn" href="/#room-search">
          Book your stay
        </Link>
        <button
          className="menu-toggle"
          aria-label="Open navigation"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <svg width="24" height="24" stroke="currentColor" aria-hidden="true">
            <path d="M2 6h20M2 12h20M2 18h20" />
          </svg>
        </button>
        {menu && (
          <Sheet label="Navigation" close={() => setMenu(false)}>
            <div className="mobile-links">
              <button
                className="close"
                onClick={() => setMenu(false)}
                aria-label="Close navigation"
              >
                ×
              </button>
              <Link href={rooms} onClick={() => setMenu(false)}>
                Rooms &amp; suites
              </Link>
              <Link href="/#hotel-policies" onClick={() => setMenu(false)}>
                Plan your visit
              </Link>
              {!path.startsWith("/checkout") && (
                <button
                  className="nav-help"
                  onClick={() => {
                    setMenu(false);
                    setOpen(true);
                  }}
                >
                  Ask Pinecrest
                </button>
              )}
            </div>
          </Sheet>
        )}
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
