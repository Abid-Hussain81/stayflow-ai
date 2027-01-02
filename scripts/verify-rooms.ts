// Import the application database only after the caller sets DATABASE_URL.
export async function verifyRooms() {
  const { closeDatabase, getDatabase } = await import("../src/db");
  try {
    const { roomTypes } = await import("../src/db/schema");
    const { checkAvailability } = await import("../src/services/room-tools");
    const { dateFromToday } = await import("../src/lib/dates");
    const inventory = await getDatabase().select().from(roomTypes).limit(4);
    if (!inventory.length) {
      console.error("Room catalog is empty. Check the project.");
      throw new Error("EMPTY_CATALOG");
    }
    for (const guests of [2, 5]) {
      const rooms = await checkAvailability({
        checkIn: dateFromToday(14), checkOut: dateFromToday(16), guests, quietZone: false,
      });
      console.log("Availability query passed for %d guests (%d options).", guests, rooms.length);
    }
  } finally {
    await closeDatabase();
  }
}
