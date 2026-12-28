"use client";

import Link from "next/link";
import { useState } from "react";

export function Navbar() {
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
      if (window.location.pathname === "/rooms" || window.location.pathname === "/checkout") {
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
    <nav className="sticky top-0 z-40 border-b border-stone-200/90 bg-[#f7f5f0]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link className="group flex items-center gap-3" href="/">
          <span className="grid h-10 w-10 place-items-center rounded-full border border-emerald-900 bg-emerald-950 text-sm font-semibold text-white">
            P
          </span>
          <span>
            <span className="block font-semibold tracking-tight text-stone-950">
              The Pinecrest Boutique Hotel
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-emerald-800">
              Powered by StayFlow AI
            </span>
          </span>
        </Link>

        <div className="hidden items-center gap-7 text-sm font-medium text-stone-700 md:flex">
          <Link className="transition hover:text-emerald-900" href="/rooms">
            Rooms &amp; Suites
          </Link>
          <Link
            className="transition hover:text-emerald-900"
            href="/#hotel-policies"
          >
            Hotel Policies
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {statusText ? (
            <span
              aria-live="polite"
              className={
                status === "error"
                  ? "hidden text-xs text-red-700 sm:block"
                  : "hidden text-xs text-emerald-800 sm:block"
              }
            >
              {statusText}
            </span>
          ) : null}
          <button
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 shadow-sm transition hover:border-emerald-900 hover:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
            type="button"
            disabled={status === "resetting"}
            onClick={resetHolds}
          >
            {status === "resetting" ? "Resetting..." : "Release my holds"}
          </button>
        </div>
      </div>
    </nav>
  );
}
