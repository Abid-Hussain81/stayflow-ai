import postgres from "postgres";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing.");
  const connection = postgres(connectionString, { max: 1, prepare: false, ssl: "require", connect_timeout: 10 });
  try {
    const rows = await connection`select current_database() as database, current_user as username`;
    console.log("Connected to database:", rows[0].database);
    console.log("Authenticated as:", rows[0].username);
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

void main();
