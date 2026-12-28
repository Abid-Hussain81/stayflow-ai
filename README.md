# StayFlow AI

Pinecrest is a boutique hotel booking demo built with Next.js, TypeScript,
Drizzle ORM and PostgreSQL. Classic search and the AI concierge share one
inventory service. Checkout records a demo reservation without taking payment.

## Try the booking flow

1. Search for two guests with Quiet Zone enabled and a $200 nightly limit.
   The seeded Garden Courtyard King qualifies when available.
2. Open the concierge on the results page. Ask which room fits the current
   search. Select **Compare all matching rooms** to reuse the AI filters.
3. Hold a room with fictional guest details. Refresh checkout to see the
   saved request. A second browser cannot access the hold with its ID alone.
4. Choose **Release my holds** to free this browser's active holds.
   Confirmed demo bookings remain in inventory.

The service counts peak nightly occupancy across the stay and locks the room
type while creating a hold. Checkout uses the held price even if rates change.
Dates use Pacific time and stays are limited to 365 nights.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a PostgreSQL database named `stayflow`.
3. Copy `.env.example` to `.env.local` and set `DATABASE_URL`.
4. Install the `pgvector` extension in PostgreSQL.
5. Apply the Drizzle schema:

   ```bash
   npm run db:push
   ```

6. For a fresh demo database, run `npm run db:seed-rooms`. This updates matching
   room records, so skip it on a populated property database.
7. Start the development server:

   ```bash
   npm run dev
   ```

8. Open `http://localhost:3000`.

The app includes:

- `/` — hotel landing page and classic search
- `/rooms` — live availability, room details, and selection
- `/checkout` — 30-minute hold and demo booking confirmation
- Persistent AI concierge, editable voice transcripts and session-scoped hold release

AI chat and voice use Vercel AI Gateway model IDs. On Vercel, the deployment
OIDC token is used automatically. For local AI calls, set
`AI_GATEWAY_API_KEY` in `.env.local` as shown in `.env.example`.

## Verification and deployment notes

- Run `npm run lint`, `npx tsc --noEmit` and `npm run build`.
- Run `npm run db:test-booking` on a test database. It creates a unique room,
  tests concurrent holds, expiry, ownership, budget and special requests,
  and removes its fixtures. It does not call the AI provider.
- Existing databases need nullable `owner_hash` and `special_requests` columns.
  Use `npm run db:push` for schema-push installations, or apply the generated
  migration with `npm run db:migrate` for migration-managed installations.
  Legacy holds have no owner and expire normally.
- The policy tool reads the same published facts as the homepage. The vector
  table is reserved for future knowledge retrieval.
- Rate limits run per process and use the Vercel client IP on Vercel. Other
  environments share one local bucket per endpoint. Use a shared store or
  gateway limits before scaling to multiple instances.
- Use fictional guest data. Chat and recorded audio may be sent to AI providers.

## Deployment

- Deploy the Next.js application to Vercel.
- Use Supabase PostgreSQL for the production database so `pgvector` is available
  without maintaining a separate server.
- In Vercel, add `DATABASE_URL` using Supabase's pooled transaction connection
  string.
- Keep local PostgreSQL as an optional development database. The app's database
  client uses a single serverless connection and disables prepared statements,
  which is compatible with Supabase transaction pooling.
