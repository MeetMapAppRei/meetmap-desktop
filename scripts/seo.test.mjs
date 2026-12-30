import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import middleware from "../middleware.js";
import carMeets from "../api/car-meets.js";
import eventPage, { setAppShell } from "../api/event-page.js";
import sitemap from "../api/sitemap.xml.js";
import { setEventSource } from "../api/_events.js";
import { buildEventJsonLd, isSoldOut, offerPrice, postalAddress } from "../api/_eventSchema.js";
import { addDaysKey, todayKeyPacific } from "../src/lib/eventPromotion.mjs";

const today = todayKeyPacific();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const make = (n, extra = {}) => ({
  id: id(n),
  title: "Saturday Meet",
  type: "meet",
  date: addDaysKey(today, 5),
  time: "09:00",
  location: "Town Lot",
  address: "100 Main St, Edison, NJ 08817, USA",
  city: "Edison, NJ",
  lat: 40.5,
  lng: -74.4,
  created_at: "2026-12-01T10:00:00+00:00",
  moderation_status: "active",
  status: "active",
  ...extra,
});

const upcoming = make(1);
const past = make(2, { title: "Old Meet", date: addDaysKey(today, -10) });
const pastCancelled = make(3, { date: addDaysKey(today, -3), status: "canceled" });
const hidden = make(4, { moderation_status: "hidden" });
const rows = [upcoming, past, pastCancelled, hidden];

const NOINDEX = '<meta name="robots" content="noindex, follow"';
const fail = async () => {
  throw new Error("db down");
};

beforeEach(() => {
  setAppShell(readFileSync(new URL("../index.html", import.meta.url), "utf8"));
  // listUpcoming returns everything so the shared date cutoff is exercised.
  setEventSource({
    listUpcoming: async () => rows,
    getById: async (key) => rows.find((r) => r.id === key) || null,
  });
});
after(() => setEventSource());

async function call(handler, url, method = "GET") {
  const res = {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(body) {
      this.body = body || "";
    },
  };
  const query = Object.fromEntries(new URL(url, "http://x").searchParams);
  await handler({ method, url, query, headers: {} }, res);
  return res;
}
const jsonLd = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test("middleware routes only event and filter query strings", () => {
  const target = (p) => middleware(new Request(`https://www.findcarmeets.com${p}`)).headers.get("x-middleware-rewrite");
  assert.equal(target("/"), null);
  assert.equal(target("/?utm_source=x"), null);
  assert.equal(target("/?event=abc&promoted=success"), "https://www.findcarmeets.com/api/event-page?event=abc&promoted=success");
  assert.ok(target("/?q=edison"));
});

test("missing, hidden, and malformed events return 404", async () => {
  for (const key of [id(99), hidden.id, "nope", ""]) {
    const res = await call(eventPage, `/api/event-page?event=${key}`);
    assert.equal(res.statusCode, 404);
    assert.ok(res.body.includes(NOINDEX));
    assert.ok(!res.body.includes('rel="canonical"'));
  }
});

test("upcoming event gets its own canonical, content, and schema", async () => {
  const res = await call(eventPage, `/api/event-page?event=${upcoming.id}`);
  assert.equal(res.statusCode, 200);
  const url = `https://www.findcarmeets.com/?event=${upcoming.id}`;
  assert.ok(res.body.includes(`<link rel="canonical" href="${url}"`));
  assert.ok(res.body.includes("Saturday Meet</h1>"));
  const event = jsonLd(res.body).find((d) => d["@type"] === "Event");
  assert.deepEqual(event.offers, {
    "@type": "Offer",
    price: 0,
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    url,
    validFrom: "2026-12-01T10:00:00.000Z",
  });
});

test("past events render a noindex summary with nearby meets", async () => {
  const res = await call(eventPage, `/api/event-page?event=${past.id}`);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.includes(NOINDEX));
  assert.ok(res.body.includes("This event has ended."));
  assert.ok(res.body.includes("/car-meets/new-jersey/"));
  assert.ok(res.body.includes(upcoming.id));
  assert.equal(jsonLd(res.body).length, 0);
  const cancelled = await call(eventPage, `/api/event-page?event=${pastCancelled.id}`);
  assert.ok(cancelled.body.includes("This event was cancelled."));
});

test("filter views are noindex without a canonical", async () => {
  const res = await call(eventPage, "/api/event-page?q=zzzz");
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.includes(NOINDEX));
  assert.ok(!res.body.includes('rel="canonical"'));
});

