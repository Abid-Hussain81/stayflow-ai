// Read-only integration against a freshly seeded, isolated PostgreSQL demo.
// No API credentials, remote DB, provider calls or reservation writes.
import { databaseUrl } from "@/lib/database-config";
import assert from "node:assert/strict";
import { dateFromToday } from "@/lib/dates";
import { searchQuery, readSearch } from "@/lib/search";
import { validatePartyAllocation } from "@/lib/occupancy";
import type { Intent, Plan } from "@/types/planner";

async function main() {
  const target = databaseUrl();
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
  process.env.POLICY_VECTOR_SEARCH = "false";
  const { planStay, services } = await import("@/services/planner.service");
  const { closeDatabase } = await import("@/db");
  const { priceRecheck } = await import("@/services/room-tools");
  const dates = { checkIn: dateFromToday(60), checkOut: dateFromToday(62) };
  const intent: Intent = {
    action: "search_rooms",
    dates: "unchanged",
    checkIn: null,
    checkOut: null,
    nights: null,
    guests: null,
    budget: null,
    currency: null,
    quietZone: null,
    amenities: null,
    roomName: null,
    knowledgeQuery: null,
    clearBudget: false,
  };
  const turn = (
    text: string,
    context: Plan["context"],
    patch: Partial<Intent>,
  ) =>
    planStay({ text, context }, AbortSignal.timeout(5000), {
      ...services,
      extract: async () => ({ ...intent, ...patch }),
      choose: async () => ({ sources: [0], unknown: false }),
    });
  const penthouse = (r: Plan["results"][number]) =>
    r.room.slug === "conservatory-penthouse" && !r.differences.length;
  try {
    for (const question of [
      "Compare $400/night options while keeping the $250 limit.",
      "What else is available for $400? Keep $250.",
    ]) {
      const start = await turn(
        "Two guests, quiet room under $250",
        {},
        {
          ...dates,
          dates: "explicit",
          guests: 2,
          budget: 250,
          quietZone: true,
        },
      );
      assert.equal(start.results.length, 2);
      const url = searchQuery(start.filters!).toString();
      const preview = await turn(question, start.context, {
        budget: 400,
        scope: "commit",
      });
      assert.equal(preview.exploratory, true);
      assert.deepEqual(preview.context, start.context);
      assert.equal(preview.filters, undefined);
      assert.equal(preview.results.length, 0);
      assert.equal(preview.comparison?.filters.maxPrice, 400);
      assert.equal(
        preview.comparison?.results.find(penthouse)?.room.nightlyRateCents,
        39000,
      );
      const again = await turn("Show my current rooms", preview.context, {
        budget: 400,
      });
      assert.equal(searchQuery(again.filters!).toString(), url);
      assert.equal(again.results.some(penthouse), false);
      const changed = await turn("Change my budget to $400", again.context, {
        budget: 400,
      });
      assert.equal(changed.filters?.maxPrice, 400);
      assert.ok(changed.results.some(penthouse));
      const group = await turn("Actually three adults", changed.context, {
        guests: 3,
        adults: 3,
        children: 0,
      });
      assert.equal(group.filters?.guests, 3);
      assert.equal(group.filters?.maxPrice, 400);
      const cleared = await turn("Forget the budget", group.context, {
        clearBudget: true,
      });
      assert.equal(cleared.filters?.maxPrice, undefined);
      assert.equal(cleared.filters?.guests, 3);
    }
    const saved = { ...dates, guests: 2, maxPrice: 250, quietZone: true };
    const reversed = await turn("Change check-in only", saved, {
      dates: "explicit", checkIn: dateFromToday(64), guests: 4,
    });
    const party = { ...saved, guests: 3, children: 1 };
    const strict = await turn(
      "Do not suggest alternatives. $250 per night is an absolute total limit, quiet is mandatory, and we need one room only.",
      party, { action: "unsupported" },
    );
    assert.deepEqual(
      [reversed.context.checkIn, strict.filters?.singleRoom, strict.results.length],
      [saved.checkIn, true, 0],
    );
    assert.deepEqual(reversed.context, saved);
    assert.equal(strict.filters?.exactOnly, true);
    assert.deepEqual(readSearch(searchQuery(strict.filters!)), { ...strict.filters, amenities: [] });
    for (const patch of [
      { checkIn: dateFromToday(-1) }, { checkOut: dates.checkIn },
      { checkOut: dateFromToday(59) }, { checkOut: dateFromToday(426) },
      { checkIn: dateFromToday(66), checkOut: dates.checkOut },
      { dates: "ambiguous" as const },
    ]) {
      const rejected = await turn("Edit the dates", saved, { dates: "explicit", ...patch });
      assert.deepEqual(rejected.context, saved);
      assert.equal(rejected.filters, undefined);
    }
    const original = await turn("Show the cheapest room for our original stay.", reversed.context,
      { scope: "compare", checkIn: dateFromToday(64) });
    assert.deepEqual(original.filters, saved);
    assert.equal(original.results[0].room.slug, "garden-courtyard-king");
    const firm = await turn("Only show options with three separate adult beds, no sharing.",
      { ...saved, guests: 3 }, { amenities: ["three beds"] });
    assert.equal(firm.filters?.separateBeds, true);
    assert.equal(firm.results.length, 0);
    assert.match(firm.message, /separate beds/i);
    const protectedBeds = await turn("Do not remove the separate beds requirement", firm.context, {
      separateBeds: false, quietZone: false, exactOnly: false,
    });
    assert.equal(protectedBeds.filters?.separateBeds, true);
    assert.equal(protectedBeds.filters?.quietZone, true);
    assert.equal(protectedBeds.results.length, 0);
    const relax = await turn("Sharing is fine, remove the separate beds requirement",
      firm.context, {});
    assert.ok(relax.filters);
    assert.equal(relax.filters.separateBeds, undefined);
    const total = await turn("Two adults, maximum $300 for both nights combined.", {},
      { action: "unsupported", guests: 2, ...dates, dates: "explicit", budget: 300 });
    assert.match(total.message, /total.*nightly/i);
    assert.equal(total.context.maxPrice, undefined);
    assert.equal(total.context.guests, 2);
    assert.equal(total.filters, undefined);
    const fullStay = await turn("My budget is $300 total for the entire two-night stay, not $300 per night.", saved,
      { budget: 300, action: "unsupported" });
    assert.deepEqual(fullStay.context, saved);
    assert.match(fullStay.message, /total.*nightly/i);
    assert.equal(fullStay.filters, undefined);
    const followup = await turn("Use $150 per night", total.context, { budget: 150 });
    assert.equal(followup.filters?.maxPrice, 150);
    assert.ok(!followup.results.some(r => !r.differences.length));
    const explored = await turn("Just exploring: what would be available for 3 adults on different dates?", saved, {
      dates: "explicit", guests: 3, adults: 3, children: 0,
      checkIn: dateFromToday(64), checkOut: dateFromToday(66),
    });
    assert.equal(explored.comparison?.filters.checkIn, dateFromToday(64));
    assert.equal(explored.comparison?.filters.guests, 3);
    assert.deepEqual(explored.context, saved);
    const originalAgain = await turn("Show me my original options again, keeping the same dates, guests and budget.", saved, { scope: "compare" });
    assert.equal(originalAgain.exploratory, undefined);
    assert.deepEqual(originalAgain.filters, saved);
    const high = await turn("Compare $1,000/night, keep my budget", saved, {});
    assert.equal(high.comparison?.filters.maxPrice, 1000);
    assert.deepEqual(high.context, saved);
    const resize = await turn("Keep my budget and change to three adults", saved, {
      guests: 3, adults: 3, children: 0, budget: 400, clearBudget: true,
    });
    assert.equal(resize.filters?.guests, 3);
    assert.equal(resize.filters?.maxPrice, 250);
    const hypothetical = await turn("What if we bring three adults? Keep my budget", saved, {
      guests: 3, adults: 3, children: 0,
    });
    assert.equal(hypothetical.comparison?.filters.guests, 3);
    assert.deepEqual(hypothetical.context, saved);
    const adult = await turn(
      "Can three adults stay in the Canopy Suite?",
      {},
      {
        ...dates,
        dates: "explicit",
        adults: 3,
        guests: 3,
        roomName: "Canopy Suite",
        action: "check_availability",
      },
    );
    assert.equal(adult.filters?.maxPrice, undefined);
    assert.match(adult.message, /daybed/i);
    assert.ok(
      adult.results.every((r) => r.room.slug !== "pinecrest-canopy-suite"),
    );
    assert.ok(
      adult.results.some(
        (r) => r.room.slug === "artisan-loft-studio" && r.room.roomCount === 1,
      ),
    );
    const pair = adult.results.find(
      (r) => r.room.slug === "garden-courtyard-king",
    )!.room;
    assert.equal(pair.roomCount, 2);
    assert.equal(pair.totalPriceCents, 74000);
    const canopy = (
      await services.available({ ...adult.filters!, guests: 2 })
    ).find((r) => r.slug === "pinecrest-canopy-suite")!;
    assert.equal(
      await priceRecheck({ stay: adult.filters!, roomId: canopy.id }),
      null,
    );
    const family = await turn(
      "Two adults and a toddler",
      {},
      { ...dates, dates: "explicit", adults: 2, children: 1, guests: 3 },
    );
    assert.equal(readSearch(searchQuery(family.filters!)).children, 1);
    assert.ok(
      family.results.length &&
        !family.results.some((r) => r.room.id === canopy.id),
    );
    assert.match(family.message, /unconfirmed/i);
    assert.equal(
      validatePartyAllocation({ slug: "unknown", maxGuests: 8 }, 2),
      null,
    );
    assert.equal(validatePartyAllocation(canopy, 3, 2), null);
    const repeat = await turn("Only quiet rooms please", family.context, {
      guests: 3, quietZone: true,
    });
    assert.equal(repeat.filters?.children, 1);
    const oneAdult = await turn("One adult and four children", saved, {
      guests: 5, adults: 1, children: 4,
    });
    assert.equal(oneAdult.results.length, 0);
    const inconsistent = await turn("Three guests", saved, {
      guests: 3, adults: 3, children: 1,
    });
    assert.equal(inconsistent.filters, undefined);
    assert.deepEqual(inconsistent.context, saved);
    const policy = await turn("Can I get a crib?", family.context, {
      action: "knowledge",
      knowledgeQuery: "crib",
    });
    const readOnly = await turn("Can I get a crib? Do not change my search.", family.context, {
      action: "knowledge", scope: "compare", knowledgeQuery: "crib",
    });
    assert.doesNotMatch(readOnly.message, /compar/i);
    assert.deepEqual(readOnly.context, family.context);
    assert.match(policy.facts[0].content, /crib/i);
    assert.deepEqual(policy.context, family.context);
    console.log(
      "QA-01 to QA-05 and P0 passed: two independent comparisons, positive/negative penthouse controls, committed changes, adults, toddler, unknown inventory, recheck, alternatives and policy.",
    );
  } finally {
    await closeDatabase();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
