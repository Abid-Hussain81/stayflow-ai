import postgres from "postgres";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing.");
  if (process.argv.includes("--availability")) {
    const { closeDatabase, db } = await import("../src/db");
    try {
      const { roomTypes } = await import("../src/db/schema");
      const { checkAvailability } = await import("../src/services/room-tools");
      const { dateFromToday } = await import("../src/lib/dates");
      const inventory = await db.select().from(roomTypes).limit(4);
      if (!inventory.length) {
        console.error("Room catalog is empty. Check the project.");
        process.exitCode = 1;
        return;
      }
      const rooms = await checkAvailability({
        checkIn: dateFromToday(14), checkOut: dateFromToday(16), guests: 2, quietZone: false,
      });
      console.log("Room catalog and availability queries passed. Available room types:", rooms.length);
    } finally {
      await closeDatabase();
    }
    return;
  }
  const connection = postgres(connectionString, { max: 1, prepare: false, ssl: "require", connect_timeout: 10 });
  try {
    const rows = await connection`select current_database() as database, current_user as username`;
    console.log("Connected to database:", rows[0].database);
    console.log("Authenticated as:", rows[0].username);
    const [schema] = await connection`
      select to_regclass('public.bookings') is not null as bookings,
        exists(select 1 from information_schema.columns
          where table_schema='public' and table_name='bookings' and column_name='room_count') as quantity
    `;
    if (!schema.bookings) console.log("StayFlow bookings table missing. Confirm this is the intended project.");
    else if (!schema.quantity) console.log("Missing bookings.room_count. Run setup-supabase.ps1 -MigrateOnly.");
    else console.log("StayFlow bookings.room_count is present.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database connection error";
    if (/password authentication failed/i.test(message)) {
      console.error("Supabase rejected the database password. Check the project and enter its raw database password or reset it in Supabase.");
    } else {
      console.error("Database connection failed:", message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection string hidden]"));
    }
    process.exitCode = 1;
  } finally {
    await connection.end({ timeout: 2 });
  }
}

void main().catch(error => {
  const code = String(error?.cause?.code ?? error?.code ?? "");
  console.error("Room query failed.", /^[A-Z0-9_]{4,40}$/.test(code) ? code : "Check the database connection.");
  process.exitCode = 1;
});
