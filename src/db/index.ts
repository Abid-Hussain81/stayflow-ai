import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const hostname = new URL(connectionString).hostname;
const isSupabase = hostname.includes("supabase");

const client = postgres(connectionString, {
  max: process.env.NODE_ENV === "production" ? 1 : 10,
  prepare: false,
  ssl: isSupabase ? "require" : false,
});

export const db = drizzle(client, { schema });

export async function closeDatabase() {
  await client.end({ timeout: 5 });
}
