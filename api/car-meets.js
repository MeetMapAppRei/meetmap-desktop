import { createClient } from "@supabase/supabase-js";
import { displayTags, eventTypeLabel } from "../src/lib/eventDisplay.mjs";
import {
  isEventPromoted,
  todayKeyPacific,
} from "../src/lib/eventPromotion.mjs";
import {
  CITY_BY_SLUG,
  CITY_PAGES,
  CORE_STATE_SLUGS,
  STATE_BY_ABBR,
  STATE_BY_SLUG,
  eventMatchesCity,
  eventMatchesState,
  extractStateAbbrFromCity,
  placeLandingPath,
} from "./_geoDirectory.js";

const SITE_ORIGIN = "https://www.findcarmeets.com";
const APP_STORE_URL =
  "https://apps.apple.com/us/app/meet-map-car-meets/id6775626296";
const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.meetmap.app";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime12(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/[a-z]/i.test(s) && /am|pm/i.test(s))
    return s.toUpperCase().replace(/\s+/g, " ");
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return s;
  const h = Number(m[1]);
  if (!Number.isFinite(h)) return s;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${m[2]} ${period}`;
}

function formatDateLine(dateIso, timeRaw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || "")))
    return formatTime12(timeRaw);
  const dt = new Date(`${dateIso}T12:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return String(dateIso);
  const day = `${WEEKDAYS[dt.getUTCDay()]}, ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
  const t = formatTime12(timeRaw);
  return t ? `${day} · ${t}` : day;
}

function pacificToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function fetchUpcomingEvents() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return [];

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  // Pacific calendar date keeps west-coast events through their local day, then drops yesterday.
  const floorDate = pacificToday();

  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, type, date, time, location, city, address, host, description, tags, photo_url, featured, featured_from, featured_until, moderation_status, lat, lng",
    )
    .gte("date", floorDate)
    .order("date", { ascending: true })
    .order("id", { ascending: true })
    .limit(2000);

  if (error) {
    console.error("[car-meets] supabase error:", error);
    return [];
  }

  const today = todayKeyPacific();
  return (data || [])
    .filter(
      (row) => !row.moderation_status || row.moderation_status === "active",
    )
    .sort(
      (a, b) =>
        Number(isEventPromoted(b, today)) - Number(isEventPromoted(a, today)),
    );
}

function renderEventCard(event) {
  const label = eventTypeLabel(event);
  const when = formatDateLine(event.date, event.time);
  const venue = [event.location, event.address, event.city]
    .filter(Boolean)
    .join(" · ");
  const tags = displayTags(event.tags, 4);
  const href = `${SITE_ORIGIN}/?event=${encodeURIComponent(event.id)}`;
  const lat = Number(event.lat);
  const lng = Number(event.lng);
  const geo =
    Number.isFinite(lat) && Number.isFinite(lng)
      ? ` data-lat="${lat}" data-lng="${lng}"`
      : "";

  return `
    <article class="card"${geo}>
      <div class="card-top">
        <span class="pill">${esc(label)}</span>
        ${isEventPromoted(event, todayKeyPacific()) ? '<span class="pill pill-promo">Promoted</span>' : ""}
        <time datetime="${esc(event.date || "")}">${esc(when)}</time>
      </div>
      <h3><a href="${href}">${esc(event.title || "Car Meet")}</a></h3>
      ${venue ? `<p class="venue">${esc(venue)}</p>` : ""}
      ${event.host ? `<p class="host">Hosted by ${esc(event.host)}</p>` : ""}
      <div class="card-bottom">
        <div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
        <a class="cta-link" href="${href}">Map &amp; Directions →</a>
      </div>
    </article>`;
}

function eventPageUrl(event) {
  return `${SITE_ORIGIN}/?event=${encodeURIComponent(event.id)}`;
}

function parseClock(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const ampm = s.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap]m)\b/i);
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] || "00";
    const period = ampm[3].toLowerCase();
    if (!Number.isFinite(hour) || hour < 1 || hour > 12) return "";
    if (period === "pm" && hour < 12) hour += 12;
    if (period === "am" && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "";
  const hour = Number(match[1]);
  if (!Number.isFinite(hour) || hour > 23) return "";
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

function schemaDateTime(dateIso, timeRaw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || ""))) return undefined;
  const clock = parseClock(timeRaw);
  return clock ? `${dateIso}T${clock}:00` : dateIso;
}

function eventDescription(event) {
  const stored = String(event.description || "")
    .replace(/\s+/g, " ")
    .trim();
  if (stored) return stored.slice(0, 5000);
  const label = eventTypeLabel(event).toLowerCase();
  const host = String(event.host || "").trim();
  const place = [event.location, event.city].filter(Boolean).join(", ");
  return [
    `${event.title || "Car meet"} is an upcoming ${label}`,
    host ? `hosted by ${host}` : "",
    place ? `in ${place}` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .concat(".");
}

function postalAddress(event) {
  const street = String(event.address || "").trim();
  const cityRaw = String(event.city || "").trim();
  const region =
    extractStateAbbrFromCity(cityRaw) ||
    extractStateAbbrFromCity(street) ||
    extractStateAbbrFromCity(event.location || "");
  let locality = cityRaw;
  if (region && locality) {
    locality = locality
      .replace(new RegExp(`,\\s*${region}\\b.*$`, "i"), "")
      .replace(new RegExp(`\\s+${region}$`, "i"), "")
      .trim();
  }
  const address = { "@type": "PostalAddress", addressCountry: "US" };
  if (street) address.streetAddress = street;
  else if (cityRaw) address.streetAddress = cityRaw;
  if (locality) address.addressLocality = locality;
  if (region) address.addressRegion = region;
  return address;
}

function offerPrice(event) {
  const text = `${event.title || ""} ${event.description || ""}`;
  if (
    /\bspectators?\s+free\b|\bfree\s+to\s+the\s+public\b|\bfree\s+(?:entry|admission|to\s+attend)\b|\badmission\s+(?:is\s+)?free\b|\bno\s+(?:charge|admission|fee|cost)\b|\bfree\s+event\b/i.test(
      text,
    )
  ) {
    return 0;
  }
  const amounts = [...text.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)/g)]
    .map((match) => Number(match[1]))
    .filter((amount) => Number.isFinite(amount));
  if (amounts.length) return Math.min(...amounts);
  return null;
}

function parseEndClockFromText(text) {
  const s = String(text || "");
  const withPeriod = s.match(
    /(\d{1,2}(?::\d{2})?\s*[ap]m)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*[ap]m)/i,
  );
  if (withPeriod) return parseClock(withPeriod[2]);
  const mixed = s.match(
    /(\d{1,2}(?::\d{2})?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*[ap]m)/i,
  );
  if (mixed) return parseClock(mixed[2]);
  return "";
}

function buildEventJsonLd(event) {
  const url = eventPageUrl(event);
  const startDate = schemaDateTime(event.date, event.time);
  const host = String(event.host || "").trim();
  const organizerName =
    host || String(event.location || event.title || "Event organizer").trim();
  const performerName = host || String(event.title || "Car meet").trim();
  const price = offerPrice(event);
  const item = {
    "@type": "Event",
    name: event.title || "Car Meet",
    description: eventDescription(event),
    url,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: event.location || event.city || "Local Venue",
      address: postalAddress(event),
    },
    organizer: {
      "@type": "Organization",
      name: organizerName,
      url,
    },
    performer: {
      "@type": "PerformingGroup",
      name: performerName,
    },
    offers: {
      "@type": "Offer",
      url,
      availability: "https://schema.org/InStock",
      priceCurrency: "USD",
      ...(price == null ? {} : { price }),
    },
  };
  if (startDate) {
    item.startDate = startDate;
    const endClock = parseEndClockFromText(
      `${event.title || ""} ${event.description || ""}`,
    );
    const startClock = parseClock(event.time);
    item.endDate =
      endClock && event.date && (!startClock || endClock > startClock)
        ? `${event.date}T${endClock}:00`
        : event.date || startDate;
  }
  if (event.photo_url) item.image = [event.photo_url];
  return item;
}

function buildJsonLd({ canonicalUrl, heading, events }) {
  const items = events.slice(0, 50).map((event, index) => ({
    "@type": "ListItem",
    position: index + 1,
    item: buildEventJsonLd(event),
  }));

  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: heading,
    url: canonicalUrl,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items,
    },
  }).replace(/</g, "\\u003c");
}

function renderHtml({
  title,
  description,
  canonicalUrl,
  heading,
  lead,
  mapSearchUrl,
  events,
  nearbyHeading,
  nearbyEvents,
  cityCounts,
  relatedLinks,
  statusCode = 200,
}) {
  const jsonLd = buildJsonLd({
    canonicalUrl,
    heading,
    events: events.length ? events : nearbyEvents,
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="${statusCode === 200 ? "index,follow,max-image-preview:large" : "noindex,follow"}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Meet Map" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:image" content="${SITE_ORIGIN}/og-image.svg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; background: #0B1220; color: #F4F7FB; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.5; }
    a { color: #FF7B9C; text-decoration: none; }
    a:hover { text-decoration: underline; }
    header { border-bottom: 1px solid #1E293B; background: #0F172A; }
    .nav { max-width: 980px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .brand { font-weight: 800; font-size: 16px; color: #F4F7FB; letter-spacing: -0.02em; }
    .brand span { color: #E23B62; }
    .nav-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .btn { display: inline-flex; align-items: center; padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; border: 1px solid #334155; color: #F4F7FB; }
    .btn-primary { background: #E23B62; border-color: #E23B62; color: #FFFFFF; }
    main { max-width: 980px; margin: 0 auto; padding: 28px 20px 64px; }
    .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #FF7B9C; margin: 0 0 8px; }
    h1 { font-size: clamp(28px, 4vw, 38px); line-height: 1.15; letter-spacing: -0.03em; margin: 0 0 10px; }
    .lead { color: #94A3B8; font-size: 16px; max-width: 700px; margin: 0 0 18px; }
    .hero-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 22px; }
    .chips { display: flex; gap: 8px; flex-wrap: wrap; margin: 0 0 24px; }
    .chip { font-size: 12px; font-weight: 600; color: #CBD5E1; background: #131C2E; border: 1px solid #243047; border-radius: 999px; padding: 5px 11px; }
    .section-title { font-size: 19px; margin: 28px 0 14px; letter-spacing: -0.02em; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
    .card { background: #111827; border: 1px solid #1F2937; border-radius: 14px; padding: 15px 16px; display: flex; flex-direction: column; gap: 6px; }
    .card-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: #94A3B8; }
    .pill { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #FF8DA8; background: rgba(226, 59, 98, 0.16); padding: 2px 8px; border-radius: 999px; }
    .pill-promo { color: #FDE68A; background: rgba(245, 158, 11, 0.18); }
    .card h3 { margin: 2px 0 0; font-size: 17px; line-height: 1.3; }
    .card h3 a { color: #F8FAFC; }
    .venue { margin: 0; font-size: 13px; color: #CBD5E1; }
    .host { margin: 0; font-size: 12px; color: #94A3B8; }
    .card-bottom { margin-top: auto; padding-top: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .tags { display: flex; gap: 6px; flex-wrap: wrap; }
    .tag { font-size: 11px; color: #94A3B8; background: #1E293B; padding: 2px 8px; border-radius: 999px; }
    .cta-link { font-size: 12px; font-weight: 700; white-space: nowrap; }
    .empty { background: #111827; border: 1px solid #1F2937; border-radius: 14px; padding: 20px; color: #CBD5E1; }
    footer { border-top: 1px solid #1E293B; margin-top: 44px; padding-top: 22px; font-size: 13px; color: #94A3B8; }
    .links { display: flex; gap: 12px; flex-wrap: wrap; margin: 10px 0 16px; }
  </style>
</head>
<body>
  <header>
    <div class="nav">
      <a class="brand" href="${SITE_ORIGIN}/">FindCarMeets<span>.com</span> · Meet Map</a>
      <div class="nav-actions">
        <a class="btn btn-primary" href="${esc(mapSearchUrl)}">Open Interactive Map</a>
        <a class="btn" href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer">iOS App</a>
        <a class="btn" href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer">Android App</a>
      </div>
    </div>
  </header>
  <main>
    <p class="eyebrow">Live Car Meet Directory · Updated from Meet Map</p>
    <h1>${esc(heading)}</h1>
    <p class="lead">${esc(lead)}</p>
    <div class="hero-actions">
      <a class="btn btn-primary" href="${esc(mapSearchUrl)}">Filter on Live Map</a>
      <a class="btn" href="${SITE_ORIGIN}/">Browse All U.S. Meets</a>
    </div>
    ${
      cityCounts.length
        ? `<div class="chips" aria-label="Cities with upcoming meets">${cityCounts
            .map(
              ([city, count]) =>
                `<a class="chip" href="${SITE_ORIGIN}/?city=${encodeURIComponent(city)}">${esc(city)} (${count})</a>`,
            )
            .join("")}</div>`
        : ""
    }
    <section aria-label="Upcoming meets">
      <h2 class="section-title">${
        events.length
          ? `${events.length} Upcoming ${events.length === 1 ? "Meet" : "Meets"}`
          : "Upcoming Meets"
      }</h2>
      ${
        events.length
          ? `<div class="grid">${events.map(renderEventCard).join("")}</div>`
          : `<div class="empty">No upcoming meets are pinned here yet. Open the <a href="${esc(
              mapSearchUrl,
            )}">live map</a> to widen your radius or post a public flyer in seconds with AI import.</div>`
      }
    </section>
    ${
      nearbyEvents.length
        ? `<section aria-label="${esc(nearbyHeading)}">
      <h2 class="section-title">${esc(nearbyHeading)}</h2>
      <div class="grid">${nearbyEvents.map(renderEventCard).join("")}</div>
    </section>`
        : ""
    }
    <footer>
      <strong>Browse car meets by state &amp; metro</strong>
      <div class="links">
        ${relatedLinks.map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("")}
      </div>
      <div>© ${new Date().getUTCFullYear()} FindCarMeets.com &amp; Meet Map · No login required to browse meets or open directions.</div>
    </footer>
  </main>
