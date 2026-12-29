"use client";

import Link from "next/link";
import { useConcierge } from "../chat/ConciergeProvider";
import { HotelIcon } from "../HotelIcon";
import { searchQuery } from "@/lib/search";
import { preferences } from "@/types/planner";

export function QuietRoomLink() {
  const { context } = useConcierge();
  const stay = preferences.safeParse({ ...context, quietZone: true });
  const query = stay.success ? searchQuery(stay.data) : "quietZone=true";
  return (
    <Link className="btn" href={"/rooms?" + query}>
      Explore quiet rooms <HotelIcon name="arrow" size={18} />
    </Link>
  );
}
