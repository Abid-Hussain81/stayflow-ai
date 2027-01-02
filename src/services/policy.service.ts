import { embed, embedMany, gateway } from "ai";
import { cosineDistance, inArray, sql } from "drizzle-orm";
import { policies } from "@/data/policies";
import { getDatabase } from "@/db";
import { hotelPolicies } from "@/db/schema";

const model = "openai/text-embedding-3-small";
const dimensions = 768;
const source = "/#hotel-policies";

function facts(rows: typeof policies) {
  return rows.map(({ title, content }) => ({ title, content }));
}

function keywordMatches(query: string) {
  const words = new Set(query.toLowerCase().match(/[a-z0-9]+/g));
  return policies.map(policy => ({
    policy,
    score: policy.keywords.filter(word => words.has(word)).length,
  })).filter(row => row.score > 0).sort((a, b) => b.score - a.score).map(row => row.policy);
}

export async function indexPolicies() {
  const [schema] = await getDatabase().execute(sql`select to_regclass('hotel_policies') as policies, to_regtype('vector') as vector`);
  if (!schema?.policies || !schema.vector) throw new Error("Enable pgvector and apply the hotel_policies schema first.");
  const { embeddings } = await embedMany({
    model: gateway.embeddingModel(model), dimensions,
    values: policies.map(p => p.title + ": " + p.content),
  });
  await getDatabase().transaction(async tx => {
    for (const [index, { title, category, content }] of policies.entries()) {
      const embedding = embeddings[index];
      if (embedding?.length !== dimensions) throw new Error("Unexpected embedding dimension");
      await tx.insert(hotelPolicies).values({ title, category, content, embedding })
        .onConflictDoUpdate({ target: hotelPolicies.title, set: { content, category, embedding } });
    }
  });
}

async function semanticMatches(query: string) {
  const { embedding } = await embed({
    model: gateway.embeddingModel(model), dimensions, value: query,
    maxRetries: 0, abortSignal: AbortSignal.timeout(3500),
  });
  const distance = cosineDistance(hotelPolicies.embedding, embedding);
  const rows = await getDatabase().select({ title: hotelPolicies.title, content: hotelPolicies.content, distance })
    .from(hotelPolicies).where(inArray(hotelPolicies.title, policies.map(p => p.title)))
    .orderBy(distance).limit(2);
  // Exclude old policy versions until their embeddings have been refreshed.
  return rows.flatMap(row => policies.filter(p => row.distance != null && Number(row.distance) < 0.72 &&
    p.title === row.title && p.content === row.content));
}

export async function searchHotelPolicies(query: string, lookup = semanticMatches) {
  const matches = keywordMatches(query);
  if (process.env.POLICY_VECTOR_SEARCH === "true") {
    try {
      const semantic = await lookup(query);
      if (semantic.length) {
        return { source, method: "hybrid", policies: facts([...new Set([...matches, ...semantic])]) };
      }
    } catch {
      console.warn("Policy vector search unavailable. Using published policies.");
    }
  }
  // Four short policies fit in context even when no topic keyword matches.
  return { source, method: matches.length ? "keyword" : "published", policies: facts(matches.length ? matches : policies) };
}
