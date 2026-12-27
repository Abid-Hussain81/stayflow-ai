# StayFlow AI

Autonomous hotel concierge and dual-flow booking platform built with Next.js,
TypeScript, Drizzle ORM, PostgreSQL, and pgvector.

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

6. Start the development server:

   ```bash
   npm run dev
   ```

## Free deployment

- Deploy the Next.js application to Vercel.
- Use Supabase PostgreSQL for the production database so `pgvector` is available
  without maintaining a separate server.
- In Vercel, add `DATABASE_URL` using Supabase's pooled transaction connection
  string.
- Keep local PostgreSQL as an optional development database. The app's database
  client uses a single serverless connection and disables prepared statements,
  which is compatible with Supabase transaction pooling.
