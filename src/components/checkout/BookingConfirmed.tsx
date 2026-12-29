import Link from "next/link";

import { formatStayDate } from "@/lib/dates";

export function BookingConfirmed({
  bookingId,
  roomName,
  roomCount,
  checkIn,
  checkOut,
  guestName,
}: {
  bookingId: string;
  roomName: string;
  roomCount: number;
  checkIn: string;
  checkOut: string;
  guestName: string;
}) {
  return (
    <section className="mx-auto max-w-2xl rounded-md border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-12">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-md bg-emerald-950 text-xl text-white">
        ✓
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
        Stripe test payment verified
      </p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        Demo reservation confirmed
      </h1>
      <p className="mt-4 text-stone-600">
        Thank you, {guestName}. A confirmation has been recorded for{" "}
        {roomCount > 1 && roomCount + " × "}
        {roomName}.
      </p>

      <dl className="mt-8 grid gap-4 rounded-md bg-stone-50 p-5 text-left text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Booking ID</dt>
          <dd className="break-all text-xs">{bookingId}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-stone-500">Dates</dt>
          <dd>
            {formatStayDate(checkIn)} — {formatStayDate(checkOut)}
          </dd>
        </div>
      </dl>

      <Link
        className="mt-8 inline-flex rounded-md bg-emerald-950 px-6 py-3 font-semibold text-white hover:bg-emerald-900"
        href="/"
      >
        Return to Home
      </Link>
    </section>
  );
}
