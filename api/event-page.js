/** Server handling for /?event=<id> and filtered map views (/?q=, /?city=, /?near=). */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eventTypeLabel } from "../src/lib/eventDisplay.mjs";
import { todayKeyPacific } from "../src/lib/eventPromotion.mjs";
import {
  CITY_PAGES,
  STATE_BY_ABBR,
  eventMatchesCity,
  eventMatchesState,
} from "./_geoDirectory.js";
import { fetchPublicEvent, fetchUpcomingEvents, isPastEvent } from "./_events.js";
import {
  SITE_ORIGIN,
  buildEventJsonLd,
  eventDescription,
  eventPageTitle,
  eventPageUrl,
  eventStatusKey,
  postalAddress,
  serializeJsonLd,
} from "./_eventSchema.js";
import {
  ROBOTS_INDEX,
  ROBOTS_NOINDEX,
  esc,
  eventVenue,
  formatDateLine,
  rejectMethod,
  renderEventCard,
  renderStandalonePage,
  sendHtml,
  sendUnavailable,
  statusLabel,
} from "./_seoHtml.js";

const FILTER_PARAMS = ["q", "city", "near"];
const NEARBY_MILES = 75;

let cachedShell = "";

/** Override the app shell in tests. */
export function setAppShell(html) {
  cachedShell = html || "";
}

const isShell = (html) => typeof html === "string" && html.includes("<!--seo-root-start-->");

