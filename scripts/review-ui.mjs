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
          path: "review/v3/after/" + width + "-" + name + ".jpg",
          quality: 86,
          fullPage: false,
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
      await p.locator(".finder select").waitFor();
      await shot("home");
      await p.screenshot({
        path: "review/v3/after/" + width + "-full.jpg",
        quality: 85,
        fullPage: true,
      });
      if (width === 390)
        await p.getByRole("button", { name: "Open navigation" }).click();
      if (width === 1440 || width === 390) {
        await p
          .getByRole("button", { name: "Ask Pinecrest", exact: true })
          .click();
        await p
          .getByRole("button", { name: "Start voice recording" })
          .waitFor();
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
        await p.getByText("Apply dates").click();
        await p.locator(".finder .group").first().click();
      }
      assert.equal(
        await p.locator(".stay-picker[open] .rdp-month").count(),
        width >= 760 ? 2 : 1,
      );
      await p.keyboard.press("Escape");
      await p.locator(".finder select").selectOption("3");
      await p.locator(".finder .bar .btn").click();
      await p.waitForURL(/guests=3/);
      await p.goBack();
      await p.getByRole("tab", { name: "Plan with AI" }).click();

      await shot("prompt");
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
      if (width === 1440) assert.ok(top <= 270);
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
      if (width <= 768) {
        await p.locator(".refine").click();
        await shot("sheet");
      }
      const send = p.getByRole("button", { name: "Send", exact: true });
      const box = await send.boundingBox();
      assert.ok(box && box.y + box.height <= p.viewportSize().height);
      assert.equal(await p.locator(".transcript .preview").count(), 0);
      await p.fill(".composer input", "Show me a cheaper room");
      await send.click();
      await p.waitForFunction(
        () =>
          document.querySelectorAll(".listing").length === 1 &&
          !document.querySelector(".refinement"),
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
        await p.getByRole("alert").waitFor();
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
    console.error(e.message);
    process.exit(1);
  });
