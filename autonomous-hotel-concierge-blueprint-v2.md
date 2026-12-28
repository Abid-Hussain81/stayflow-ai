# Autonomous Hotel Concierge & Dual-Flow Booking Engine (v2)

## 1. Project Overview & System Goals
This project is a production-grade **Boutique Hotel Direct-Booking Platform** (**The Pinecrest Boutique Hotel**) featuring two unified booking entry points backed by a single deterministic domain layer:
1. **Classic Search & Checkout Flow:** Standard date/guest search bar, room listing grid, room detail view, 30-minute hold creation, and Stripe Checkout.
2. **Multimodal AI Concierge Widget (Text + Voice):** Conversational assistant powered by the Vercel AI SDK that transcribes voice input, extracts structured JSON filters for SQL availability queries, performs vector search (`pgvector`) on unstructured hotel policies, places 30-minute room holds, and renders interactive Generative UI cards.

### Core Engineering Principles
* **Single Source of Truth (`booking.service.ts`):** Both the classic REST/Server Action UI and the AI agent invoke the exact same TypeScript domain functions. A room placed on a 30-minute hold via the AI chat widget immediately becomes unavailable on the classic search results page (and vice versa).
* **Structured JSON vs. Vector Embeddings Separation:** Exact filters (`checkIn`, `checkOut`, `guests`, `maxPrice`, `quietZone`) are never embedded—the LLM parses them into strict Zod-validated JSON arguments for SQL queries. Only unstructured semantic questions (policies, crib availability, airport shuttle details) use vector embeddings.
* **Timestamp-Driven Inventory Concurrency:** No mutable availability counters or background cron jobs. Inventory is computed dynamically from `total_units` minus active `'CONFIRMED'` bookings and unexpired `'HOLD'` records (`expires_at > NOW()`), protected by PostgreSQL row-level locks (`SELECT ... FOR UPDATE`).

---

## 2. Tech Stack (100% Free-Tier Compatible)
* **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
* **AI Orchestration:** Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`)
* **LLM & Voice Providers (Free Tier):**
  * **Reasoning & Tool Calling:** Google AI Studio (`gemini-2.5-flash`) with OpenRouter/Groq fallback
  * **Voice-to-Text (STT):** Groq Whisper (`whisper-large-v3-turbo`) via `/api/voice/transcribe`
  * **Embeddings:** Google AI Studio (`text-embedding-004`, 768 dimensions)
* **Database & Vector Store:** Supabase (PostgreSQL + `pgvector`)
* **ORM & Migrations:** Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `postgres`)
* **Validation:** Zod
* **Payments (Sandbox):** Stripe Checkout (Test Mode)

---

## 3. Repository Structure & Separation of Concerns

```text
src/
├── db/
│   ├── index.ts                  # Postgres connection pool & Drizzle instance
│   ├── schema.ts                 # Drizzle tables, enums, indexes, and pgvector column
│   └── seed.ts                   # Complete idempotent seed script (rooms + policy embeddings)
├── services/
│   ├── booking.service.ts        # Shared SQL availability, 30-min holds, confirm & demo reset
│   └── policy.service.ts         # Google embedding generator + pgvector similarity search
├── ai/
│   ├── tools.ts                  # Zod-validated Vercel AI SDK tool definitions
│   └── prompts.ts                # System prompt with strict anti-hallucination guardrails
├── app/
│   ├── page.tsx                  # Hotel landing page with Classic Search Bar + AI Chat Widget
│   ├── rooms/[slug]/page.tsx     # Room detail page with live hold & checkout trigger
│   └── api/
│       ├── rooms/search/route.ts # REST endpoint for Classic Search Bar
│       ├── bookings/hold/route.ts# REST endpoint for Classic "Reserve / Hold" button
│       ├── voice/transcribe/route.ts # Groq Whisper audio-to-text endpoint
│       ├── chat/route.ts         # Streaming Vercel AI SDK multi-step agent loop
│       └── demo/reset/route.ts   # Manual one-click reset for active 30-min holds
└── components/
    ├── search/
    │   ├── ClassicSearchBar.tsx  # Date picker, guest selector, quiet-zone toggle
    │   └── RoomGrid.tsx          # Renders available rooms & live hold badges
    └── chat/
        ├── ConciergeWidget.tsx   # Floating/docked chat drawer with mic recorder button
        ├── RoomOptionsCard.tsx   # Generative UI room cards rendered inside chat
        └── BookingHoldSummary.tsx# Live 30-min countdown & Human-in-the-Loop confirm button
```

---

## 4. End-to-End Dual-Flow Architecture

```text
┌─────────────────────────┐         ┌──────────────────────────────────────┐
│   Classic Search Bar    │         │   AI Concierge Widget (Text / Voice) │
└───────────┬─────────────┘         └──────────┬───────────────────────────┘
            │                                  │ (if voice: POST /api/voice/transcribe)
            │ GET /api/rooms/search            │ POST /api/chat (Vercel AI SDK)
            ▼                                  ▼