test("listings: filled indexable, empty noindex, unknown 404", async () => {
  const filled = await call(carMeets, "/api/car-meets?slug=new-jersey");
  assert.equal(filled.statusCode, 200);
  assert.ok(filled.body.includes('content="index,follow'));
  assert.equal(jsonLd(filled.body)[0].mainEntity.itemListElement.length, 1);
  const empty = await call(carMeets, "/api/car-meets?slug=texas");
  assert.equal(empty.statusCode, 200);
  assert.ok(empty.body.includes(NOINDEX));
  assert.equal(jsonLd(empty.body).length, 0);
  const unknown = await call(carMeets, "/api/car-meets?city=nowhere");
  assert.equal(unknown.statusCode, 404);
  assert.ok(!unknown.body.includes('rel="canonical"'));
  const head = await call(carMeets, "/api/car-meets?slug=texas", "HEAD");
  assert.equal(head.statusCode, 200);
  assert.equal(head.body, "");
});

test("city with only statewide fallback events is noindex", async () => {
  setEventSource({ listUpcoming: async () => [make(5, { city: "Albany, NY", address: "1 State St" })] });
  const res = await call(carMeets, "/api/car-meets?city=new-york");
  assert.ok(res.body.includes(NOINDEX));
  assert.ok(res.body.includes("Saturday Meet"));
});

test("sitemap lists upcoming events only", async () => {
  const res = await call(sitemap, "/api/sitemap.xml");
  assert.ok(res.body.includes(`?event=${upcoming.id}`));
  for (const e of [past, pastCancelled, hidden]) assert.ok(!res.body.includes(e.id));
  assert.ok(res.body.includes("/car-meets/new-jersey/"));
  assert.ok(!res.body.includes("/car-meets/texas/"));
});

test("database failures return 503", async (t) => {
  t.mock.method(console, "error", () => {});
  setEventSource({ listUpcoming: fail, getById: fail });
  for (const [handler, url] of [
    [eventPage, `/api/event-page?event=${upcoming.id}`],
    [carMeets, "/api/car-meets?slug=texas"],
    [carMeets, "/api/car-meets?near=1"],
    [sitemap, "/api/sitemap.xml"],
  ]) {
    const res = await call(handler, url);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers["cache-control"], "no-store");
  }
});

test("offers pricing, availability, and validFrom fallback", () => {
  const show = (description) => offerPrice(make(1, { type: "car show", title: "Spring Car Show", description }));
  assert.equal(show("All makes welcome."), null);
  assert.equal(offerPrice(make(1, { type: "track day", title: "Open Lapping" })), null);
  assert.equal(offerPrice(make(1, { type: "cruise", title: "Sunday Drive" })), 0);
  assert.equal(show("Registration $20. Spectators free."), 0);
  assert.equal(show("Registration is $25 per car."), 25);
  assert.equal(show("$500 Best of Show prize. Food and music."), null);
  assert.equal(show("Cash prizes: $1000 Best of Show, $250 Best Stance."), null);
  assert.equal(show("Vendor spaces available: 20x20 asphalt $100, 20x20 grass $70."), null);
  assert.equal(show("Raffle prizes valued at $380 total."), null);
  assert.equal(show("$15 entry fee and $300 in cash prizes."), 15);

  assert.ok(isSoldOut(make(1, { description: "This event is sold out." })));
  assert.ok(isSoldOut(make(1, { status_note: "We are at capacity" })));
  assert.ok(!isSoldOut(make(1, { description: "Registration open until sold out." })));
  assert.ok(!isSoldOut(make(1, { description: "Limited capacity, first come first served." })));
  assert.equal(buildEventJsonLd(make(1, { title: "Meet [SOLD OUT]" })).offers.availability, "https://schema.org/SoldOut");

  assert.equal(buildEventJsonLd(make(1, { created_at: null, time: "" })).offers.validFrom, `${upcoming.date}T00:00:00`);
});

test("eventStatus and location", () => {
  const status = (s) => buildEventJsonLd(make(1, { status: s })).eventStatus;
  assert.equal(status("active"), "https://schema.org/EventScheduled");
  assert.equal(status("canceled"), "https://schema.org/EventCancelled");
  assert.equal(status("delayed"), "https://schema.org/EventPostponed");

  assert.deepEqual(postalAddress(upcoming), {
    "@type": "PostalAddress",
    streetAddress: "100 Main St",
    addressLocality: "Edison",
    addressRegion: "NJ",
    postalCode: "08817",
    addressCountry: "US",
  });
  const al = postalAddress({ city: "Birmingham, Alabama", address: "7201 Aaron Aronov Drive, Fairfield, Alabama, 35064, United States" });
  assert.equal(al.addressLocality, "Birmingham");
  assert.equal(al.addressRegion, "AL");
  assert.equal(al.postalCode, "35064");
  assert.equal(buildEventJsonLd(make(1, { location: "  ", address: "" })).location.name, "Edison, NJ");
});
