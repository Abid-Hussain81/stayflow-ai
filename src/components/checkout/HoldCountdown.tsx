"use client";

import { useEffect, useState } from "react";

function secondsUntil(expiresAt: string) {
  return Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
}

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const [remainingSeconds, setRemainingSeconds] = useState(
    secondsUntil(expiresAt),
  );

  useEffect(() => {
    const update = () => setRemainingSeconds(secondsUntil(expiresAt));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt]);

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
      <p className="text-xs font-semibold uppercase tracking-[0.18em]">
        Exclusive room hold
      </p>
      <p className="mt-2 text-lg font-semibold">
        Your room is held for {formatCountdown(remainingSeconds)} while you
        complete checkout.
      </p>
      {remainingSeconds === 0 ? (
        <p className="mt-2 text-sm text-red-700">
          This hold has expired. Return to room search to check availability.
        </p>
      ) : null}
    </div>
  );
}
