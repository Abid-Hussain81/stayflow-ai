import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { verifyRooms } from "./verify-rooms";

const file = ".env.supabase.local";
class SetupError extends Error {}
let step = "configuration";


function pooler(template: string, password: string, port: number) {
  const match = /^postgres(?:ql)?:\/\/(postgres\.[a-z0-9]+)(?::[^@]*)?@([a-z0-9-]+\.pooler\.supabase\.com):(\d+)\/postgres(?:\?.*)?$/.exec(template.trim());
  if (!match || Number(match[3]) !== port) {
    throw new SetupError("Use the original Supabase pooler URI for port " + port + " in " + file);
  }
  return {
    user: match[1],
    url: "postgresql://" + match[1] + ":" + encodeURIComponent(password) +
      "@" + match[2] + ":" + port + "/postgres?sslmode=require",
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !["--check-only", "--copy-vercel"].includes(arg))) {
    throw new SetupError("Supported options are --check-only and --copy-vercel.");
  }
  const settings = existsSync(file) ? parse(readFileSync(file)) : {};
  const { SUPABASE_DB_PASSWORD: password, SUPABASE_SESSION_URI: sessionUri,
    SUPABASE_TRANSACTION_URI: transactionUri } = settings;
  if (!password || !sessionUri || !transactionUri || password === "[YOUR-PASSWORD]") {
    throw new SetupError("Fill SUPABASE_DB_PASSWORD, SUPABASE_SESSION_URI and SUPABASE_TRANSACTION_URI in " + file);
  }
  const session = pooler(sessionUri, password, 5432);
  const transaction = pooler(transactionUri, password, 6543);
  if (session.user !== transaction.user) throw new SetupError("The two poolers belong to different projects.");

  const options = { max: 1, prepare: false, ssl: "require", connect_timeout: 12 } as const;
  step = "transaction pooler (6543)";
  const runtime = postgres(transaction.url, options);
  try {
    await runtime.unsafe("select 1");
  } finally {
    await runtime.end({ timeout: 2 });
  }
  step = "session pooler (5432)";
  const client = postgres(session.url, options);
  try {
    const [result] = await client.unsafe(
      "select to_regclass('public.bookings') is not null and to_regclass('public.room_types') is not null and to_regclass('drizzle.__drizzle_migrations') is not null as ready",
    );
    if (!result.ready) throw new SetupError("Expected an existing Drizzle-managed StayFlow database. Check the project.");
    console.log("Both poolers connected. StayFlow tables found.");
    if (!args.includes("--check-only")) {
      step = "Drizzle migrations";
      await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
      console.log("Pending migrations applied. Demo seeding skipped.");
    }
  } finally {
    await client.end({ timeout: 2 });
  }

  step = "room search on port 6543";
  process.env.DATABASE_URL = transaction.url;
  await verifyRooms();
  if (args.includes("--copy-vercel")) {
    step = "Windows clipboard";
    const copy = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "Set-Clipboard -Value $env:DATABASE_URL -ErrorAction Stop"], { stdio: "ignore", windowsHide: true });
    if (copy.status !== 0) throw new SetupError("Could not copy the URL to the Windows clipboard.");
    console.log("Paste the copied DATABASE_URL into Vercel Production, then clear the clipboard.");
  }
  console.log("StayFlow database checks passed.");
}

void main().catch(error => {
  const code = String(error?.cause?.code ?? error?.code ?? "");
  console.error("Failed at " + step + ".", error instanceof SetupError ? error.message :
    /^[A-Z0-9_]{4,40}$/.test(code) ? code : "Check the database configuration and migration state.");
  process.exitCode = 1;
});
