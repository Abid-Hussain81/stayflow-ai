"use client";

import Link from "next/link";
import { useConcierge } from "../chat/ConciergeProvider";
import { HotelIcon } from "../HotelIcon";
import { readSearch, searchQuery } from "@/lib/search";
import { addDays } from "@/lib/dates";

export function RoomDetailsLink({ slug, name }: { slug: string; name: string }) {
  const { context } = useConcierge();
  const stay = { ...readSearch(new URLSearchParams()), ...context };
  if (!context.checkOut && context.checkIn) stay.checkOut = addDays(stay.checkIn, 1);
  const suffix = Object.keys(context).length ? "?" + searchQuery(stay) : "";
  return (
    <Link
      href={"/rooms/" + encodeURIComponent(slug) + suffix}
      prefetch={false}
      className="text-link"
      aria-label={"Check dates for " + name}
    >
      Check dates <HotelIcon name="arrow" size={16} />
    </Link>
  );
}
