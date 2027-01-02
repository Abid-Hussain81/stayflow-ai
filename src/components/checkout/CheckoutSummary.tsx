"use client";
import { sleepingCapacity } from "@/lib/occupancy";

import { useState } from "react";
import { Photo } from "../search/RoomCard";
import { formatStayDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { RoomAvailabilityDTO } from "@/types/hotel";

export function CheckoutSummary({
  room,
  checkIn,
  checkOut,
  guests,
}: {
  room: RoomAvailabilityDTO;
  checkIn: string;
  checkOut: string;
  guests: number;
}) {
  const [show, expand] = useState(false);
  return (
    <aside className="receipt">
      <Photo room={room} />
      <div>
        <p>Stay summary</p>
        <h2>
          {room.roomCount > 1 && room.roomCount + " × "}
          {room.name}
        </h2>
        {room.isQuietZone && <p>Quiet Zone</p>}
        <button
          className="text-link"
          aria-expanded={show}
          onClick={() => expand(!show)}
        >
          {show ? "Hide stay details" : "Show dates, guests & rates"}
        </button>
        <dl className={show ? "" : "hidden"}>
          <div>
            <dt>Check-in</dt>
            <dd>{formatStayDate(checkIn)}</dd>
          </div>
          <div>
            <dt>Check-out</dt>
            <dd>{formatStayDate(checkOut)}</dd>
          </div>
          <div>
            <dt>Guests</dt>
            <dd>{guests}</dd>
          </div>
          <div>
            <dt>Rooms · sleeps {sleepingCapacity(room) ?? "unknown"} each</dt>
            <dd>{room.roomCount}</dd>
          </div>
          <div>
            <dt>Per room / night</dt>
            <dd>{formatCurrency(room.nightlyRateCents)}</dd>
          </div>
        </dl>
        <div className="line">
          Total for {room.nights} {room.nights === 1 ? "night" : "nights"}
          <strong>{formatCurrency(room.totalPriceCents)}</strong>
        </div>
      </div>
    </aside>
  );
}