┌─────────────────────────┐         ┌──────────────────────────────────────┐
│  URL Query / Zod Parse  │         │  LLM Tool Router (Structured JSON)   │
└───────────┬─────────────┘         └───────┬──────────────────────┬───────┘
            │                               │                      │
            └───────────────┬───────────────┘                      │
                            ▼                                      ▼
            ┌───────────────────────────────┐      ┌───────────────────────────────┐
            │      booking.service.ts       │      │       policy.service.ts       │
            │  - checkRoomAvailability()    │      │  - embedQuery() -> pgvector   │
            │  - createRoomHold() (30 min)  │      │  - searchHotelPolicies()      │
            └───────────────┬───────────────┘      └───────────────┬───────────────┘
                            │                                      │
                            └──────────────────┬───────────────────┘
                                               ▼
                            ┌──────────────────────────────────────┐
                            │    Supabase PostgreSQL + pgvector    │
                            │  - room_types (static total_units)   │
                            │  - bookings (HOLD + expires_at)      │
                            │  - hotel_policies (vector 768)       │
                            └──────────────────────────────────────┘
```

### How Both Flows Interact in Real Time
1. **Classic Search Flow:**
   * Guest selects dates (`2027-02-12` to `2027-02-14`) and `2 guests` in `ClassicSearchBar.tsx`.
   * Frontend calls `GET /api/rooms/search?checkIn=2027-02-12&checkOut=2027-02-14&guests=2`.
   * Backend runs `checkRoomAvailability()` and returns only rooms where `total_units - active_bookings > 0`.
   * Guest opens `/rooms/pinecrest-canopy-suite` and clicks **Hold & Proceed to Checkout** -> calls `POST /api/bookings/hold` -> locks the room for 30 minutes and redirects to Stripe Checkout.
2. **AI Chat & Voice Flow:**
   * Guest taps the microphone icon in `ConciergeWidget.tsx` and says: *"Do you have a quiet room for 3 next Friday for 2 nights, and is crib setup free?"*
   * Audio blob posts to `POST /api/voice/transcribe` (Groq Whisper) -> returns plain text transcript.
   * Transcript streams to `POST /api/chat` -> Gemini 2.5 Flash invokes two tools in parallel:
     * `checkAvailability({ checkIn, checkOut, guests: 3, quietZoneOnly: true })` -> calls `booking.service.ts`.
     * `searchHotelPolicies({ query: "crib setup free" })` -> calls `policy.service.ts`.
   * Client renders `RoomOptionsCard` inside the chat stream. When the guest clicks **Hold This Room** (or asks the bot to hold it), `createRoomHold()` locks the room for **30 minutes**.
   * **Cross-UI Consistency:** If the user immediately refreshes the Classic Search Bar for those dates, the held room no longer appears until either the 30-minute `expires_at` timestamp passes or the **Reset Demo Holds** button is clicked.

---

## 5. Database Schema (`src/db/schema.ts`)

```typescript
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  date,
  timestamp,
  index,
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
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roomTypeId: uuid("room_type_id")
      .notNull()
      .references(() => roomTypes.id, { onDelete: "restrict" }),
    guestName: text("guest_name").notNull(),
    guestEmail: text("guest_email").notNull(),
    guestsCount: integer("guests_count").notNull(),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    totalPriceCents: integer("total_price_cents").notNull(),
    status: bookingStatusEnum("status").default("HOLD").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    stripeSessionId: text("stripe_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_bookings_availability").on(
      table.roomTypeId,
      table.status,
      table.checkIn,
      table.checkOut,
      table.expiresAt
    ),
  ]
);