async function loadAppShell() {
  if (cachedShell) return cachedShell;
  const candidates = [
    path.join(process.cwd(), "dist", "index.html"),
    fileURLToPath(new URL("../dist/index.html", import.meta.url)),
  ];
  for (const file of candidates) {
    try {
      const html = await readFile(file, "utf8");
      if (isShell(html)) return (cachedShell = html);
    } catch {}
  }
  // Fall back to the static copy served by this same deployment.
  const host = process.env.VERCEL_ENV === "production" ? new URL(SITE_ORIGIN).host : process.env.VERCEL_URL;
  if (host) {
    try {
      const response = await fetch(`https://${host}/index.html`, { signal: AbortSignal.timeout(4000) });
      const html = response.ok ? await response.text() : "";
      if (isShell(html)) return (cachedShell = html);
    } catch {}
  }
  console.error("[event-page] app shell unavailable");
  return "";
}

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`);
  return html.replace(re, () => `<meta ${attr}="${key}" content="${esc(value)}" />`);
}

function setCanonical(html, href) {
  return html.replace(/\s*<link rel="canonical"[^>]*>/, () =>
    href ? `\n  <link rel="canonical" href="${esc(href)}" />` : "",
  );
}

function metaDescription(event) {
  const text = [formatDateLine(event.date, event.time), eventVenue(event), eventDescription(event)]
    .filter(Boolean)
    .join(". ");
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}

function safeImage(url) {
  return /^https:\/\//i.test(String(url || "")) ? String(url) : "";
}

function eventJsonLdTag(event) {
  const data = { "@context": "https://schema.org", ...buildEventJsonLd(event) };
  return `<script type="application/ld+json" data-seo-event>${serializeJsonLd(data)}</script>`;
}

function summaryHtml(event) {
  const venue = eventVenue(event);
  const status = statusLabel(event);
  const note = String(event.status_note || "").trim();
  return `<p><time datetime="${esc(event.date)}">${esc(formatDateLine(event.date, event.time))}</time></p>
      ${venue ? `<p>${esc(venue)}</p>` : ""}
      ${event.host ? `<p>Hosted by ${esc(event.host)}</p>` : ""}
      ${status || note ? `<p><strong>${esc(status || "Update")}</strong>${note ? `: ${esc(note)}` : ""}</p>` : ""}
      <p>${esc(eventDescription(event))}</p>`;
}

function renderUpcomingShell(shell, event) {
  const url = eventPageUrl(event);
  const title = eventPageTitle(event);
  const description = metaDescription(event);
  const image = safeImage(event.photo_url);
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "name", "robots", ROBOTS_INDEX);
  html = setCanonical(html, url);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:url", url);
  html = setMeta(html, "name", "twitter:title", title);
  html = setMeta(html, "name", "twitter:description", description);
  if (image) {
    html = setMeta(html, "property", "og:image", image);
    html = setMeta(html, "property", "og:image:alt", event.title || "Car meet flyer");
    html = setMeta(html, "name", "twitter:image", image);
  }
  html = html.replace(
    "</head>",
    () => `  <meta name="seo-event-id" content="${esc(event.id)}" />\n  ${eventJsonLdTag(event)}\n</head>`,
  );
  return html.replace(
    /<!--seo-root-start-->[\s\S]*<!--seo-root-end-->/,
    () => `<main style="max-width:820px;margin:0 auto;padding:48px 20px 64px;color:#F4F7FB;line-height:1.55;">
      <p>${esc(eventTypeLabel(event))}</p>
      <h1 style="font-size:36px;line-height:1.1;margin:8px 0 14px;">${esc(event.title || "Car Meet")}</h1>
      ${summaryHtml(event)}
      <p style="margin-top:18px;"><a href="/find-car-meets-near-me/" style="color:#FF7B9C;">Find car meets near me</a></p>
    </main>`,
  );
}

function milesBetween(a, b) {
  const coords = [a.lat, a.lng, b.lat, b.lng];
  if (coords.some((v) => v == null || v === "" || !Number.isFinite(Number(v)))) return Infinity;
  const [lat1, lng1, lat2, lng2] = coords.map((v) => (Number(v) * Math.PI) / 180);
  const h =
    Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin((lng2 - lng1) / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function nearbyArea(event) {
  const city = CITY_PAGES.find((c) => eventMatchesCity(event, c));
  if (city) return { href: `/car-meets-in-${city.slug}/`, label: city.name };
  const state = STATE_BY_ABBR.get(postalAddress(event).addressRegion);
  if (state) return { href: `/car-meets/${state.slug}/`, label: state.name };
  return { href: "/find-car-meets-near-me/", label: "" };
}

function nearbyEvents(event, upcoming) {
  const open = upcoming.filter((e) => eventStatusKey(e) !== "cancelled");
  const close = open
    .map((e) => ({ e, miles: milesBetween(event, e) }))
    .filter(({ miles }) => miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
    .map(({ e }) => e);
  if (close.length) return close.slice(0, 6);
  const state = STATE_BY_ABBR.get(postalAddress(event).addressRegion);
  return state ? open.filter((e) => eventMatchesState(e, state)).slice(0, 6) : [];
}

function renderPastPage(event, upcoming) {
  const cancelled = eventStatusKey(event) === "cancelled";
  const notice = cancelled ? "This event was cancelled." : "This event has ended.";
  const area = nearbyArea(event);
  const nearby = nearbyEvents(event, upcoming);
  const linkLabel = area.label ? `Upcoming car meets in ${area.label}` : "Upcoming car meets near you";
  const image = safeImage(event.photo_url);
  const name = event.title || "Car Meet";
  return renderStandalonePage({
    title: `${name} (${cancelled ? "Cancelled" : "Past event"}) | FindCarMeets`,
    description: `${notice} ${metaDescription(event)}`.slice(0, 160),
    body: `    <p class="eyebrow">${cancelled ? "Cancelled event" : "Past event"} · ${esc(eventTypeLabel(event))}</p>
    <h1>${esc(name)}</h1>
    <p class="empty" role="status"><strong>${notice}</strong> See <a href="${area.href}">upcoming car meets ${esc(area.label ? `in ${area.label}` : "near you")}</a>.</p>
    <section aria-label="Event summary">
      ${summaryHtml(event)}
    </section>
    ${image ? `<img class="flyer" src="${esc(image)}" alt="${esc(name)} flyer" loading="lazy" />` : ""}
    <div class="hero-actions"><a class="btn btn-primary" href="${area.href}">${esc(linkLabel)}</a></div>
    ${
      nearby.length
        ? `<section aria-label="Upcoming meets nearby">
      <h2 class="section-title">Upcoming Meets Nearby</h2>
      <div class="grid">${nearby.map(renderEventCard).join("")}</div>
    </section>`
        : ""
    }`,
  });
}

function renderNotFound() {
  return renderStandalonePage({
    title: "Event not found | FindCarMeets",
    description: "This car meet could not be found.",
    body: `    <h1>Event not found</h1>
    <p class="lead">This car meet doesn't exist or was removed. Find another one nearby.</p>
    <div class="hero-actions">
      <a class="btn btn-primary" href="/find-car-meets-near-me/">Find car meets near me</a>
      <a class="btn" href="/">Browse all U.S. meets</a>
    </div>`,
  });
}

export default async function handler(req, res) {
  if (rejectMethod(req, res)) return;
  const params = new URL(req.url || "/", SITE_ORIGIN).searchParams;

  if (!params.has("event")) {
    if (!FILTER_PARAMS.some((key) => params.has(key))) {
      res.statusCode = 302;
      res.setHeader("Location", "/");
      return res.end();
    }
    const shell = await loadAppShell();
    if (!shell) return sendUnavailable(req, res, new Error("missing app shell"), "event-page");
    res.setHeader("X-Robots-Tag", ROBOTS_NOINDEX);
    const html = setCanonical(setMeta(shell, "name", "robots", ROBOTS_NOINDEX), "");
    return sendHtml(req, res, 200, html, "public, s-maxage=3600");
  }

  const today = todayKeyPacific();
  let event;
  try {
    event = await fetchPublicEvent(params.get("event").trim());
  } catch (error) {
    return sendUnavailable(req, res, error, "event-page");
  }

  if (!event) return sendHtml(req, res, 404, renderNotFound(), "public, s-maxage=60");

  if (isPastEvent(event, today)) {
    let upcoming = [];
    try {
      upcoming = await fetchUpcomingEvents(today);
    } catch (error) {
      console.error("[event-page] nearby events unavailable:", error?.message || error);
    }
    return sendHtml(req, res, 200, renderPastPage(event, upcoming), "public, s-maxage=3600");
  }

  const shell = await loadAppShell();
  if (shell)
    return sendHtml(req, res, 200, renderUpcomingShell(shell, event), "public, s-maxage=300");

  return sendHtml(
    req,
    res,
    200,
    renderStandalonePage({
      title: eventPageTitle(event),
      description: metaDescription(event),
      robots: ROBOTS_INDEX,
      head: `<link rel="canonical" href="${esc(eventPageUrl(event))}" />\n  ${eventJsonLdTag(event)}`,
      body: `    <h1>${esc(event.title || "Car Meet")}</h1>\n      ${summaryHtml(event)}`,
    }),
  );
}
