import { roomImage } from "@/data/rooms";
import { config } from "dotenv";

config({ path: ".env.local" });

const INITIAL_ROOMS = [
  {
    slug: "garden-courtyard-king",
    name: "Garden Courtyard King",
    description:
      "Ground-floor sanctuary opening onto a private botanical courtyard with triple-pane acoustic glass.",
    totalUnits: 2,
    nightlyRateCents: 18500,
    maxGuests: 2,
    isQuietZone: true,
    amenities: ["Private Patio", "Acoustic Glass", "Espresso Bar", "Rain Shower"],
    imageUrl: "/images/rooms/garden-king.jpg",
  },
  {
    slug: "pinecrest-canopy-suite",
    name: "Pinecrest Canopy Suite",
    description:
      "Corner forest-view suite featuring a separate alcove daybed ideal for families with a toddler.",
    totalUnits: 1,
    nightlyRateCents: 24000,
    maxGuests: 3,
    isQuietZone: true,
    amenities: ["Toddler Daybed", "Soaking Tub", "Forest Balcony", "Crib Ready"],
    imageUrl: "/images/rooms/canopy-suite.jpg",
  },
  {
    slug: "artisan-loft-studio",
    name: "Artisan Loft Studio",
    description:
      "Double-height timber loft in the main social wing with a dedicated workstation and kitchenette.",
    totalUnits: 2,
    nightlyRateCents: 21000,
    maxGuests: 4,
    isQuietZone: false,
    amenities: ["Kitchenette", "Ergonomic Desk", "High Ceilings", "Smart TV"],
    imageUrl: "/images/rooms/artisan-loft.jpg",
  },
  {
    slug: "conservatory-penthouse",
    name: "The Conservatory Penthouse",
    description:
      "Top-floor private residence with panoramic ridge views, wraparound terrace, and VIP airport transfer.",
    totalUnits: 1,
    nightlyRateCents: 39000,
    maxGuests: 4,
    isQuietZone: true,
    amenities: [
      "Private Terrace",
      "Free Airport Pickup",
      "Late Checkout Included",
      "Fireplace",
    ],
    imageUrl: "/images/rooms/penthouse.jpg",
  },
] as const;

async function seedRooms() {
  const [{ closeDatabase, getDatabase }, { roomTypes }] = await Promise.all([
    import("@/db"),
    import("@/db/schema"),
  ]);

  for (const preset of INITIAL_ROOMS) {
    const room = { ...preset, imageUrl: roomImage(preset) };
    await getDatabase()
      .insert(roomTypes)
      .values({ ...room, amenities: [...room.amenities] })
      .onConflictDoUpdate({
        target: roomTypes.slug,
        set: {
          name: room.name,
          description: room.description,
          totalUnits: room.totalUnits,
          nightlyRateCents: room.nightlyRateCents,
          maxGuests: room.maxGuests,
          isQuietZone: room.isQuietZone,
          amenities: [...room.amenities],
          imageUrl: room.imageUrl,
        },
      });
  }

  console.log(`Seeded ${INITIAL_ROOMS.length} rooms.`);
  await closeDatabase();
}

seedRooms()
  .catch((error: unknown) => {
    console.error("Room seed failed:", error);
    process.exitCode = 1;
  });
