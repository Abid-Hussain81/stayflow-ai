import { formatStayDate } from "@/lib/dates";
import type { Plan } from "@/types/planner";
import { formatCurrency } from "@/lib/format";

// Informational only: no checkout link, hold action or saved filter update.
export function Comparison({ preview }: { preview?: Plan["comparison"] }) {
  if (!preview) return null;
  const { checkIn, checkOut, guests, children = 0, maxPrice, quietZone, singleRoom, separateBeds } = preview.filters;
  const adults = guests - children;
  return (
    <div>
      <p className="mt-2 text-sm">
        {formatStayDate(checkIn)} – {formatStayDate(checkOut)} · {adults} {adults === 1 ? "adult" : "adults"}
        {children > 0 && " · " + children + (children === 1 ? " child" : " children")}
        {maxPrice != null ? " · Up to $" + maxPrice + "/night combined" : " · No price limit"}
        {quietZone && " · Quiet Zone"}{singleRoom && " · One room"}{separateBeds && " · Separate beds"}
      </p>
    <ul className="mt-2 space-y-1 text-sm" aria-label="Temporary comparison">
      {preview.results.map(({ room, differences }) => (
        <li key={room.id}>
          {room.roomCount} ×{" "}
          <strong>{room.name}</strong> ·{" "}
          {formatCurrency(room.roomCount * room.nightlyRateCents)}/night
          {differences.length > 0 && " · " + differences.join(" · ")}
        </li>
      ))}
    </ul>
    </div>
  );
}
