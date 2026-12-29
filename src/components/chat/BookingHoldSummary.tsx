"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { formatCurrency } from "@/lib/format";
import type { BookingHoldResultDTO } from "@/types/hotel";

interface BookingHoldSummaryProps {
  result: BookingHoldResultDTO;
  onBrowse: () => void;
}

function secondsUntil(expiresAt: string) {
  return Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
}

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function BookingHoldSummary({
  result,
  onBrowse,
}: BookingHoldSummaryProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(
    secondsUntil(result.hold.expiresAt),
  );

  useEffect(() => {
    const updateCountdown = () =>
      setRemainingSeconds(secondsUntil(result.hold.expiresAt));
    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [result.hold.expiresAt]);

  if (!remainingSeconds)
    return <p>This hold has expired. Check availability again.</p>;

  return (
    <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
      <p className="text-xs font-semibold uppercase tracking-[0.16em]">
        Room held
      </p>
      <h3 className="mt-1 font-semibold">
        {result.hold.roomCount > 1 && result.hold.roomCount + " × "}
        {result.roomName}
      </h3>
      <p className="mt-2 text-sm">
        {formatCurrency(result.hold.totalPriceCents)} total ·{" "}
        {formatCountdown(remainingSeconds)} remaining
      </p>
      <Link
        onClick={onBrowse}
        className="mt-4 block rounded-lg bg-emerald-950 px-3 py-2 text-center text-xs font-semibold text-white transition hover:bg-emerald-900"
        href={`/checkout?roomId=${result.hold.roomTypeId}&roomSlug=${result.roomSlug}&checkIn=${result.hold.checkIn}&checkOut=${result.hold.checkOut}&guests=${result.hold.guestsCount}&holdId=${result.hold.id}`}
      >
        Review reservation
      </Link>
    </div>
  );
}
