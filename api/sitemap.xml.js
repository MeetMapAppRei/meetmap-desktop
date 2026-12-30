import {
  CITY_PAGES,
  CORE_STATE_SLUGS,
  US_STATES,
  eventMatchesCity,
  eventMatchesState,
} from "./_geoDirectory.js";
import { fetchUpcomingEvents } from "./_events.js";
import { SITE_ORIGIN, eventPageUrl } from "./_eventSchema.js";
import { rejectMethod } from "./_seoHtml.js";

function xmlEscape(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildUrlEntry({ loc, changefreq, priority, lastmod }) {
  const bits = [
    `<loc>${xmlEscape(loc)}</loc>`,
    lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : "",
    changefreq ? `<changefreq>${xmlEscape(changefreq)}</changefreq>` : "",
    priority != null ? `<priority>${priority}</priority>` : "",
  ].filter(Boolean);
  return `  <url>\n    ${bits.join("\n    ")}\n  </url>`;
}

function createdDay(event) {
  return event?.created_at ? String(event.created_at).slice(0, 10) : "";
}

function latestDay(events, fallback) {
  return events.reduce((max, e) => (createdDay(e) > max ? createdDay(e) : max), "") || fallback;
}

export default async function handler(req, res) {
  if (rejectMethod(req, res)) return;

  let events;
  try {
    // Only upcoming events: each one drops out once its date has passed.
    events = await fetchUpcomingEvents();
  } catch (error) {
    console.error("[sitemap] event data unavailable:", error?.message || error);
    res.statusCode = 503;
    res.setHeader("Retry-After", "300");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("Sitemap temporarily unavailable");
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=3600, stale-while-revalidate=3600",
  );

  const now = new Date().toISOString().slice(0, 10);
  const urls = [
    buildUrlEntry({
      loc: `${SITE_ORIGIN}/`,
      changefreq: "daily",
      priority: "1.0",
      lastmod: now,
    }),
  ];
  if (events.length) {
    urls.push(
      buildUrlEntry({
        loc: `${SITE_ORIGIN}/find-car-meets-near-me/`,
        changefreq: "daily",
        priority: "0.95",
        lastmod: now,
      }),
    );
  }

  for (const state of US_STATES) {
    const matches = events.filter((e) => eventMatchesState(e, state));
    if (!matches.length) continue;
    urls.push(
      buildUrlEntry({
        loc: `${SITE_ORIGIN}/car-meets/${state.slug}/`,
        changefreq: "daily",
        priority: CORE_STATE_SLUGS.includes(state.slug) ? "0.95" : "0.85",
        lastmod: latestDay(matches, now),
      }),
    );
  }

  for (const cityMeta of CITY_PAGES) {
    const matches = events.filter((e) => eventMatchesCity(e, cityMeta));
    if (!matches.length) continue;
    urls.push(
      buildUrlEntry({
        loc: `${SITE_ORIGIN}/car-meets-in-${cityMeta.slug}/`,
        changefreq: "daily",
        priority: "0.8",
        lastmod: latestDay(matches, now),
      }),
    );
  }

  for (const event of events) {
    urls.push(
      buildUrlEntry({
        loc: eventPageUrl(event),
        changefreq: "weekly",
        priority: "0.6",
        lastmod: createdDay(event),
      }),
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
    "\n",
  )}\n</urlset>\n`;
  return res.end(req.method === "HEAD" ? undefined : xml);
}