export const hotelPolicies = pgTable("hotel_policies", {
  id: uuid("id").defaultRandom().primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull().unique(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: 768 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
```

---

## 6. Shared Domain Services (`src/services/booking.service.ts`)

```typescript
import { db } from "@/db";
import { bookings, roomTypes } from "@/db/schema";
import { and, eq, gt, lt, or, sql } from "drizzle-orm";

export interface AvailabilityParams {
  checkIn: string;
  checkOut: string;
  guests: number;
  maxNightlyRateCents?: number;
  quietZoneOnly?: boolean;
}

export async function checkRoomAvailability(params: AvailabilityParams) {
  const { checkIn, checkOut, guests, maxNightlyRateCents, quietZoneOnly } = params;

  const nights = Math.max(
    1,
    Math.ceil(
      (new Date(checkOut).getTime() - new Date(checkIn).getTime()) /
        (1000 * 60 * 60 * 24)
    )
  );

  const conditions = [sql`${roomTypes.maxGuests} >= ${guests}`];
  if (maxNightlyRateCents) {
    conditions.push(sql`${roomTypes.nightlyRateCents} <= ${maxNightlyRateCents}`);
  }
  if (quietZoneOnly) {
    conditions.push(eq(roomTypes.isQuietZone, true));
  }

  const rows = await db
    .select({
      id: roomTypes.id,
      slug: roomTypes.slug,
      name: roomTypes.name,
      description: roomTypes.description,
      totalUnits: roomTypes.totalUnits,
      nightlyRateCents: roomTypes.nightlyRateCents,
      maxGuests: roomTypes.maxGuests,
      isQuietZone: roomTypes.isQuietZone,
      amenities: roomTypes.amenities,
      imageUrl: roomTypes.imageUrl,
      occupiedUnits: sql<number>`COUNT(${bookings.id})::int`,
    })
    .from(roomTypes)
    .leftJoin(
      bookings,
      and(
        eq(bookings.roomTypeId, roomTypes.id),
        lt(bookings.checkIn, checkOut),
        gt(bookings.checkOut, checkIn),
        or(
          eq(bookings.status, "CONFIRMED"),
          and(eq(bookings.status, "HOLD"), gt(bookings.expiresAt, sql`NOW()`))
        )
      )
    )
    .where(and(...conditions))
    .groupBy(roomTypes.id);

  return rows
    .map((room) => {
      const availableNow = room.totalUnits - room.occupiedUnits;
      return {
        ...room,
        availableNow,
        nights,
        totalPriceCents: room.nightlyRateCents * nights,
      };
    })
    .filter((room) => room.availableNow > 0);
}

export async function createRoomHold(input: {
  roomTypeId: string;
  guestName: string;
  guestEmail: string;
  guestsCount: number;
  checkIn: string;
  checkOut: string;
}) {
  return await db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(roomTypes)
      .where(eq(roomTypes.id, input.roomTypeId))
      .for("update");

    if (!room) {
      throw new Error("ROOM_NOT_FOUND");
    }

    const [{ occupied }] = await tx
      .select({
        occupied: sql<number>`COUNT(${bookings.id})::int`,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.roomTypeId, input.roomTypeId),
          lt(bookings.checkIn, input.checkOut),
          gt(bookings.checkOut, input.checkIn),
          or(
            eq(bookings.status, "CONFIRMED"),
            and(eq(bookings.status, "HOLD"), gt(bookings.expiresAt, sql`NOW()`))
          )
        )
      );

    if (room.totalUnits - occupied <= 0) {
      throw new Error("ROOM_UNAVAILABLE_OR_HELD");
    }

    const nights = Math.max(
      1,
      Math.ceil(
        (new Date(input.checkOut).getTime() - new Date(input.checkIn).getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    const [hold] = await tx
      .insert(bookings)
      .values({
        roomTypeId: input.roomTypeId,
        guestName: input.guestName,
        guestEmail: input.guestEmail,
        guestsCount: input.guestsCount,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        totalPriceCents: room.nightlyRateCents * nights,
        status: "HOLD",
        expiresAt,
      })
      .returning();

    return {
      hold,
      roomName: room.name,
      expiresInMinutes: 30,
    };
  });
}

export async function resetActiveHolds() {
  return await db
    .update(bookings)
    .set({ status: "CANCELLED" })
    .where(eq(bookings.status, "HOLD"))
    .returning({ id: bookings.id });
}
```

---

## 7. Complete Seed Script (`src/db/seed.ts`)

Run via `npx tsx src/db/seed.ts`. Generates real 768-dimension embeddings via Google AI Studio (`text-embedding-004`) so vector policy search works immediately out of the box.

```typescript
import "dotenv/config";
import { db } from "./index";
import { roomTypes, hotelPolicies } from "./schema";
import { google } from "@ai-sdk/google";
import { embed } from "ai";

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
    totalUnits: 1, // Single physical unit: ideal for testing 30-minute hold lockouts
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
];

const INITIAL_POLICIES = [
  {
    category: "checkin_checkout",
    title: "Check-In and Late Checkout Rules",
    content:
      "Standard check-in begins at 3:00 PM and standard checkout is at 11:00 AM. Guests booking directly receive complimentary late checkout until 1:00 PM upon request. Extended checkout until 3:00 PM is available for $45 (complimentary for Conservatory Penthouse guests).",
  },
  {
    category: "transport",
    title: "Airport Pickup and Shuttle Service",
    content:
      "Private black-car airport pickup is available for $55 each way from the regional airport (25 minutes away). Airport pickup is complimentary for guests staying in The Conservatory Penthouse. Flight details must be shared at least 24 hours prior to arrival.",
  },
  {
    category: "family_amenities",
    title: "Cribs, Toddlers, and Family Gear",
    content:
      "Complimentary solid-wood baby cribs, bottle warmers, and toddler bed rails are available at zero extra charge in all Quiet Zone rooms (Garden Courtyard King, Pinecrest Canopy Suite, and Conservatory Penthouse).",
  },
  {
    category: "holds_cancellation",
    title: "30-Minute Room Holds and Cancellation Policy",
    content:
      "Rooms placed on hold via the website or AI concierge are exclusively reserved for 30 minutes while awaiting payment confirmation. If payment is not completed within 30 minutes, the hold expires automatically and the room returns to public inventory. Confirmed bookings may be cancelled free of charge up to 48 hours before check-in.",
  },
];

async function seed() {
  console.log("Seeding room_types...");
  for (const room of INITIAL_ROOMS) {
    await db.insert(roomTypes).values(room).onConflictDoNothing();
  }

  console.log("Seeding hotel_policies with embeddings...");
  for (const policy of INITIAL_POLICIES) {
    const { embedding } = await embed({
      model: google.textEmbeddingModel("text-embedding-004"),
      value: `${policy.title}: ${policy.content}`,
    });

    await db
      .insert(hotelPolicies)
      .values({
        ...policy,
        embedding,
      })
      .onConflictDoNothing();
  }

  console.log("Seed completed successfully.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
```

---

## 8. API Endpoints & Multimodal Handlers

### A. Classic Search REST Route (`src/app/api/rooms/search/route.ts`)
```typescript
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRoomAvailability } from "@/services/booking.service";

const searchSchema = z.object({
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.coerce.number().int().min(1).max(6).default(2),
  maxPrice: z.coerce.number().optional(),
  quietZone: z.enum(["true", "false"]).optional(),
});

export async function GET(req: NextRequest) {
  const parsed = searchSchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams.entries())
  );

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const rooms = await checkRoomAvailability({
    checkIn: parsed.data.checkIn,
    checkOut: parsed.data.checkOut,
    guests: parsed.data.guests,
    maxNightlyRateCents: parsed.data.maxPrice ? parsed.data.maxPrice * 100 : undefined,
    quietZoneOnly: parsed.data.quietZone === "true",
  });

  return NextResponse.json({ rooms });
}
```

### B. Voice-to-Text Route (`src/app/api/voice/transcribe/route.ts`)
Uses Groq's OpenAI-compatible Whisper endpoint to convert user voice recordings into text before passing them to `/api/chat`.

```typescript
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const audioFile = formData.get("file") as File | null;

  if (!audioFile) {
    return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
  }

  const groqForm = new FormData();
  groqForm.append("file", audioFile, "recording.webm");
  groqForm.append("model", "whisper-large-v3-turbo");
  groqForm.append("response_format", "json");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: groqForm,
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Transcription failed" }, { status: 502 });
  }

  const data = await res.json();
  return NextResponse.json({ text: data.text });
}
```

### C. Vercel AI SDK Streaming Agent (`src/app/api/chat/route.ts`)
* Uses `streamText` with `maxSteps: 5`.
* Registers 4 Zod-validated tools:
  1. `checkAvailability` -> wraps `checkRoomAvailability()`
  2. `searchHotelPolicies` -> wraps `searchHotelPolicies()` (`pgvector` cosine distance `<=>`)
  3. `placeThirtyMinuteHold` -> wraps `createRoomHold()`
  4. `createCheckoutLink` -> creates a Stripe Checkout URL **only** after explicit user confirmation on the UI hold card.

---

## 9. Environment Variables & Build Checklist

### Required `.env.local` Variables
```env
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres"
GOOGLE_GENERATIVE_AI_API_KEY="AIza..."
GROQ_API_KEY="gsk_..."
STRIPE_SECRET_KEY="sk_test_..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### Execution Order for Claude Code / Codex
1. Initialize Next.js App Router project and install `ai @ai-sdk/google zod drizzle-orm postgres stripe` + dev dependencies `drizzle-kit tsx`.
2. Run `CREATE EXTENSION IF NOT EXISTS vector;` in Supabase SQL Editor.
3. Create `src/db/schema.ts` and push schema via `npx drizzle-kit push`.
4. Run `npx tsx src/db/seed.ts` to populate the 4 boutique rooms and embedded policies.
5. Implement `src/services/booking.service.ts` and `src/services/policy.service.ts`.
6. Build the REST routes (`/api/rooms/search`, `/api/bookings/hold`, `/api/voice/transcribe`, `/api/demo/reset`) and the AI route (`/api/chat`).
7. Build the frontend pages (`/` with Classic Search + AI Widget, `/rooms/[slug]`) and verify end-to-end lockout behavior:
   * Book or hold **Pinecrest Canopy Suite** (`totalUnits: 1`) via the AI chat widget.
   * Immediately search the same dates on the Classic Search Bar -> verify the suite is hidden for 30 minutes.
   * Click **Reset Demo Holds** -> verify the suite immediately reappears.
