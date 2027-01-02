import type { Plan } from "@/types/planner";
import { formatCurrency } from "@/lib/format";

// Informational only: no checkout link, hold action or saved filter update.
export function Comparison({ preview }: { preview?: Plan["comparison"] }) {
  if (!preview?.results.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm" aria-label="Temporary comparison">
      {preview.results.map(({ room, differences }) => (
        <li key={room.id}>
          {room.roomCount > 1 && room.roomCount + " × "}
          <strong>{room.name}</strong> ·{" "}
          {formatCurrency(room.roomCount * room.nightlyRateCents)}/night
          {differences.length > 0 && " · " + differences.join(" · ")}
        </li>
      ))}
    </ul>
  );
}
