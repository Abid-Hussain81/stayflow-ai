import assert from "node:assert/strict";

async function main() {
  delete process.env.DATABASE_URL;
  delete process.env.PREVIEW_DATABASE_URL;
  process.env.VERCEL_ENV = "preview";
  const { getDatabase, closeDatabase } = await import("@/db");
  await import("@/app/api/bookings/holds/route");
  await import("@/app/api/demo/reset/route");
  await closeDatabase();
  assert.throws(getDatabase, /PREVIEW_DATABASE_URL is required/);
  process.env.DATABASE_URL = "postgresql://postgres@db.example.supabase.co/postgres";
  assert.throws(getDatabase, /PREVIEW_DATABASE_URL is required/);
  process.env.PREVIEW_DATABASE_URL = "https://invalid.test";
  assert.throws(getDatabase, /PostgreSQL URL/);
  process.env.PREVIEW_DATABASE_URL = "postgresql://postgres.example@region.pooler.supabase.com:6543/postgres";
  assert.throws(getDatabase, /separate database/);
  process.env.PREVIEW_DATABASE_URL = "postgresql://localhost:1/disposable";
  const db = getDatabase();
  assert.equal(getDatabase(), db);
  await closeDatabase();
  process.env.VERCEL_ENV = "production";
  delete process.env.DATABASE_URL;
  assert.throws(getDatabase, /DATABASE_URL is required/);
  console.log("Lazy imports, strict runtime validation, preview separation and reuse passed.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