</body>
</html>`;
}

function summarizeCities(events) {
  const counts = new Map();
  for (const e of events) {
    const city = String(e.city || "").trim();
    if (!city) continue;
    counts.set(city, (counts.get(city) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 14);
}

function buildRelatedLinks(currentUrl) {
  const links = [
    [`${SITE_ORIGIN}/find-car-meets-near-me/`, "Car Meets Near Me"],
    ...CORE_STATE_SLUGS.map((slug) => {
      const st = STATE_BY_SLUG.get(slug);
      return [`${SITE_ORIGIN}/car-meets/${slug}/`, `${st.name} Car Meets`];
    }),
  ];
  links.push(
    [`${SITE_ORIGIN}/car-meets-in-new-york/`, "New York City"],
    [`${SITE_ORIGIN}/car-meets-in-philadelphia/`, "Philadelphia"],
    [`${SITE_ORIGIN}/car-meets-in-los-angeles/`, "Los Angeles"],
    [`${SITE_ORIGIN}/car-meets-in-miami/`, "Miami"],
    [`${SITE_ORIGIN}/car-meets-in-dallas/`, "Dallas"],
  );
  return links.filter(([href]) => href !== currentUrl);
}

function statesWithUpcomingMeets(events) {
  const slugs = new Set(CORE_STATE_SLUGS);
  for (const event of events) {
    const abbr = extractStateAbbrFromCity(
      event.city || event.address || event.location || "",
    );
    const state = abbr ? STATE_BY_ABBR.get(abbr) : null;
    if (state) slugs.add(state.slug);
  }
  return [...slugs]
    .map((slug) => STATE_BY_SLUG.get(slug))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function renderNearMeHtml(events) {
  const canonicalUrl = `${SITE_ORIGIN}/find-car-meets-near-me/`;
  const title = "Car Meets Near Me | FindCarMeets & Meet Map";
  const description =
    "Find car meets near me. See upcoming car meets, cars and coffee, car shows, cruises, and track days near your location or city.";
  const states = statesWithUpcomingMeets(events);
  const jsonLd = buildJsonLd({
    canonicalUrl,
    heading: "Car Meets Near Me",
    events: events.slice(0, 50),
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index,follow,max-image-preview:large" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Meet Map" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:image" content="${SITE_ORIGIN}/og-image.svg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; background: #0B1220; color: #F4F7FB; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.5; }
    a { color: #FF7B9C; text-decoration: none; }
    a:hover { text-decoration: underline; }
    header { border-bottom: 1px solid #1E293B; background: #0F172A; }
    .nav { max-width: 980px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .brand { font-weight: 800; font-size: 16px; color: #F4F7FB; letter-spacing: -0.02em; }
    .brand span { color: #E23B62; }
    .nav-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .btn { display: inline-flex; align-items: center; padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; border: 1px solid #334155; color: #F4F7FB; background: transparent; cursor: pointer; }
    .btn-primary { background: #E23B62; border-color: #E23B62; color: #FFFFFF; }
    main { max-width: 980px; margin: 0 auto; padding: 28px 20px 64px; }
    .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #FF7B9C; margin: 0 0 8px; }
    h1 { font-size: clamp(28px, 4vw, 38px); line-height: 1.15; letter-spacing: -0.03em; margin: 0 0 10px; }
    .lead { color: #94A3B8; font-size: 16px; max-width: 720px; margin: 0 0 18px; }
    .hero-actions, .search-row { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }
    .search-row input { flex: 1 1 220px; min-width: 0; height: 42px; border-radius: 999px; border: 1px solid #334155; background: #111827; color: #F4F7FB; padding: 0 14px; font-size: 14px; }
    .status { min-height: 20px; margin: 0 0 16px; color: #CBD5E1; font-size: 14px; }
    .section-title { font-size: 19px; margin: 28px 0 14px; letter-spacing: -0.02em; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
    .card { background: #111827; border: 1px solid #1F2937; border-radius: 14px; padding: 15px 16px; display: flex; flex-direction: column; gap: 6px; }
    .card-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: #94A3B8; }
    .pill { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #FF8DA8; background: rgba(226, 59, 98, 0.16); padding: 2px 8px; border-radius: 999px; }
    .pill-promo { color: #FDE68A; background: rgba(245, 158, 11, 0.18); }
    .distance { font-size: 12px; font-weight: 700; color: #FDE68A; }
    .card h3 { margin: 2px 0 0; font-size: 17px; line-height: 1.3; }
    .card h3 a { color: #F8FAFC; }
    .venue { margin: 0; font-size: 13px; color: #CBD5E1; }
    .host { margin: 0; font-size: 12px; color: #94A3B8; }
    .card-bottom { margin-top: auto; padding-top: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .tags { display: flex; gap: 6px; flex-wrap: wrap; }
    .tag { font-size: 11px; color: #94A3B8; background: #1E293B; padding: 2px 8px; border-radius: 999px; }
    .cta-link { font-size: 12px; font-weight: 700; white-space: nowrap; }
    .empty { background: #111827; border: 1px solid #1F2937; border-radius: 14px; padding: 20px; color: #CBD5E1; }
    footer { border-top: 1px solid #1E293B; margin-top: 44px; padding-top: 22px; font-size: 13px; color: #94A3B8; }
    .links { display: flex; gap: 12px; flex-wrap: wrap; margin: 10px 0 16px; }
  </style>
</head>
<body>
  <header>
    <div class="nav">
      <a class="brand" href="${SITE_ORIGIN}/">FindCarMeets<span>.com</span> · Meet Map</a>
      <div class="nav-actions">
        <a class="btn btn-primary" href="${SITE_ORIGIN}/?near=1">Open Nearby Map</a>
        <a class="btn" href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer">iOS App</a>
        <a class="btn" href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer">Android App</a>
      </div>
    </div>
  </header>
  <main>
    <p class="eyebrow">Live Car Meet Directory · Updated from Meet Map</p>
    <h1>Car Meets Near Me</h1>
    <p class="lead">Find car meets near you. Allow location to sort upcoming meets by distance, or search your city. Each listing shows the date, venue, and directions.</p>
    <div class="hero-actions">
      <button class="btn btn-primary" type="button" id="near-me-locate">Use my location</button>
      <a class="btn" href="${SITE_ORIGIN}/?near=1">Show nearby meets on the map</a>
    </div>
    <form class="search-row" action="/api/car-meets" method="get">
      <input type="search" name="q" placeholder="City, ZIP, or state" aria-label="City, ZIP, or state" />
      <button class="btn" type="submit">Find meets</button>
    </form>
    <p class="status" id="near-me-status">${
      events.length
        ? `${events.length} upcoming car meets are listed below. Use your location to put the closest ones first.`
        : "No upcoming meets are pinned yet."
    }</p>
    <section aria-label="Upcoming car meets near me">
      <h2 class="section-title" id="near-me-heading">${
        events.length ? "Upcoming Car Meets" : "Upcoming Car Meets"
      }</h2>
      ${
        events.length
          ? `<div class="grid" id="near-me-grid">${events.map(renderEventCard).join("")}</div>`
          : `<div class="empty">No upcoming meets are pinned yet. Open the <a href="${SITE_ORIGIN}/">live map</a> or post a public flyer.</div>`
      }
    </section>
    <footer>
      <strong>Browse car meets by city</strong>
      <div class="links">
        ${CITY_PAGES.map(
          (city) =>
            `<a href="${SITE_ORIGIN}/car-meets-in-${esc(city.slug)}/">${esc(city.name)}</a>`,
        ).join("")}
      </div>
      <strong>Browse car meets by state</strong>
      <div class="links">
        ${states
          .map(
            (state) =>
              `<a href="${SITE_ORIGIN}/car-meets/${esc(state.slug)}/">${esc(state.name)}</a>`,
          )
          .join("")}
      </div>
      <div>© ${new Date().getUTCFullYear()} FindCarMeets.com &amp; Meet Map · No login required to browse meets or open directions.</div>
    </footer>
  </main>
  <script>
    (function () {
      var button = document.getElementById("near-me-locate");
      var status = document.getElementById("near-me-status");
      var heading = document.getElementById("near-me-heading");
      var grid = document.getElementById("near-me-grid");
      if (!button || !grid) return;
      function miles(lat1, lng1, lat2, lng2) {
        var toRad = Math.PI / 180;
        var dLat = (lat2 - lat1) * toRad;
        var dLng = (lng2 - lng1) * toRad;
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
          Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }
      button.addEventListener("click", function () {
        if (!navigator.geolocation) {
          status.textContent = "Location is not available in this browser. Search your city instead.";
          return;
        }
        status.textContent = "Finding car meets near you…";
        navigator.geolocation.getCurrentPosition(function (pos) {
          var lat = pos.coords.latitude;
          var lng = pos.coords.longitude;
          var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
          cards.forEach(function (card) {
            var cardLat = Number(card.getAttribute("data-lat"));
            var cardLng = Number(card.getAttribute("data-lng"));
            var distance = Number.isFinite(cardLat) && Number.isFinite(cardLng)
              ? miles(lat, lng, cardLat, cardLng)
              : Number.POSITIVE_INFINITY;
            card.setAttribute("data-distance", String(distance));
            var label = card.querySelector(".distance");
            if (!label) {
              label = document.createElement("span");
              label.className = "distance";
              var top = card.querySelector(".card-top");
              if (top) top.appendChild(label);
            }
            label.textContent = Number.isFinite(distance) ? Math.round(distance) + " mi" : "";
          });
          cards.sort(function (a, b) {
            return Number(a.getAttribute("data-distance")) - Number(b.getAttribute("data-distance"));
          });
          cards.forEach(function (card) { grid.appendChild(card); });
          heading.textContent = "Car Meets Near You";
          status.textContent = "Closest upcoming meets are listed first.";
        }, function () {
          status.textContent = "Location was not shared. Search your city, or browse by state below.";
        }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
      });
    })();
  </script>
</body>
</html>`;
}

