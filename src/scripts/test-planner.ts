// Offline fixtures. Never sends a request to a provider or writes inventory.
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { addDays, dateFromToday } from "@/lib/dates";
import type { Intent } from "@/types/planner";
import { intentSchema, plannerRequest } from "@/types/planner";
import { searchQuery, readSearch } from "@/lib/search";

process.env.DATABASE_URL = "postgres://localhost:1/unused";
process.env.POLICY_VECTOR_SEARCH = "false";
delete process.env.AI_GATEWAY_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.VERCEL_OIDC_TOKEN;
delete process.env.VERCEL;

async function main() {
  const { planStay, services, extract, redact } = await import("@/services/planner.service");
  const { searchRooms, priceRecheck } = await import("@/services/room-tools");
  const { POST } = await import("@/app/api/chat/route");
  const today = dateFromToday(0);
  const signal = AbortSignal.timeout(10000);
  const intent: Intent = {
    action: "search_rooms", dates: "tomorrow", checkIn: null, checkOut: null, nights: 2, guests: 2,
    budget: 200, currency: "USD", quietZone: true, amenities: null, roomName: null,
    knowledgeQuery: null, clearBudget: false,
  };
  const room = {
    id: "823cfa2e-d1e7-49cd-a541-e330b8d5dfad", slug: "fixture", name: "Test suite",
    roomCount: 1, totalUnits: 1, availableNow: 1, nights: 2, maxGuests: 2, nightlyRateCents: 18500,
    totalPriceCents: 37000, amenities: ["Forest Balcony"], isQuietZone: true,
    imageUrl: "/file.svg", description: "Test only",
  };
  const rooms = [room, { ...room, name: "Other room", nightlyRateCents: 24000, totalPriceCents: 48000 }];
  const input = { text: "Two nights tomorrow, two guests, quiet, up to $200/night" };
  const mock = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(intent) }],
      finishReason: { unified: "stop", raw: undefined }, warnings: [],
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
    }),
  });
  const deps = {
    ...services,
    extract: async () => extract(input, today, signal, mock),
    choose: async () => ({ sources: [0], unknown: false }),
    details: async () => [],
    search: (filters: Parameters<typeof searchRooms>[0]) => searchRooms(filters, async () => rooms),
    available: async () => rooms,
    recheck: async () => null,
  };
  const plan = await planStay(input, signal, deps);
  const year = Number(today.slice(0, 4)) + 1;
  const trip = "we are two friend plaining to trip. is there any room available? during 12 aug to 16 aug " + year + "?";
  const local = { ...deps, extract: async () => { throw new Error("requires model"); } };
  const january = await planStay({ text: "we are two friend making trip plain during 12 jan o 20 jan" }, signal, local);
  const januaryYear = Number(today.slice(0, 4)) + Number(today.slice(5) > "01-12");
  assert.equal(january.filters?.checkIn, januaryYear + "-01-12");
  assert.equal(january.filters?.checkOut, januaryYear + "-01-20");
  assert.equal(january.filters?.guests, 2);
  const reply = await planStay({ text: "12 to 14 jan", context: { guests: 2, quietZone: true } }, signal, local);
  assert.equal(reply.filters?.checkIn, januaryYear + "-01-12");
  assert.equal(reply.filters?.checkOut, januaryYear + "-01-14");
  assert.equal(reply.filters?.guests, 2);
  assert.equal(reply.filters?.quietZone, true);
  assert.match((await planStay({ text: "12 to 14 jan" }, signal, local)).message, /guests/);
  let attempts = 0;
  const recovered = await planStay(input, signal, { ...deps, extract: async () => {
    if (++attempts === 1) throw Object.assign(new Error("unavailable"), { statusCode: 503 });
    return intent;
  } });
  assert.equal(attempts, 2);
  assert.equal(recovered.results.length, 1);
  const group = await planStay({ text: "we are 5 friends traveling to kalam for 5 days any room?" }, signal, local);
  assert.equal(group.context.guests, 5);
  assert.match(group.message, /two rooms.*check-in/);
  assert.equal(group.results.length, 0);
  const groupStay = await planStay({ text: trip.replace("two friend", "5 friends") }, signal, {
    ...local, search: async filters => {
      assert.equal(filters.guests, 5);
      return [];
    },
  });
  assert.equal(readSearch(searchQuery(groupStay.filters!)).guests, 5);
  const august = await planStay({ text: trip }, signal, local);
  assert.equal(august.filters?.guests, 2);
  assert.equal(august.filters?.checkIn, year + "-08-12");
  assert.equal(august.filters?.checkOut, year + "-08-16");
  assert.equal(august.results.length, 2);
  assert.match((await planStay({ text: trip.replace("16 aug", "32 aug") }, signal, local)).message, /valid calendar/);
  await assert.rejects(planStay({ text: trip + " under $200" }, signal, local), /requires model/);
  assert.equal(plan.filters?.checkIn, addDays(today, 1));
  assert.equal(plan.filters?.checkOut, addDays(today, 3));
  assert.equal(plan.results.length, 1);
  assert.equal(plan.results[0].room.totalPriceCents, 37000);
  assert.equal(readSearch(searchQuery(plan.filters!)).maxPrice, 200);
  const run = (patch: Partial<Intent>, text = input.text) => planStay({ text }, signal, {
    ...deps, extract: async () => ({ ...intent, ...patch }),
  });
  assert.match((await run({ dates: "ambiguous" }, "A quiet weekend for two")).message, /check-in/);
  assert.match((await run({ guests: null })).message, /guests/);
  assert.match((await run({ dates: "explicit", checkIn: "2027-02-30" })).message, /valid calendar/);
  assert.match((await run({ dates: "explicit", checkIn: addDays(today, -1) })).message, /today onward/);
  assert.match((await run({ budget: -1 })).message, /whole-dollar/);
  assert.match((await run({ currency: "EUR" })).message, /USD/);
  const ambiguous = await run({ dates: "ambiguous", nights: null }, "A quiet weekend for two");
  const followup = await planStay({ text: "This weekend", context: ambiguous.context }, signal, {
    ...deps, extract: async () => ({ ...intent, dates: "this_weekend", guests: null, nights: null }),
  });
  assert.equal(followup.filters?.guests, 2);
  assert.equal(new Date(followup.filters!.checkIn).getUTCDay(), 5);
  assert.equal(new Date(followup.filters!.checkOut).getUTCDay(), 0);
  assert.equal(redact("2027-06-04 - 2027-06-06"), "2027-06-04 - 2027-06-06");
  const family = await run({ action: "knowledge", knowledgeQuery: "crib" });
  assert.match(family.facts[0].content, /crib/);
  assert.equal(family.facts[0].source, "/#hotel-policies");
  assert.equal(family.results.length, 0);
  const mixed = await planStay({ text: "breakfast under $200" }, signal, {
    ...deps, extract: async () => ({ ...intent, amenities: ["breakfast"], knowledgeQuery: "breakfast" }),
    choose: async () => ({ sources: [999], unknown: true }),
  });
  assert.match(mixed.message, /couldn’t verify/);
  assert.equal(mixed.facts.length, 0);
  assert.match(mixed.results[0].differences[0], /breakfast availability unknown/);
  assert.match(mixed.results[1].differences[0], /budget/);
  assert.match((await planStay(input, signal, { ...deps, search: async () => [] })).message, /No rooms/);
  assert.match((await run({ action: "price_recheck", roomName: "Test suite" })).message, /sold out/);
  assert.equal(intentSchema.safeParse({ ...intent, price: 1 }).success, false);
  assert.equal(plannerRequest.safeParse({ ...input, messages: [] }).success, false);
  await assert.rejects(priceRecheck({ stay: plan.filters!, roomId: "invalid" }));
  await assert.rejects(planStay(input, signal, { ...deps, extract: async () => { throw new Error("offline"); } }), /offline/);
  assert.ok(!redact("test@example.com 4242 4242 4242 4242").includes("4242"));
  const request = (body: unknown) => POST(new Request("http://localhost/api/chat", {
    method: "POST", body: JSON.stringify(body),
  }));
  assert.equal((await request({ text: "x".repeat(9000) })).status, 413);
  assert.equal((await request({ text: "" })).status, 400);
  assert.equal((await request(input)).status, 503);
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "offline-google";
  globalThis.fetch = async (url, init) => {
    assert.equal(new URL(String(url)).hostname, "generativelanguage.googleapis.com");
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "offline-google");
    return Response.json({ candidates: [{ content: { role: "model", parts: [
      { text: JSON.stringify({ ...intent, dates: "ambiguous" }) },
    ] }, finishReason: "STOP" }] });
  };
  try {
    assert.equal((await request(input)).status, 200);
    process.env.AI_GATEWAY_API_KEY = "offline-gateway";
    assert.equal((await extract(input, today, signal)).dates, "ambiguous");
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AI_GATEWAY_API_KEY;
  }
  const originalExtract = services.extract;
  services.extract = async () => {
    throw Object.assign(new Error("private provider message", {
      cause: new Error('{"error":{"type":"customer_verification_required"}}'),
    }), { statusCode: 403 });
  };
  process.env.AI_GATEWAY_API_KEY = "offline-fixture";
  try {
    const blocked = await request(input);
    assert.equal(blocked.status, 503);
    assert.equal(blocked.headers.get("X-Planner-Error"),
      process.env.NODE_ENV === "development" ? "gateway-verification" : null);
    assert.equal(await blocked.text(), "Planning unavailable");
  } finally {
    services.extract = originalExtract;
    delete process.env.AI_GATEWAY_API_KEY;
  }
  let last = 0;
  for (let i = 0; i < 22; i++) last = (await request(input)).status;
  assert.equal(last, 429);
  console.log("Planner passed: structured extraction, date validation, budgets, search handoff, grounding, alternatives, sellout, validation, offline errors and rate limits.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
