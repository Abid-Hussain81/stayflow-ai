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

export function RoomCard({ room, offer, children, notes }: Props) {
  const count = offer?.roomCount ?? 1;
  return (
    <article className="@container overflow-hidden rounded-2xl border border-stone-200 bg-white text-left text-stone-900 shadow-sm">
      <div className="grid @3xl:grid-cols-[32%_1fr_15rem]">
        <div className="relative aspect-[2.1] overflow-hidden bg-stone-100 @3xl:aspect-auto @3xl:min-h-64">
          <Image src={roomImage(room)} alt={room.name} fill sizes="(max-width: 680px) 95vw, 480px" className="object-cover" />
          {room.isQuietZone && <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-emerald-950 shadow-sm">Quiet Zone</span>}
        </div>
        <div className="min-w-0 p-4 @lg:p-6">
          <h3 className="text-lg font-semibold leading-tight tracking-tight text-emerald-950 @lg:text-2xl">
            {count > 1 && <span className="text-emerald-700">{count} × </span>}{room.name}
          </h3>
          <div className="mt-2 flex items-center gap-2 text-xs font-medium text-stone-600 @lg:text-sm">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6"/>
            </svg>
            Sleeps {room.maxGuests} per room{count > 1 && " · " + count * room.maxGuests + " total"}
          </div>
          <p className="mt-3 hidden text-sm leading-6 text-stone-600 @lg:block">{room.description}</p>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 text-stone-700 @lg:text-sm">
            {room.amenities.map(item => <li className="flex items-center gap-1.5" key={item}>
              <span aria-hidden="true" className="text-emerald-700">✓</span>{item}
            </li>)}
          </ul>
          {!!notes?.length && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-950">{notes.join(" · ")}</p>}
        </div>
        <div className="flex flex-col justify-center gap-3 border-t border-stone-200 bg-[#fafaf7] p-4 @lg:p-6 @3xl:border-l @3xl:border-t-0 @3xl:text-right">
          <div>
            {offer && <p className="text-xs font-medium text-stone-600">{count} {count === 1 ? "room" : "rooms"} · {offer.nights} {offer.nights === 1 ? "night" : "nights"}</p>}
            <p className="text-2xl font-semibold tracking-tight text-emerald-950">
              {formatCurrency(offer?.totalPriceCents ?? room.nightlyRateCents)}
              <span className="text-sm font-normal tracking-normal text-stone-600">{offer ? " total" : " / night"}</span>
            </p>
            {offer && <p className="text-xs leading-5 text-stone-600">{formatCurrency(room.nightlyRateCents)} per room / night</p>}
            {offer && <p className="mt-1 text-xs font-medium text-emerald-800">{offer.availableNow} {offer.availableNow === 1 ? "room" : "rooms"} available</p>}
          </div>
          {children}
        </div>
      </div>
    </article>
  );
}
