import assert from "node:assert/strict";
import { config } from "dotenv";
import { policies } from "@/data/policies";
config({ path: ".env.local" });

async function test() {
  process.env.POLICY_VECTOR_SEARCH = "false";
  const { searchHotelPolicies } = await import("@/services/policy.service");
  for (const [query, category] of [
    ["Can I get a baby cot?", "family"],
    ["Is an airport shuttle available?", "transport"],
    ["Can I leave late?", "arrival"],
    ["How long is my hold?", "booking"],
  ]) {
    const result = await searchHotelPolicies(query);
    assert.equal(result.method, "keyword");
    assert.equal(result.policies[0].title, policies.find(p => p.category === category)?.title);
  }
  assert.equal((await searchHotelPolicies("pets")).method, "published");
  process.env.POLICY_VECTOR_SEARCH = "true";
  const match = await searchHotelPolicies("transportation", async () => [policies[3]]);
  assert.equal(match.method, "hybrid");
  assert.equal(match.policies[0].title, policies[3].title);
  const fallback = await searchHotelPolicies("crib", async () => { throw new Error("offline"); });
  assert.equal(fallback.method, "keyword");
  console.log("Policy tests passed: topics, unknowns, simulated vectors and offline fallback.");
}
test().catch(error => { console.error(error); process.exitCode = 1; });
