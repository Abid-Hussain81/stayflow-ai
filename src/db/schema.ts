import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const bookingStatusEnum = pgEnum("booking_status", [
  "HOLD",
  "CONFIRMED",
  "CANCELLED",
]);

export const roomTypes = pgTable("room_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  totalUnits: integer("total_units").notNull(),
  nightlyRateCents: integer("nightly_rate_cents").notNull(),
  maxGuests: integer("max_guests").notNull(),
  isQuietZone: boolean("is_quiet_zone").default(false).notNull(),
  amenities: text("amenities").array().notNull(),
  imageUrl: text("image_url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roomTypeId: uuid("room_type_id")
      .notNull()
      .references(() => roomTypes.id, { onDelete: "restrict" }),
    ownerHash: text("owner_hash"),
    specialRequests: text("special_requests"),
    guestName: text("guest_name").notNull(),
    guestEmail: text("guest_email").notNull(),
    roomCount: integer("room_count").notNull().default(1),
    guestsCount: integer("guests_count").notNull(),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    totalPriceCents: integer("total_price_cents").notNull(),
    status: bookingStatusEnum("status").default("HOLD").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    stripeSessionId: text("stripe_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_bookings_availability").on(
      table.roomTypeId,
      table.status,
      table.checkIn,
      table.checkOut,
      table.expiresAt,
    ),
  ],
);

export const hotelPolicies = pgTable("hotel_policies", {
  id: uuid("id").defaultRandom().primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull().unique(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: 768 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
