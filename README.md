# StayFlow AI

Pinecrest is a boutique hotel booking demo built with Next.js, TypeScript,
Drizzle ORM and PostgreSQL. Classic search and the AI concierge share one
inventory service. Stripe test checkout verifies a simulated card payment before confirmation.

## Try the booking flow

1. Search for two guests with Quiet Zone enabled or choose **Plan with AI**
   and ask for a quiet room for two under $200 per night. Include dates or
   answer the follow-up question.
2. Open the concierge on the results page. Ask which room fits the current
   search. Select **Edit search** to change dates, guests or remove preferences.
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
- `/checkout` — 30-minute hold and Stripe-hosted test checkout
- Persistent AI concierge, editable voice transcripts and session-scoped hold release

For direct Gemini chat, set `GEMINI_API_KEY` in `.env.local` to your Google AI
Studio key and restart Next.js. Both chat interfaces use Gemini 3.5 Flash-Lite
when this key is set. Otherwise chat uses Vercel AI Gateway. Voice and optional
vector search still require Gateway credentials (`AI_GATEWAY_API_KEY` locally
or deployment OIDC on Vercel).

## Stripe Checkout

1. In the ignored `.env.local`, set `STRIPE_SECRET_KEY` to a test secret beginning
   with `sk_test_` and `APP_URL` to the application origin (locally
   `http://localhost:3000`). Hosted checkout does not use a publishable key.
2. With an authenticated Stripe CLI, run
   `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
   Set `STRIPE_WEBHOOK_SECRET` to the listener's signing secret and restart Next.js.
3. Create a hold, choose **Continue to Stripe Checkout**, and use a Stripe
   test card. Returning without paying allows you to resume the same session.
   Checkout starts a single 31-minute payment window. Releasing a hold
   expires its open Stripe session first.
4. For a deployed test environment, use its HTTPS origin and register
   `/api/stripe/webhook` for `checkout.session.completed`,
   `checkout.session.expired` and `checkout.session.async_payment_succeeded`.
   Use that endpoint's own signing secret.

The server uses the saved USD total, checks the session and ownership, and
accepts only test payments. An authenticated return-page lookup and signed
webhook both use the same settlement function. Late payments on expired
holds trigger a test refund. No production payments are supported.

## AI room finder

Both entry points share a single in-memory conversation. The server sends
Gemini the latest request, bounded prior question and search preferences.
Use the private hold form for guest details. Keep sensitive information out
of free text. The planning model only produces typed intent and source
selections. The server renders catalog facts, prices and availability.
The booking service checks the displayed total under a row lock.

Classic and AI searches accept 1–8 guests. Each offer uses the minimum number
of rooms of one type needed for the group. The nightly USD budget applies to
the combined rate. For example, five guests need two Artisan Loft Studios
at $210 each, or $420 per night when both are available.

Weekends run Friday through Sunday in Pacific time. "This weekend" uses the upcoming
Friday, "next weekend" the following one. A vague weekend prompts for dates.
Without either credential the AI route fails closed and classic search
remains available. Run `npm run test:planner` with offline model fixtures.

## Hotel policy retrieval

Keyword search uses the same published policies as the homepage. To add
semantic ranking, enable pgvector, apply the schema and configure AI Gateway.
Run `npm run db:seed-policies` to embed the four public policies using
`openai/text-embedding-3-small` at 768 dimensions, then set
`POLICY_VECTOR_SEARCH=true` and restart. Reindex after policy edits. Search
falls back to the published text if the provider or database is unavailable.

## Verification and deployment notes

Before deploying group bookings, apply migration
[`0002_room_quantity.sql`](drizzle/0002_room_quantity.sql) using
`.\scripts\setup-supabase.ps1 -MigrateOnly` with the hosted session pooler connection for a
migration-managed database. Existing reservations default to one room.
Skip room seeding on an existing hotel database.

- Run `npm run lint`, `npx tsc --noEmit` and `npm run build`.
- Run `npm run db:test-booking` on a test database. It creates a unique room,
  tests concurrent holds, expiry, ownership, budget and special requests,
  verifies simulated Stripe payments and signed events, and removes its fixtures.
- Run `npm run test:policies` to test retrieval and provider failure offline.
- Existing databases need nullable `owner_hash` and `special_requests` columns.
  Use `npm run db:push` for schema-push installations, or apply the generated
  migration with `npm run db:migrate` for migration-managed installations.
  Legacy holds have no owner and expire normally.
- The payment flow requires the existing `bookings.stripe_session_id` column.
- Rate limits run per process and use the Vercel client IP on Vercel. Other
  environments share one local bucket per endpoint. Use a shared store or
  gateway limits before scaling to multiple instances.
- Use fictional guest data. Chat and recorded audio may be sent to AI providers.

## Deployment

[Follow the Windows setup guide](DEPLOYMENT.md) for a fresh Supabase database,
Vercel settings, Stripe test checkout and read-only smoke tests.

- Deploy the Next.js application to Vercel.
- Use Supabase PostgreSQL for the production database so `pgvector` is available
  without maintaining a separate server.
- In Vercel, add `DATABASE_URL` using Supabase's pooled transaction connection
  string.
- Keep local PostgreSQL as an optional development database. The app's database
  client uses a single serverless connection and disables prepared statements,
  which is compatible with Supabase transaction pooling.
