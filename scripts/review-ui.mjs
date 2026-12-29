// After npm run build, install playwright-core under .next/cache/qa only.
// Run node --env-file=.env.local scripts/review-ui.mjs with Chrome and local seeded rooms.
import { chromium } from "../.next/cache/qa/node_modules/playwright-core/index.mjs";
import next from "next";
import http from "node:http";
import assert from "node:assert/strict";
assert.ok(
  ["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL).hostname,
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
    for (const width of [1440, 390, 360, 768, 1024]) {
      const p = await b.newPage({ viewport: { width, height: 920 } });
      p.setDefaultTimeout(15000);

      let writes = 0;
      await p.route("**/api/**", (r) => {
        if (r.request().method() === "GET") return r.continue();
        writes++;
        return r.abort();
      });
      p.on("pageerror", (e) =>
        console.error("Page error", e.message.slice(0, 120)),
      );
      const shot = async (name) => {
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
          path: "review/after/" + width + "-" + name + ".jpg",
          quality: 86,
          fullPage: !["details", "sheet", "dates"].includes(name),
        });
      };
      const year = new Date().getFullYear() + 1;
      const path = `/rooms?checkIn=${year}-08-12&checkOut=${year}-08-16&guests=2`;
      const filters = {
        checkIn: `${year}-08-12`,
        checkOut: `${year}-08-16`,
        guests: 2,
        quietZone: false,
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
        message: "Here are the rooms available for your stay.",
        context: filters,
        filters,
        results: rooms.map((room) => ({ room, differences: [] })),
        facts: [],
      };
      await p.route("**/api/chat", (r) =>
        r.fulfill({
          headers: {
            "content-type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
          body: [
            { type: "start", messageId: String(Date.now()) },
            { type: "data-plan", data: plan },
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
        }),
      );
      await p.goto(origin);
      await p.locator("#stay-prompt").waitFor();
      await shot("home");
      await p.getByRole("tab", { name: "Search rooms" }).click();
      await p.locator(".finder .group").first().click();
      await shot("dates");
      await p.keyboard.press("Escape");
      await p.getByRole("tab", { name: "Plan with AI" }).click();
      if (width === 1440) {
        const clarify = {
          message: "Could you confirm your check-in, check-out?",
          context: { guests: 2 },
          results: [],
          facts: [],
        };
        await p.route(
          "**/api/chat",
          (r) =>
            r.fulfill({
              headers: {
                "content-type": "text/event-stream",
                "x-vercel-ai-ui-message-stream": "v1",
              },
              body: [
                { type: "start", messageId: "clarify" },
                { type: "data-plan", data: clarify },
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
            }),
          { times: 1 },
        );
        await p.locator("#stay-prompt").fill("Two friends looking for a room");
        await p.locator("#stay-prompt").press("Enter");
        await p.getByText(clarify.message).waitFor();
        assert.equal(
          await p.locator(".finder .transcript, .finder article").count(),
          0,
        );
      }
      await p
        .locator("#stay-prompt")
        .fill(`Two guests, August 12 to 16, ${year}`);
      await p.locator("#stay-prompt").press("Enter");
      await p.waitForURL(/mode=ai/);
      await p.locator(".listing").first().waitFor();
      await shot("ai");
      assert.equal(await p.locator(".transcript article.listing").count(), 0);
      if (width <= 1080) {
        await p.locator(".refine").click();
        await shot("sheet");
        await p.keyboard.press("Escape");
      }
      const price = await p.locator(".rate strong").first().innerText();
      await p.getByText("Return to classic search").click();
      await p.locator(".compact").waitFor();
      await p.locator(".listing").first().waitFor();
      await shot("rooms");
      assert.equal(await p.locator(".rate strong").first().innerText(), price);
      const card = p.locator(".listing").first();
      await card.getByText("Room details").click();
      await p.locator(".sheet").waitFor();
      await shot("details");
      await p.keyboard.press("Escape");
      await p.waitForFunction(
        () => document.activeElement.textContent === "Room details",
      );
      await card.locator(".btn").click();
      await p.locator(".receipt").waitFor();
      await shot("checkout");
      if (width < 768) {
        await p.getByText("Show dates, guests & rates").click();
        await shot("expanded");
      }
      assert.equal(await p.locator(".receipt strong").innerText(), price);
      assert.equal(await p.locator(".ask").count(), 0);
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
        await p.locator("select").first().selectOption("5");
        await p.waitForURL(/guests=5/);
        await p
          .getByText(/2 × Artisan/)
          .first()
          .waitFor();
        await shot("group");
        await p.route("**/api/rooms/search**", (r) =>
          r.fulfill({ json: { rooms: [] } }),
        );
        await p.reload();
        await p.getByText(/No rooms available/).waitFor();
        await p.route("**/api/rooms/search**", (r) =>
          r.fulfill({ status: 503, json: {} }),
        );
        await p.reload();
        await p.getByText("Retry").waitFor();
      }
      assert.equal(writes, 0);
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
    console.error(e.message);
    process.exit(1);
  });
