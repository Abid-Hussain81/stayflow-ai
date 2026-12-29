# Publish the Pinecrest demo from Windows

Use a dedicated demo project with fictional guest data. The commands below
are for a future deployment. Only the final deploy command publishes the app.
Run PowerShell from `D:\StayFlow-AI`. Keep your existing `.env.local` unchanged.

## Upgrade an existing StayFlow database

For a Supabase project previously initialized with this script, use the
session pooler URI on port 5432 and enter the database password separately.
Run this from the updated checkout before publishing the group booking code.

```powershell
.\scripts\setup-supabase.ps1 -MigrateOnly
```

This applies pending Drizzle migrations and skips the demo seed. Migration
0002 adds `bookings.room_count` with a default of one for existing bookings.
The remaining setup instructions are for a new project.

## 1. Create an empty hosted database

1. Open [Supabase New Project](https://supabase.com/dashboard/new). Choose
   a region close to your Vercel functions and save the database password in a
   password manager. The database password is separate from the Supabase API keys.
2. This app uses PostgreSQL directly. Disable the Data API for this new project
   in its API settings or disable automatic exposure of new tables before migrating.
   See [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api).
3. In **Connect**, choose **Session pooler** on port **5432**. Copy the URI
   unchanged. The setup script asks separately for the raw database password.
   Keep the username, host and database supplied by Supabase. You will also need
   the separate **Transaction pooler** URI on port **6543** for the app.
   [Connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)

## 2. Apply the schema and load the four demo rooms

Use a fresh PowerShell window. Only use a new, empty StayFlow database.
The seed updates room types with matching slugs. It does not copy local
bookings or guest records. The first migration installs the vector extension.

```powershell
Set-Location D:\StayFlow-AI
.\scripts\setup-supabase.ps1
```

Use `-CheckOnly` for a connection check without migrations or seeding. The script ignores the password field in the copied URI and encodes the separately entered database password automatically.

In Supabase SQL Editor, apply this additional protection to the new tables
and check the counts. The server uses the pooler's database owner connection.
No public browser policies are needed.

```sql
alter table public.bookings enable row level security;
alter table public.room_types enable row level security;
alter table public.hotel_policies enable row level security;
select (select count(*) from public.room_types) as rooms,
       (select count(*) from public.bookings) as bookings;
```

Expect four room types and zero bookings. Avoid running booking tests or
policy embedding jobs on this database.

## 3. Link Vercel and configure the server

Use the [Vercel CLI](https://vercel.com/docs/cli/link) from the local folder
so the current uncommitted files are included when you deploy.

```powershell
npx vercel@latest login
npx vercel@latest link
```

Choose your team, create a new project, use the current directory and select
Next.js defaults. Decline any offer to overwrite local environment files.
In project **Settings → Domains**, find the assigned production hostname.
In **Settings → Environment Variables**, add these for **Production** only.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Supabase transaction pooler URI, port 6543, with encoded password |
| `APP_URL` | Full assigned HTTPS origin, e.g. `https://your-project.vercel.app` |
| `GEMINI_API_KEY` | Google AI Studio key for chat. Check quota and billing before public access. |
| `STRIPE_SECRET_KEY` | Stripe sandbox secret beginning with `sk_test_` |
| `POLICY_VECTOR_SEARCH` | `false` for published policy lookup without embedding calls |

Paste values without surrounding quotes. Never use a public variable prefix.
Leave `STRIPE_WEBHOOK_SECRET` unset while skipping webhooks. Test checkout
relies on the guest returning to the success page for reconciliation.
Voice and optional embeddings still use AI Gateway. Verify access and costs
before using those features. Rate limits are per server process.

## 4. Publish when ready

This [production deployment](https://vercel.com/docs/cli/deploy) uploads your
current working tree without a Git push. Review the files before running it.

```powershell
npx vercel@latest --prod
```

Confirm the final domain matches `APP_URL`. If you change a variable, redeploy.
Keep migrations and seeding out of the build command.

## 5. Verify without making a booking or calling Gemini

Check that **Plan with AI** opens by default. Switch to **Search rooms** and
search for two guests on future dates. The following read-only API check
should also return four room types on a newly seeded database.

```powershell
$site = (Read-Host 'Paste the deployed HTTPS origin').TrimEnd('/')
$arrival = (Get-Date).AddDays(14).ToString('yyyy-MM-dd')
$departure = (Get-Date).AddDays(16).ToString('yyyy-MM-dd')
$result = Invoke-RestMethod "$site/api/rooms/search?checkIn=$arrival&checkOut=$departure&guests=2"
$result.rooms | Select-Object name, availableNow, nights, totalPriceCents
```

For a future webhook test, use the public endpoint
`https://your-project.vercel.app/api/stripe/webhook` in the same Stripe sandbox.
Select `checkout.session.completed`, `checkout.session.expired` and
`checkout.session.async_payment_succeeded`. Set the endpoint's signing secret
as `STRIPE_WEBHOOK_SECRET` and redeploy. This project only accepts test payments.
