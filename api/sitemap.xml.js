import { createClient } from "@supabase/supabase-js";
import {
  CITY_PAGES,
  CORE_STATE_SLUGS,
  STATE_BY_ABBR,
  eventMatchesCity,
  extractStateAbbrFromCity,
} from "./_geoDirectory.js";

const SITE_ORIGIN = "https://www.findcarmeets.com";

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

async function fetchUpcomingMeta() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key)
    return { stateLastmods: new Map(), cityLastmods: new Map() };

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const { data, error } = await supabase
    .from("events")
    .select("city, address, location, created_at, date, moderation_status")
    .gte("date", today)
    .order("date", { ascending: true })
    .limit(5000);

  if (error) {
    console.error("[sitemap] supabase error:", error);
    return { stateLastmods: new Map(), cityLastmods: new Map() };
  }

  const stateLastmods = new Map();
  const cityLastmods = new Map();

  for (const row of data || []) {
    if (row.moderation_status && row.moderation_status !== "active") continue;
    const day = row?.created_at ? String(row.created_at).slice(0, 10) : "";

    const abbr = extractStateAbbrFromCity(row?.city || row?.address || "");
    const st = abbr ? STATE_BY_ABBR.get(abbr) : null;
    if (st) {
      const prev = stateLastmods.get(st.slug);
      if (!prev || (day && day > prev)) stateLastmods.set(st.slug, day);
    }

    for (const cityMeta of CITY_PAGES) {
      if (!eventMatchesCity(row, cityMeta)) continue;
      const prev = cityLastmods.get(cityMeta.slug);
      if (!prev || (day && day > prev)) cityLastmods.set(cityMeta.slug, day);
    }
  }

  return { stateLastmods, cityLastmods };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("Method not allowed");
  }

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=3600, stale-while-revalidate=86400",
  );

  const now = new Date().toISOString().slice(0, 10);
  const { stateLastmods, cityLastmods } = await fetchUpcomingMeta();

  const urls = [
    buildUrlEntry({
      loc: `${SITE_ORIGIN}/`,
      changefreq: "daily",
      priority: "1.0",
      lastmod: now,
    }),
    buildUrlEntry({
      loc: `${SITE_ORIGIN}/find-car-meets-near-me/`,
      changefreq: "daily",
      priority: "0.95",
      lastmod: now,
    }),
  ];

  const stateSlugs = new Set([...CORE_STATE_SLUGS, ...stateLastmods.keys()]);
  for (const slug of [...stateSlugs].sort()) {
    urls.push(
      buildUrlEntry({
        loc: `${SITE_ORIGIN}/car-meets/${slug}/`,
        changefreq: "daily",
        priority: CORE_STATE_SLUGS.includes(slug) ? "0.95" : "0.85",
        lastmod: stateLastmods.get(slug) || now,
      }),
    );
  }

  for (const cityMeta of CITY_PAGES) {
    urls.push(
      buildUrlEntry({
        loc: `${SITE_ORIGIN}/car-meets-in-${cityMeta.slug}/`,
        changefreq: "daily",
        priority: "0.8",
        lastmod: cityLastmods.get(cityMeta.slug) || now,
      }),
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
    "\n",
  )}\n</urlset>\n`;
  return res.status(200).end(xml);
}
