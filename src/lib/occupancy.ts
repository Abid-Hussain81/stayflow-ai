// Explicit demo inventory, independent of the legal occupancy limit.
// No verified ages or setup rules exist for cots or the Canopy toddler daybed.
// Reserve a standard sleeping place for every child as well as every adult.
export const standardPlaces = new Map<string, number>([
  ["garden-courtyard-king", 2],
  ["pinecrest-canopy-suite", 2],
  ["artisan-loft-studio", 4],
  ["conservatory-penthouse", 4],
]);

type Inventory = { slug: string; maxGuests: number };

export function sleepingCapacity(room: Inventory) {
  const places = standardPlaces.get(room.slug);
  return places && places > 0 ? Math.min(room.maxGuests, places) : undefined;
}

export function validatePartyAllocation(
  room: Inventory,
  guests: number,
  children = 0,
) {
  const places = sleepingCapacity(room);
  if (
    !places ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    !Number.isInteger(children) ||
    children < 0 ||
    children >= guests
  )
    return null;
  const roomCount = Math.ceil(guests / places);
  // If children are declared, each occupied room needs an accompanying adult.
  return guests - children >= roomCount ? roomCount : null;
}
