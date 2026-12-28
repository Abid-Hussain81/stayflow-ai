import { config } from "dotenv";
config({ path: ".env.local" });

async function seed() {
  const { closeDatabase } = await import("@/db");
  try {
    const { indexPolicies } = await import("@/services/policy.service");
    await indexPolicies();
    console.log("Indexed published hotel policies.");
  } finally {
    await closeDatabase();
  }
}

seed().catch(error => {
  console.error("Unable to seed policies.", error instanceof Error ? error.message : "");
  process.exitCode = 1;
});
