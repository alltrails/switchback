// Tests for Switchback web Explore filters, including dog-friendly filter.
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const DIST_DIR = path.join(__dirname, "..", "dist");
const DATA_FILE = path.join(__dirname, "..", "..", "data", "bundle", "trails.json");

// ---------------------------------------------------------------------------
// 1. Data and filter logic unit tests
// ---------------------------------------------------------------------------

describe("Dog friendly filter logic", () => {
  const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  const trails = data.trails;

  function filterTrails(trails, { query = "", diffs = new Set(), region = "", dogFriendly = false } = {}) {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return trails.filter((t) => {
      if (diffs.size && !diffs.has(t.difficulty)) return false;
      if (region && t.region !== region) return false;
      if (dogFriendly && !t.tags.includes("dog-friendly")) return false;
      const hay = `${t.name} ${t.region} ${t.tags.join(" ")}`.toLowerCase();
      return q.every((w) => hay.includes(w));
    });
  }

  it("has exactly 60 trails in the dataset", () => {
    assert.strictEqual(trails.length, 60);
  });

  it("contains exactly 8 dog friendly trails", () => {
    const dogTrails = trails.filter((t) => t.tags.includes("dog-friendly"));
    assert.strictEqual(dogTrails.length, 8);
  });

  it("returns all 60 trails when dogFriendly is false", () => {
    const res = filterTrails(trails, { dogFriendly: false });
    assert.strictEqual(res.length, 60);
  });

  it("filters down to 8 trails when dogFriendly is true", () => {
    const res = filterTrails(trails, { dogFriendly: true });
    assert.strictEqual(res.length, 8);
    for (const t of res) {
      assert.ok(t.tags.includes("dog-friendly"), `Trail ${t.name} must have dog-friendly tag`);
    }
  });

  it("filters dog friendly trails by difficulty", () => {
    const easy = filterTrails(trails, { dogFriendly: true, diffs: new Set(["easy"]) });
    const moderate = filterTrails(trails, { dogFriendly: true, diffs: new Set(["moderate"]) });
    const hard = filterTrails(trails, { dogFriendly: true, diffs: new Set(["hard"]) });

    assert.strictEqual(easy.length, 4);
    assert.strictEqual(moderate.length, 4);
    assert.strictEqual(hard.length, 0);

    for (const t of easy) assert.strictEqual(t.difficulty, "easy");
    for (const t of moderate) assert.strictEqual(t.difficulty, "moderate");
  });

  it("filters dog friendly trails by region", () => {
    const lakeDistrict = filterTrails(trails, { dogFriendly: true, region: "Lake District, England" });
    const bayArea = filterTrails(trails, { dogFriendly: true, region: "Marin and the Bay Area, California" });

    assert.strictEqual(lakeDistrict.length, 8);
    assert.strictEqual(bayArea.length, 0);
  });

  it("combines dog friendly filter with text search", () => {
    const res = filterTrails(trails, { dogFriendly: true, query: "peace how" });
    assert.strictEqual(res.length, 1);
    assert.ok(res[0].name.includes("Peace How"));
  });
});

// ---------------------------------------------------------------------------
// 2. End-to-end browser tests
// ---------------------------------------------------------------------------

let puppeteer;
try {
  puppeteer = require("puppeteer");
} catch {
  puppeteer = require("/opt/hive-daemon/browser-runtime/node_modules/puppeteer");
}

const CHROME_PATHS = [
  "/opt/hive-daemon/browser-runtime/cache/chrome/linux-148.0.7778.97/chrome-linux64/chrome",
  "/root/.cache/puppeteer/chrome/linux-148.0.7778.97/chrome-linux64/chrome",
];

const chromePath = CHROME_PATHS.find((p) => fs.existsSync(p));

