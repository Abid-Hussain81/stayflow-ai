"use client";
import { sleepingCapacity } from "@/lib/occupancy";
import { HotelIcon } from "@/components/HotelIcon";
import { useState } from "react";
import Image from "next/image";
import type { ReactNode } from "react";
import { roomImage } from "@/data/rooms";
import { formatCurrency } from "@/lib/format";
import type { RoomAvailabilityDTO, BookingHoldResultDTO } from "@/types/hotel";

type Props = {
  room: BookingHoldResultDTO["room"];
  offer?: RoomAvailabilityDTO;
  children: ReactNode;
  notes?: string[];
};

export function Photo({ room }: Pick<Props, "room">) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="photo">
      {failed ? (
        <span>Room photograph unavailable</span>
      ) : (
        <Image
          src={roomImage(room)}
          alt={room.name}
          fill
          sizes="(max-width: 760px) 100vw, 620px"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export function RoomCard({ room, offer, children, notes }: Props) {
  const count = offer?.roomCount ?? 1;
  const capacity = sleepingCapacity(room);
  return (
    <article className={offer ? "listing" : "suite"}>
      <Photo room={room} />
      <div className="room-copy">
        <h3>
          {count > 1 && count + " × "}
          {room.name}
        </h3>
        <p className="spec">
          <HotelIcon name="guests" size={16} />
          {capacity ? "Sleeps " + capacity : "Sleeping capacity unknown"}
          {capacity &&
            count > 1 &&
            " per room · " + count * capacity + " total"}
          {room.isQuietZone && (
            <span className="quiet-label">
              <HotelIcon name="moon" size={15} />
              Quiet Zone
            </span>
          )}
        </p>
        <p className="description">{room.description}</p>
        {offer && (
          <ul className="features">
            {room.amenities.slice(0, 2).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        {!!notes?.length && <p className="warning">{notes.join(" · ")}</p>}
      </div>
      <div className="rate">
        {offer ? (
          <>
            <p>
              Total for {offer.nights} {offer.nights === 1 ? "night" : "nights"}
              {count > 1 && " · " + count + " rooms"}
            </p>
            <strong>{formatCurrency(offer.totalPriceCents)}</strong>
            <p>{formatCurrency(room.nightlyRateCents)} per room / night</p>
            <p className="stock">
              {offer.availableNow} {offer.availableNow === 1 ? "room" : "rooms"}{" "}
              available
            </p>
          </>
        ) : (
          <p>
            <small>From</small>
            <strong>{formatCurrency(room.nightlyRateCents)}</strong> / night
          </p>
        )}
        {children}
      </div>
    </article>
  );
}
