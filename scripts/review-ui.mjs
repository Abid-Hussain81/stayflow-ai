// After npm run build, install playwright-core under .next/cache/qa only.
// Run node --env-file=.env.local scripts/review-ui.mjs with Chrome and local seeded rooms.
import { chromium } from "../.next/cache/qa/node_modules/playwright-core/index.mjs";
import next from "next";
import http from "node:http";
import assert from "node:assert/strict";
assert.ok(
  ["localhost", "127.0.0.1"].includes(
    new URL(process.env.VERCEL_ENV === "preview" ? process.env.PREVIEW_DATABASE_URL : process.env.DATABASE_URL).hostname,
  ),
);
(async () => {
  const app = next({ dev: false, dir: process.cwd() });
  await app.prepare();
  const server = http.createServer(app.getRequestHandler());
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [390, 1440, 1024, 768]) {
      const p = await b.newPage({
        reducedMotion: "reduce",
        viewport: {
          width,
          height: { 1440: 900, 1024: 768, 768: 1024, 390: 844 }[width],
        },
      });
      p.setDefaultTimeout(55000);

      let writes = 0;
      await p.route("**/api/**", (r) => {
        if (r.request().method() === "GET") return r.continue();
        writes++;
        return r.abort();
      });
      const pageErrors = [];
      p.on("pageerror", (e) => pageErrors.push(e.message.slice(0, 120)));
      const noWidget = async () =>
        assert.equal(
          await p
            .locator(
              '.ask,.nav-help,.sheet.help,.chat,aside:not(.receipt),[aria-label="Ask Pinecrest"]',
            )
            .count(),
          0,
        );
      const shot = async (name) => {
        await noWidget();
        await p.evaluate(() => document.fonts.ready);
        await p.evaluate(async () => {
          await Promise.all(
            [...document.images].map((i) => {
              i.loading = "eager";
              return i.decode().catch(() => {});
            }),
          );
        });
        await p.waitForTimeout(220);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          width + name,
        );
        await p.screenshot({
          path: "review/v3/after/" + width + "-" + name + ".jpg",
          quality: 86,
          fullPage: ["ai", "refined", "expanded-ai"].includes(name),
        });
      };
      const now = new Date();
      const year =
        now.getUTCFullYear() +
        (now.getUTCMonth() !== 0 || now.getUTCDate() >= 8 ? 1 : 0);
      const path = `/rooms?checkIn=${year}-01-08&checkOut=${year}-01-10&guests=2&quietZone=true&maxPrice=250`;
      const filters = {
        checkIn: `${year}-01-08`,
        checkOut: `${year}-01-10`,
        guests: 2,
        quietZone: true,
        maxPrice: 250,
      };
      const rooms = (
        await (
          await p.request.get(
            origin + "/api" + path.replace("rooms?", "rooms/search?"),
          )
        ).json()
      ).rooms;
      assert.ok(rooms.length);
      const plan = {
        message: "These rooms match your stay, lowest total first.",
        context: filters,
        filters,
        results: rooms.map((room) => ({ room, differences: [] })),
        facts: [],
      };
      // Simulate model decisions only. Prices and availability come from the local API.
      const refinedFilters = { ...filters, maxPrice: 200 };
      const refinedRooms = (
        await (
          await p.request.get(
            origin +
              "/api" +
              path
                .replace("rooms?", "rooms/search?")
                .replace("maxPrice=250", "maxPrice=200"),
          )
        ).json()
      ).rooms;
      assert.ok(refinedRooms.length && refinedRooms.length < rooms.length);
      const comparisonText =
        "Compare $400/night options while keeping my $250 limit.";
      const comparisonUrl =
        origin +
        "/api" +
        path
          .replace("rooms?", "rooms/search?")
          .replace("maxPrice=250", "maxPrice=400");
      const previewRooms = (await (await p.request.get(comparisonUrl)).json())
        .rooms;
      const preview = {
        message:
          "Comparing up to $400/night. Your $250/night limit is unchanged.",
        context: filters,
        exploratory: true,
        facts: [],
        results: [],
        comparison: {
          filters: { ...filters, maxPrice: 400 },
          results: previewRooms.map((room) => ({ room, differences: [] })),
        },
      };
      const firm = { ...filters, guests: 3, exactOnly: true, separateBeds: true };
      const extraReplies = new Map([
        ["Invalid check-in", { message: "Please choose a valid date.", context: filters, rejected: true, results: [], facts: [] }],
        ["Separate beds only", { ...plan, context: firm, filters: firm, results: [], message: "Separate beds unverified." }],
        ["Suggest alternatives", { ...plan, results: [{ room: previewRooms.at(-1), differences: ["Above your nightly budget"] }] }],
      ]);
      const requests = [];
      await p.route("**/api/chat", (r) => {
        const body = r.request().postDataJSON();
        requests.push(body);
        const answer =
          body.text === comparisonText
            ? preview
            : body.text === "When can I check in?"
              ? {
                  message: "Here’s what Pinecrest confirms.",
                  context: {},
                  results: [],
                  facts: [
                    {
                      title: "Check-in and late checkout",
                      source: "/#hotel-policies",
                      content: "Check-in begins at 3:00 PM.",
                    },
                  ],
                }
              : body.text === "Under $1 per night"
                ? {
                    ...plan,
                    context: { ...filters, maxPrice: 1 },
                    filters: { ...filters, maxPrice: 1 },
                    results: [],
                    message: "No rooms are available for this stay.",
                  }
                : body.text === "Under $200 per night"
                  ? {
                      ...plan,
                      filters: refinedFilters,
                      context: refinedFilters,
                      results: refinedRooms.map((room) => ({
                        room,
                        differences: [],
                      })),
                    }
                  : body.text === "Another weekend"
                    ? {
                        message: "Which dates would you like?",
                        context: filters,
                        results: [],
                        facts: [],
                      }
                    : plan;
        return r.fulfill({
          headers: {
            "content-type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
          body: [
            { type: "start", messageId: String(Date.now()) },
            { type: "data-plan", data: extraReplies.get(body.text) ?? answer },
            { type: "finish" },
            "[DONE]",
          ]
            .map(
              (x) =>
                "data: " +
                (typeof x === "string" ? x : JSON.stringify(x)) +
                "\n\n",
            )
            .join(""),
        });
      });
      await p.goto(origin);
      await p.locator("#stay-prompt").waitFor();
      const aiTab = p.getByRole("tab", { name: "Plan with AI" });
      assert.equal(await aiTab.getAttribute("aria-selected"), "true");
      await shot("home");
      const suites = p.locator(".suite");
      assert.equal(await suites.count(), 4);
      for (const suite of await suites.all()) {
        await suite.scrollIntoViewIfNeeded();
        assert.ok(
          await suite.evaluate((card) => {
            const link = card.querySelector('a[href^="/rooms/"]');
            if (!link) return false;
            return [".photo", "h3", ".rate strong"].every((selector) => {
              const { x, y, width, height } = card
                .querySelector(selector)
                .getBoundingClientRect();
              return (
                document
                  .elementFromPoint(x + width / 2, y + height / 2)
                  ?.closest("a") === link
              );
            });
          }),
        );
      }
      await suites.first().click({ position: { x: 48, y: 48 } });
      await p.waitForURL(/rooms\/garden-courtyard-king/);
      await p.locator(".stay-quote").waitFor();
      assert.match(await p.locator(".stay-quote").innerText(), /370\.00/);
      assert.equal(await p.locator(".room-facts li").count(), 4);
      await shot("room-detail");
      assert.ok(await p.locator(".room-gallery img").evaluateAll(images =>
        images.length === 4 && images.every(i => i.complete && i.naturalWidth > 0)
      ));
      await p.screenshot({ path: "review/v3/after/" + width + "-room-full.jpg", fullPage: true, quality: 90 });
      await p.getByRole("button", { name: "Next photo" }).click();
      await p.getByText("2 / 3", { exact: false }).waitFor();
      await p.getByRole("button", { name: "Previous photo" }).click();
      const countButton = (name) => p.getByRole("button", { name, exact: true });
      const party = async (adults, children) => {
        assert.deepEqual(await p.locator(".party-row output").allTextContents(), [String(adults), String(children)]);
        const url = new URL(p.url()).searchParams;
        assert.equal(Number(url.get("guests")), adults + children);
        assert.equal(Number(url.get("children")), children);
      };
      assert.ok(await countButton("Decrease children").isDisabled());
      await countButton("Increase adults").click();
      await party(3, 0);
      await p.locator(".stay-quote").filter({ hasText: "740.00" }).waitFor();
      await countButton("Increase children").click();
      await party(3, 1);
      assert.ok(await countButton("Increase adults").isDisabled());
      assert.ok(await countButton("Increase children").isDisabled());
      await countButton("Decrease adults").click();
      await party(2, 1);
      await countButton("Decrease adults").click();
      await party(1, 1);
      assert.ok(await countButton("Decrease adults").isDisabled());
      assert.ok(await countButton("Increase children").isDisabled());
      await countButton("Increase adults").click();
      await party(2, 1);
      await p.getByText("Review this stay").click();
      await p.waitForURL(/roomId=/);
      const selected = new URL(p.url()).searchParams;
      assert.equal(selected.get("children"), "1");
      assert.equal(selected.get("guests"), "3");
      await p.locator(".listing").waitFor();
      assert.equal(await p.locator(".listing").count(), 1);
      assert.match(await p.locator(".listing").innerText(), /Garden Courtyard King/);
      await p.getByText("Review & confirm").click();
      await p.getByText("Confirm & continue to checkout").waitFor();
      assert.equal(new URL(p.url()).pathname, "/rooms");
      await p.keyboard.press("Escape");
      await p.goBack();
      await p.locator(".stay-quote").filter({hasText:"740.00"}).waitFor();
      await p.locator(".stay-panel .group").first().click();
      const availableDays = p.locator(".stay-picker[open] button.rdp-day_button:enabled:not([aria-disabled=true])");
      await availableDays.first().click();
      await availableDays.first().click();
      await p.getByRole("button", { name: "Apply dates" }).click();
      await p.locator(".stay-quote").filter({hasText:"370.00"}).waitFor();
      const overCapacity = new URL(p.url());
      overCapacity.searchParams.set("guests", "5");
      overCapacity.searchParams.set("children", "4");
      await p.goto(overCapacity.href);
      await p.locator(".party-warning").waitFor();
      await party(1, 4);
      assert.equal(await p.getByText("Review this stay").count(), 0);
      for (const n of [3, 2, 1]) {
        await countButton("Decrease children").click();
        await party(1, n);
      }
      await p.locator(".stay-quote").filter({hasText:"185.00"}).waitFor();
      await p.goto(origin);
      await suites.first().waitFor();
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({
        path: "review/v3/after/" + width + "-full.jpg",
        quality: 85,
        fullPage: true,
      });
      if (width === 390) {
        await p.getByRole("button", { name: "Open navigation" }).click();
        await noWidget();
        await p.keyboard.press("Escape");
      }
      await p.getByRole("tab", { name: "Search rooms" }).click();
      await p.locator(".finder .group").first().click();
      await shot("dates");
      if (width === 390) {
        const days = p.locator(
          ".stay-picker[open] button.rdp-day_button:enabled:not([aria-disabled=true])",
        );
        await days.first().click();
        await p
          .locator(
            ".stay-picker[open] button.rdp-day_button:enabled:not([aria-disabled=true])",
          )
          .first()
          .click();
        await p.getByRole("button", { name: "Apply dates" }).click();
        await p.locator(".finder .group").first().click();
      }
      assert.equal(
        await p.locator(".stay-picker[open] .rdp-month").count(),
        width >= 760 ? 2 : 1,
      );
      await p.keyboard.press("Escape");
      await p.locator(".finder select").selectOption("3");
      await aiTab.click();
      await p.getByRole("tab", { name: "Search rooms" }).click();
      assert.equal(await p.locator(".finder select").inputValue(), "3");
      await p.locator(".finder .bar .btn").click();
      await p.waitForURL(/guests=3/);
      await p.goBack();
      await p.getByRole("tab", { name: "Plan with AI" }).click();

      await shot("prompt");
      await p.getByRole("button", { name: "Start voice recording" }).waitFor();
      for (const [question, answer] of [
        ["When can I check in?", "3:00 PM"],
        ["Another weekend", "Which dates"],
      ]) {
        await p.fill("#stay-prompt", question);
        await p.press("#stay-prompt", "Enter");
        await p.locator(".home-answer").filter({ hasText: answer }).waitFor();
        await noWidget();
        assert.equal(await p.locator("dialog[open]").count(), 0);
        assert.equal(new URL(p.url()).pathname, "/");
      }
      const prompt =
        "Two adults, Jan 8–10 " + year + ", quiet room under $250/night";
      await p.fill("#stay-prompt", prompt);
      if (width === 1440) {
        await p.route(
          "**/api/chat",
          (r) => r.fulfill({ status: 503, json: {} }),
          { times: 1 },
        );
        await p.press("#stay-prompt", "Enter");
        await p.getByText("Retry").waitFor();
        assert.equal(await p.inputValue("#stay-prompt"), prompt);
        assert.equal(
          await p.locator(".finder article,.finder .transcript").count(),
          0,
        );
        await p.getByText("Retry").click();
      } else await p.press("#stay-prompt", "Enter");
      await p.waitForURL(/mode=ai/);
      await p.waitForSelector(".listing");
      await shot("ai");
      const top = (await p.locator(".listing").first().boundingBox()).y;
      console.log(width, "listing top", top);
      if (width === 1440) assert.ok(top <= 445);
      assert.equal(await p.locator(".listing").count(), rooms.length);
      const money = (c) =>
        new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
        }).format(c / 100);
      for (const room of rooms)
        assert.equal(
          await p
            .locator(".listing")
            .filter({ hasText: room.name })
            .locator(".rate strong")
            .innerText(),
          money(room.totalPriceCents),
        );
      assert.equal(
        await p.locator(".side,.sheet.refinement,.preview").count(),
        0,
      );
      assert.equal(await p.locator(".refinement").isVisible(), width > 768);
      assert.ok(
        await p
          .locator(".listing")
          .first()
          .evaluate(
            (el) => el.clientWidth >= el.closest("main").clientWidth - 5,
          ),
      );
      if (width <= 768) {
        await p.locator(".refine").click();
        await p.evaluate(() => window.scrollTo(0, 0));
        await shot("expanded-ai");
      }
      const send = p.getByRole("button", { name: "Send", exact: true });
      const box = await send.boundingBox();
      assert.ok(box && box.y + box.height <= p.viewportSize().height);
      const committed = p.url();
      const roomsLink = p.locator(".mast .links a").first();
      const href = await roomsLink.getAttribute("href");
      await p.fill(".composer input", "Invalid check-in");
      await send.click();
      await p.locator(".refine-answer").getByText("Please choose a valid date.").waitFor();
      assert.equal(await roomsLink.getAttribute("href"), href);
      assert.equal(p.url(), committed);
      assert.equal(await p.locator(".listing").count(), rooms.length);
      await p.fill(".composer input", comparisonText);
      await send.click();
      const previewList = p.getByRole("list", { name: "Temporary comparison" });
      await previewList.waitFor();
      assert.equal(requests.at(-1).lastQuestion, undefined);
      assert.equal(requests.at(-1).context.checkIn, filters.checkIn);
      assert.match(await p.locator(".refine-answer").innerText(), /2 adults.*400/);
      assert.match(await previewList.innerText(), /Penthouse.*390/);
      assert.equal(await previewList.locator("button, a").count(), 0);
      assert.equal(p.url(), committed);
      await p.fill(".composer input", "Show my current rooms");
      await send.click();
      await previewList.waitFor({ state: "detached" });
      await p.locator('.columns[aria-busy="false"]').waitFor();
      assert.equal(requests.at(-1).context.maxPrice, 250);
      assert.equal(requests.at(-1).lastQuestion, undefined);
      assert.equal(p.url(), committed);
      assert.equal(
        await p.locator(".listing").filter({ hasText: "Penthouse" }).count(),
        0,
      );
      assert.equal(await p.locator(".transcript .preview").count(), 0);
      await p.locator(".refine-history summary").click();
      assert.ok(
        (await p.locator(".transcript").innerText()).includes("3:00 PM"),
      );
      assert.equal(
        await p.locator(".transcript .preview,.transcript .listing").count(),
        0,
      );
      await p.locator(".refine-history summary").click();
      if (width === 1440) {
        await p.route(
          "**/api/chat",
          (r) => r.fulfill({ status: 503, json: {} }),
          { times: 1 },
        );
        await p.fill(".composer input", "Another weekend");
        await send.click();
        await p.locator(".refinement").getByText("Retry").click();
        await p.getByText("Which dates would you like?").first().waitFor();
        assert.equal(await p.locator(".listing").count(), rooms.length);
      }
      if (width === 1440) {
        await p.fill(".composer input", "Under $1 per night");
        await send.click();
        await p.waitForURL(/maxPrice=1&/);
        await p.locator(".empty").waitFor();
        assert.equal(await p.locator(".listing").count(), 0);
        await p.goBack();
        await p.waitForURL(/maxPrice=250/);
        await p.waitForSelector(".listing");
      }
      if (width === 1440 || width === 390) {
        await p.fill(".composer input", "Suggest alternatives");
        await send.click();
        await p.getByText("Alternatives only").waitFor();
        assert.equal(await p.locator(".listing, .results button").count(), 0);
        await p.fill(".composer input", "Separate beds only");
        await send.click();
        await p.waitForURL(/separateBeds=true/);
        await p.getByRole("heading", { name: "No confirmed matches" }).waitFor();
        assert.equal(await p.locator(".listing, .results button").count(), 0);
        await p.reload();
        await p.getByRole("heading", { name: "No confirmed matches" }).waitFor();
        assert.equal(await p.locator(".listing, .results button").count(), 0);
        await p.goBack();
        await p.waitForSelector(".listing");
        if (!(await send.isVisible())) await p.locator(".refine").click();
      }
      await p.fill(".composer input", "Under $200 per night");
      await send.click();
      await p.waitForURL(/maxPrice=200/);
      for (const [key, value] of Object.entries(filters))
        assert.equal(requests.at(-1).context[key], value);
      for (const [key, value] of Object.entries(refinedFilters))
        assert.equal(new URL(p.url()).searchParams.get(key), String(value));
      assert.equal(await p.locator(".listing").count(), refinedRooms.length);
      await p.evaluate(() => window.scrollTo(0, 0));
      assert.equal(refinedRooms.length, 1);
      assert.equal(refinedRooms[0].totalPriceCents, 37000);
      await shot("refined");
      await p.goBack();
      await p.waitForURL(/maxPrice=250/);
      await p.waitForFunction(
        (n) => document.querySelectorAll(".listing").length === n,
        rooms.length,
      );
      if (width <= 768 && !(await send.isVisible()))
        await p.locator(".refine").click();
      await p.getByRole("button", { name: "Cheapest room" }).click();
      await p.waitForFunction(
        () =>
          document.querySelectorAll(".listing").length === 1 &&
          !document.querySelector(".side,.sheet.refinement"),
      );
      assert.equal(
        await p.locator(".listing .rate strong").innerText(),
        money(Math.min(...rooms.map((r) => r.totalPriceCents))),
      );
      await p.waitForURL(/lowest=1/);
      if (width === 390) {
        await p.reload();
        await p.waitForSelector(".listing");
        assert.equal(await p.locator(".listing").count(), 1);
      }
      await p.getByText("Return to classic search").click();
      await p.waitForURL((url) => !url.searchParams.has("mode"));
      await p.waitForFunction(
        (n) => document.querySelectorAll(".listing").length === n,
        rooms.length,
      );
      await p.reload();
      await p.waitForSelector(".listing");
      await shot("classic");
      const card = p.locator(".listing").first();
      const price = await card.locator(".rate strong").innerText();
      await card.getByText("Room details").click();
      await shot("details");
      await p.keyboard.press("Escape");
      await p.waitForFunction(
        () => document.activeElement.textContent === "Room details",
      );
      await card.locator(".btn").click();
      await p.waitForSelector(".receipt");
      await shot("checkout");
      assert.equal(await p.locator(".receipt strong").innerText(), price);
      await p.locator(".guest-form .btn").click();
      assert.ok((await p.locator(".guest-form input:invalid").count()) > 0);
      if (width <= 768) {
        assert.equal(await p.locator(".receipt dl").isVisible(), false);
        await p.getByText("Show dates, guests & rates").click();
        await shot("expanded");
        assert.ok(await p.locator(".receipt dl").isVisible());
      }
      if (width === 390) {
        const checkout = new URL(p.url());
        checkout.searchParams.set("quotedTotal", "1");
        await p.goto(checkout.href);
        await p.getByText("Accept updated price").waitFor();
        assert.ok(await p.locator(".guest-form .btn").isDisabled());
        await p.route("**/api/rooms/search**", (r) =>
          r.fulfill({ json: { rooms: [] } }),
        );
        await p.reload();
        await p.getByText(/This room is no longer available/).waitFor();
        await p.unroute("**/api/rooms/search**");
        await p.goto(origin + path);
        await p.waitForSelector(".listing");
        await p.getByText("Edit search").click();
        await p.locator(".editor select").selectOption("5");
        await p.locator(".editor input[type=checkbox]").uncheck();
        await p.locator(".editor").getByText(/Up to/).click();
        await shot("edit");
        await p.getByText("Update search").click();
        await p.waitForURL(/guests=5/);
        await p
          .getByText(/2 × Artisan/)
          .first()
          .waitFor();
        await shot("group");
        await p.goBack();
        await p.waitForURL(/guests=2/);
        await p.waitForSelector(".listing");
        assert.ok(p.url().includes("quietZone=true"));
        await p.goto(origin + path.replace("-01-10", "-01-07"));
        await p.locator("main").getByRole("alert").waitFor();
        await p.route("**/api/rooms/search**", async (r) => {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          await r.fulfill({ json: { rooms: [] } });
        });
        await p.goto(origin + path);
        await p.waitForSelector(".loading");
        await shot("loading");
        await p.getByText(/No rooms available/).waitFor();
        await shot("empty");
        await p.route("**/api/rooms/search**", (r) => r.abort());
        await p.reload();
        await p.getByText("Retry").waitFor();
        await shot("error");
      }
      assert.equal(writes, 0);
      assert.deepEqual(pageErrors, []);
      console.log(width, "OK");
      await p.close();
    }
  } finally {
    await b.close();
    server.close();
    await app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.stack);
    process.exit(1);
  });
