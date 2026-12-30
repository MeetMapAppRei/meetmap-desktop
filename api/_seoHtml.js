/** HTML and response helpers shared by the server-rendered SEO pages. */
import { displayTags, eventTypeLabel } from "../src/lib/eventDisplay.mjs";
import { isEventPromoted, todayKeyPacific } from "../src/lib/eventPromotion.mjs";
import { CORE_STATE_SLUGS, STATE_BY_SLUG } from "./_geoDirectory.js";
import { SITE_ORIGIN, eventPageUrl, eventStatusKey, postalAddress } from "./_eventSchema.js";

export const ROBOTS_INDEX = "index,follow,max-image-preview:large";
export const ROBOTS_NOINDEX = "noindex, follow";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatTime12(raw) {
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

export function formatDateLine(dateIso, timeRaw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || "")))
    return formatTime12(timeRaw);
  const dt = new Date(`${dateIso}T12:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return String(dateIso);
  const day = `${WEEKDAYS[dt.getUTCDay()]}, ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
  const t = formatTime12(timeRaw);
  return t ? `${day} · ${t}` : day;
}

export function eventVenue(event) {
  const a = postalAddress(event);
  const place = [[a.addressLocality, a.addressRegion].filter(Boolean).join(", "), a.postalCode]
    .filter(Boolean)
    .join(" ");
  const full = [a.streetAddress, place].filter(Boolean).join(", ");
  let venue = String(event.location || "").trim();
  if (a.streetAddress && venue.toLowerCase().startsWith(a.streetAddress.toLowerCase())) venue = "";
  return [venue, full].filter(Boolean).join(" · ");
}

export function statusLabel(event) {
  const key = eventStatusKey(event);
  if (key === "cancelled") return "Cancelled";
  if (key === "postponed") return "Postponed";
  return "";
}

export function renderEventCard(event) {
  const label = eventTypeLabel(event);
  const when = formatDateLine(event.date, event.time);
  const venue = eventVenue(event);
  const tags = displayTags(event.tags, 4);
  const href = eventPageUrl(event);
  const status = statusLabel(event);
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
        ${status ? `<span class="pill pill-promo">${status}</span>` : ""}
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

export function buildRelatedLinks(currentUrl) {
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

export function renderFooter(links = buildRelatedLinks("")) {
  return `<footer>
      <strong>Browse car meets by state &amp; metro</strong>
      <div class="links">
        ${links.map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("")}
      </div>
      <div>© ${new Date().getUTCFullYear()} FindCarMeets.com &amp; Meet Map · No login required to browse meets or open directions.</div>
    </footer>`;
}

export const PAGE_STYLES = `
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
    .flyer { display: block; max-width: min(100%, 420px); height: auto; border-radius: 14px; margin: 0 0 22px; }
    footer { border-top: 1px solid #1E293B; margin-top: 44px; padding-top: 22px; font-size: 13px; color: #94A3B8; }
    .links { display: flex; gap: 12px; flex-wrap: wrap; margin: 10px 0 16px; }
  `;

/** Standalone page shell for event, not-found, and error responses. */
export function renderStandalonePage({ title, description, head = "", robots = ROBOTS_NOINDEX, body }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="${robots}" />
  ${head}
  <style>${PAGE_STYLES}</style>
</head>
<body>
  <header>
    <div class="nav">
      <a class="brand" href="/">FindCarMeets<span>.com</span> · Meet Map</a>
      <div class="nav-actions"><a class="btn btn-primary" href="/">Open Interactive Map</a></div>
    </div>
  </header>
  <main>
${body}
    ${renderFooter()}
  </main>
</body>
</html>`;
}

export function sendHtml(req, res, status, html, cacheControl = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl);
  return res.end(req.method === "HEAD" ? undefined : html);
}

/** Returns true when the request method was rejected. */
export function rejectMethod(req, res) {
  if (req.method === "GET" || req.method === "HEAD") return false;
  res.statusCode = 405;
  res.setHeader("Allow", "GET, HEAD");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end("Method not allowed");
  return true;
}

export function sendUnavailable(req, res, error, scope) {
  console.error(`[${scope}] event data unavailable:`, error?.message || error);
  res.setHeader("Retry-After", "300");
  return sendHtml(
    req,
    res,
    503,
    renderStandalonePage({
      title: "Temporarily unavailable | FindCarMeets",
      description: "Car meet listings are temporarily unavailable.",
      body: `    <h1>Listings are temporarily unavailable</h1>
    <p class="lead">We couldn't load car meets right now. Please try again in a few minutes.</p>`,
    }),
  );
}
