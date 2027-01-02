import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { databaseUrl } from "../lib/database-config";
import * as schema from "./schema";

function openDatabase() {
  const url = databaseUrl();
  const client = postgres(url.href, {
    max: process.env.NODE_ENV === "production" ? 1 : 10,
    prepare: false,
    ssl: url.hostname.includes("supabase") ? "require" : false,
  });
  return { client, db: drizzle(client, { schema }) };
}

let connection: ReturnType<typeof openDatabase> | undefined;

export function getDatabase() {
  connection ??= openDatabase();
  return connection.db;
}

export async function closeDatabase() {
  const current = connection;
  connection = undefined;
  await current?.client.end({ timeout: 5 });
}
