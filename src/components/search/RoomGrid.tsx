"use client";
import { sleepingCapacity } from "@/lib/occupancy";

import { useState } from "react";
import { formatStayDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";

import type { RoomAvailabilityDTO, SearchFilters } from "@/types/hotel";
import type { Plan } from "@/types/planner";
import { policies } from "@/data/policies";
import { Sheet } from "../Sheet";

import { HoldAction } from "../chat/HoldAction";
import { Photo, RoomCard } from "./RoomCard";

export function RoomGrid({
  results,
  filters,
  onSelect,
  reviewFirst = false,
}: {
  reviewFirst?: boolean;
  results: Plan["results"];
  filters: SearchFilters;
  onSelect: (room: RoomAvailabilityDTO) => void;
}) {
  const [selectedId, choose] = useState<string>();
  const room = results.find(item => item.room.id === selectedId && !item.differences.length)?.room;

  const capacity = room && sleepingCapacity(room);
  return (
    <section className="results" id="matches" aria-label="Available rooms">
      {!results.length && (
        <div className="empty" role="status">
          <h2>{filters.exactOnly || filters.singleRoom || filters.separateBeds ? "No confirmed matches" : "No rooms available"}</h2>
          <p>
            {filters.separateBeds
              ? "Separate adult beds are unverified. Change this requirement only if sharing is acceptable."
              : "No verified match for this stay. Try other dates or edit your preferences."}
          </p>
        </div>
      )}
      {results.map(({ room: item, differences }) => (
        <RoomCard key={item.id} room={item} offer={item} notes={differences}>
          <button className="btn" onClick={() => reviewFirst ? choose(item.id) : onSelect(item)}>
            {reviewFirst ? "Review & confirm" : "Select " + (item.roomCount > 1 ? item.roomCount + " rooms" : "room")}
          </button>
          {!reviewFirst && <button className="text-link" onClick={() => choose(item.id)}>
            Room details
          </button>}
        </RoomCard>
      ))}
      {room && (
        <Sheet label={room.name + " details"} close={() => choose(undefined)}>
          <button
            className="close"
            aria-label="Close room details"
            onClick={() => choose(undefined)}
          >
            ×
          </button>
          <div className="detail-scroll">
            <Photo room={room} />
            <div className="room-copy">
              <h2>{room.name}</h2>
              <p className="spec">
                {capacity
                  ? "Sleeps " + capacity + " per room"
                  : "Sleeping capacity unknown"}
                {room.isQuietZone && " · Quiet Zone"} ·{" "}
                {formatCurrency(room.nightlyRateCents)} per room / night
              </p>
              <p>{room.description}</p>
              <h3>In your room</h3>
              <p>{room.amenities.join(" · ")}</p>
              <details>
                <summary>Arrival &amp; stay policies</summary>
                {policies.map((policy) => (
                  <p key={policy.category}>{policy.content}</p>
                ))}
              </details>
              <HoldAction room={room} filters={filters} />
            </div>
          </div>
          <footer>
            <p>
              {formatStayDate(filters.checkIn)} –{" "}
              {formatStayDate(filters.checkOut)} · {filters.guests}{" "}
              {filters.guests === 1 ? "guest" : "guests"}
            </p>
            <div className="line">
              <strong>
                {room.roomCount} {room.roomCount === 1 ? "room" : "rooms"} ·{" "}
                {room.nights} {room.nights === 1 ? "night" : "nights"} ·{" "}
                {formatCurrency(room.totalPriceCents)}
              </strong>
              <button className="btn" onClick={() => onSelect(room)}>
                {reviewFirst ? "Confirm & continue to checkout" : "Continue to checkout"}
              </button>
            </div>
          </footer>
        </Sheet>
      )}
    </section>
  );
}
