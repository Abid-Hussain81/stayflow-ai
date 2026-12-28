"use client";

export function ConciergeButton() {
  return (
    <button
      type="button"
      className="rounded-full border border-emerald-900/20 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-100"
      onClick={() => window.dispatchEvent(new Event("stayflow:concierge"))}
    >
      Ask the AI concierge
    </button>
  );
}