describe("Web Explore UI integration", () => {
  let server;
  let baseUrl;
  let browser;
  let page;

  before(async () => {
    // Start static file server over web/dist
    server = http.createServer((req, res) => {
      let filePath = path.join(DIST_DIR, req.url.split("?")[0]);
      if (filePath.endsWith("/")) filePath = path.join(filePath, "index.html");

      const ext = path.extname(filePath);
      const mimeTypes = {
        ".html": "text/html",
        ".js": "application/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".ttf": "font/ttf",
      };

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(err.code === "ENOENT" ? 404 : 500);
          res.end("Not found");
          return;
        }
        res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
        res.end(content);
      });
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}/`;

    browser = await puppeteer.launch({
      executablePath: chromePath,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    page = await browser.newPage();
    await page.setViewport({ width: 450, height: 1000 });
    await page.goto(baseUrl, { waitUntil: "networkidle0" });
  });

  after(async () => {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it("renders the 'Dog friendly' filter chip", async () => {
    const dogChip = await page.$("#dog");
    assert.ok(dogChip, "Dog friendly chip button should exist");

    const text = await page.$eval("#dog", (el) => el.textContent.trim());
    assert.strictEqual(text, "Dog friendly");

    const pressed = await page.$eval("#dog", (el) => el.getAttribute("aria-pressed"));
    assert.strictEqual(pressed, "false");
  });

  it("starts in browsing mode with multiple shelves", async () => {
    const headings = await page.$$eval("h2", (els) => els.map((e) => e.textContent.trim()));
    assert.ok(headings.includes("Short & sweet"));
    assert.ok(headings.includes("Big climbs"));
    assert.ok(headings.includes("Loops"));
    assert.ok(headings.includes("Every trail"));
  });

  it("filters to 8 dog friendly trails when chip is clicked", async () => {
    await page.click("#dog");

    const pressed = await page.$eval("#dog", (el) => el.getAttribute("aria-pressed"));
    assert.strictEqual(pressed, "true");

    const heading = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(heading, "8 trails");

    const cardCount = await page.$$eval(".card", (els) => els.length);
    assert.strictEqual(cardCount, 8);

    const regions = await page.$$eval(".card .where", (els) => els.map((e) => e.textContent.trim()));
    for (const r of regions) {
      assert.strictEqual(r, "Lake District, England");
    }
  });

  it("combines dog friendly filter with difficulty chip", async () => {
    await page.click('[data-diff="easy"]');

    const heading = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(heading, "4 trails");

    const badges = await page.$$eval(".card .badge", (els) => els.map((e) => e.textContent.trim()));
    assert.strictEqual(badges.length, 4);
    for (const b of badges) {
      assert.strictEqual(b, "Easy");
    }

    // Unselect easy
    await page.click('[data-diff="easy"]');
    const headingAfterReset = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(headingAfterReset, "8 trails");
  });

  it("combines dog friendly filter with search query", async () => {
    await page.type("#q", "Mickleden");

    const heading = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(heading, "1 trail");

    const title = await page.$eval(".card h3", (el) => el.textContent.trim());
    assert.ok(title.includes("Mickleden Valley Trail"));

    // Clear search query
    await page.evaluate(() => {
      const q = document.getElementById("q");
      q.value = "";
      q.dispatchEvent(new Event("input"));
    });

    const headingAfterClear = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(headingAfterClear, "8 trails");
  });

  it("shows empty state when no trails match", async () => {
    await page.click('[data-diff="hard"]');

    const emptyText = await page.$eval(".empty", (el) => el.textContent.trim());
    assert.strictEqual(emptyText, "No trails match. Try fewer filters.");

    // Unselect hard
    await page.click('[data-diff="hard"]');
  });

  it("toggles off dog friendly filter and restores browsing shelves", async () => {
    await page.click("#dog");

    const pressed = await page.$eval("#dog", (el) => el.getAttribute("aria-pressed"));
    assert.strictEqual(pressed, "false");

    const headings = await page.$$eval("h2", (els) => els.map((e) => e.textContent.trim()));
    assert.ok(headings.includes("Short & sweet"));
    assert.ok(headings.includes("Every trail"));
  });

  it("works in dark mode", async () => {
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await page.click("#dog");

    const pressed = await page.$eval("#dog", (el) => el.getAttribute("aria-pressed"));
    assert.strictEqual(pressed, "true");

    const heading = await page.$eval("h2", (el) => el.textContent.trim());
    assert.strictEqual(heading, "8 trails");

    // Clean up
    await page.click("#dog");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  });
});