async function renderNearMePage(req, res) {
  const events = await fetchUpcomingEvents();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=1800, stale-while-revalidate=86400",
  );
  return res.status(200).end(renderNearMeHtml(events));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("Method not allowed");
  }

  if (String(req.query?.near || "") === "1") {
    return renderNearMePage(req, res);
  }

  const placeQuery = String(req.query?.q || "").trim();
  if (placeQuery && !req.query?.slug && !req.query?.city) {
    const landing = placeLandingPath(placeQuery);
    const dest = landing
      ? `${SITE_ORIGIN}${landing}`
      : `${SITE_ORIGIN}/?q=${encodeURIComponent(placeQuery)}`;
    res.statusCode = 302;
    res.setHeader("Location", dest);
    res.setHeader("Cache-Control", "public, s-maxage=3600");
    return res.end();
  }

  const rawSlug = String(req.query?.slug || req.query?.city || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "");
  const isCityRoute = Boolean(req.query?.city);

  const stateMeta = !isCityRoute
    ? STATE_BY_SLUG.get(rawSlug) || STATE_BY_ABBR.get(rawSlug.toUpperCase())
    : null;
  const cityMeta = isCityRoute
    ? CITY_BY_SLUG.get(rawSlug)
    : CITY_BY_SLUG.get(rawSlug);

  res.setHeader("Content-Type", "text/html; charset=utf-8");

  if (!stateMeta && !cityMeta) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    const html = renderHtml({
      title: "Car Meets Directory | FindCarMeets & Meet Map",
      description:
        "Browse upcoming local car meets, cars and coffee, car shows, cruises, and track days across the U.S.",
      canonicalUrl: `${SITE_ORIGIN}/`,
      heading: "Browse Car Meets Across the U.S.",
      lead: "That location page was not found. Pick a state below or open the interactive map.",
      mapSearchUrl: `${SITE_ORIGIN}/`,
      events: [],
      nearbyHeading: "",
      nearbyEvents: [],
      cityCounts: [],
      relatedLinks: buildRelatedLinks(""),
      statusCode: 404,
    });
    return res.status(404).end(html);
  }

  const allUpcoming = await fetchUpcomingEvents();
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=1800, stale-while-revalidate=86400",
  );

  if (stateMeta) {
    const events = allUpcoming.filter((e) => eventMatchesState(e, stateMeta));
    const canonicalUrl = `${SITE_ORIGIN}/car-meets/${stateMeta.slug}/`;
    const countPhrase = events.length
      ? `${events.length} upcoming car meets, cars and coffee, car shows, cruises, and track days in ${stateMeta.name}`
      : `Upcoming car meets, cars and coffee, car shows, cruises, and track days in ${stateMeta.name}`;
    const html = renderHtml({
      title: `Car Meets in ${stateMeta.name} (${stateMeta.abbr}) | FindCarMeets & Meet Map`,
      description: `Find ${countPhrase}. Open directions or browse the live map with no login required.`,
      canonicalUrl,
      heading: `Car Meets in ${stateMeta.name}`,
      lead: `${countPhrase}. Tap any event for the full flyer, venue address, and one-tap directions.`,
      mapSearchUrl: `${SITE_ORIGIN}/?city=${encodeURIComponent(stateMeta.abbr)}`,
      events: events.slice(0, 80),
      nearbyHeading: "",
      nearbyEvents: [],
      cityCounts: summarizeCities(events),
      relatedLinks: buildRelatedLinks(canonicalUrl),
    });
    return res.status(200).end(html);
  }

  const parentState = STATE_BY_ABBR.get(cityMeta.stateAbbr);
  const cityEvents = allUpcoming.filter((e) => eventMatchesCity(e, cityMeta));
  const cityIds = new Set(cityEvents.map((e) => e.id));
  const stateRemainder = parentState
    ? allUpcoming
        .filter((e) => !cityIds.has(e.id) && eventMatchesState(e, parentState))
        .slice(0, 24)
    : [];
  const canonicalUrl = `${SITE_ORIGIN}/car-meets-in-${cityMeta.slug}/`;
  const placeLabel = `${cityMeta.name}, ${cityMeta.stateAbbr}`;
  const html = renderHtml({
    title: `Car Meets in ${placeLabel} | FindCarMeets & Meet Map`,
    description: `Find upcoming car meets, cars and coffee, car shows, cruises, and track days in ${placeLabel}. Open directions on Meet Map with no login wall.`,
    canonicalUrl,
    heading: `Car Meets in ${placeLabel}`,
    lead: cityEvents.length
      ? `${cityEvents.length} upcoming meets around ${placeLabel}, synced live with Meet Map.`
      : `Live car meets around ${placeLabel} and nearby ${parentState ? parentState.name : "areas"}, synced with Meet Map.`,
    mapSearchUrl: `${SITE_ORIGIN}/?q=${encodeURIComponent(cityMeta.query)}`,
    events: cityEvents.slice(0, 60),
    nearbyHeading: parentState
      ? `More Upcoming Meets in ${parentState.name}`
      : "",
    nearbyEvents: stateRemainder,
    cityCounts: summarizeCities(
      cityEvents.length ? cityEvents : stateRemainder,
    ),
    relatedLinks: [
      ...(parentState
        ? [
            [
              `${SITE_ORIGIN}/car-meets/${parentState.slug}/`,
              `All ${parentState.name} Car Meets`,
            ],
          ]
        : []),
      ...buildRelatedLinks(canonicalUrl),
    ],
  });
  return res.status(200).end(html);
}
