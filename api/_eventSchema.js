/** Event JSON-LD shared by the listing pages and single event pages. */
import { effectiveType, eventTypeLabel } from "../src/lib/eventDisplay.mjs";
import {
  STATE_BY_ABBR,
  US_STATES,
  extractStateAbbrFromCity,
} from "./_geoDirectory.js";

export const SITE_ORIGIN = "https://www.findcarmeets.com";

const clean = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();

const tagText = (event) =>
  Array.isArray(event.tags) ? event.tags.join(" . ") : clean(event.tags);

export function eventPageUrl(event) {
  return `${SITE_ORIGIN}/?event=${encodeURIComponent(event.id)}`;
}

export function eventPageTitle(event) {
  const city = clean(event.city);
  return `${clean(event.title) || "Car Meet"}${city ? ` in ${city}` : ""} | FindCarMeets`;
}

export function serializeJsonLd(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function parseClock(raw) {
  const s = clean(raw);
  if (!s) return "";
  const ampm = s.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/i);
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] || "00";
    const period = ampm[3].toLowerCase();
    if (hour < 1 || hour > 12 || Number(minute) > 59) return "";
    if (period === "p" && hour < 12) hour += 12;
    if (period === "a" && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "";
  const hour = Number(match[1]);
  if (hour > 23 || Number(match[2]) > 59) return "";
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

function schemaDateTime(dateIso, timeRaw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || ""))) return undefined;
  const clock = parseClock(timeRaw);
  return clock ? `${dateIso}T${clock}:00` : dateIso;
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
  return mixed ? parseClock(mixed[2]) : "";
}

export function eventDescription(event) {
  const stored = clean(event.description);
  if (stored) return stored.slice(0, 5000);
  const label = eventTypeLabel(event).toLowerCase();
  const host = clean(event.host);
  const place = [clean(event.location), clean(event.city)]
    .filter(Boolean)
    .join(", ");
  return [
    `${clean(event.title) || "This car meet"} is a ${label}`,
    host ? `hosted by ${host}` : "",
    place ? `at ${place}` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .concat(".");
}

/* ---------- Location ---------- */

const COUNTRY_RE = /^(?:usa?|u\.s\.a?\.?|united states(?: of america)?)$/i;
const ZIP_RE = /^(\d{5})(?:-\d{4})?$/;
const STATE_BY_NAME = new Map(
  US_STATES.map((state) => [state.name.toLowerCase(), state.abbr]),
);
STATE_BY_NAME.set("washington, dc", "DC");
const STATE_NAMES_LONGEST_FIRST = [...STATE_BY_NAME.keys()].sort(
  (a, b) => b.length - a.length,
);

/** Parse "NJ", "NJ 07001", "New Jersey 07001" into { region, zip }. */
function parseRegionPart(part) {
  const match = part.match(/^(.*?)[\s,]*(\d{5}(?:-\d{4})?)?$/);
  const name = clean(match?.[1]);
  const zip = match?.[2] ? match[2].slice(0, 5) : "";
  if (!name) return null;
  const upper = name.toUpperCase();
  if (name.length === 2 && STATE_BY_ABBR.has(upper))
    return { region: upper, zip };
  const named = STATE_BY_NAME.get(name.toLowerCase());
  return named ? { region: named, zip } : null;
}

function splitParts(value) {
  const parts = clean(value)
    .split(",")
    .map(clean)
    .filter(Boolean);
  while (parts.length && COUNTRY_RE.test(parts[parts.length - 1])) parts.pop();
  return parts;
}

/** Pull a trailing region and ZIP off a list of comma-separated parts. */
function takeRegion(parts) {
  let region = "";
  let zip = "";
  if (parts.length && ZIP_RE.test(parts[parts.length - 1]))
    zip = parts.pop().slice(0, 5);
  if (parts.length) {
    const parsed = parseRegionPart(parts[parts.length - 1]);
    if (parsed) {
      parts.pop();
      region = parsed.region;
      zip = zip || parsed.zip;
    } else {
      // "Edison NJ 08817" or "Edison New Jersey" without a comma.
      const last = parts[parts.length - 1];
      const abbr = last.match(/^(.*\S)\s+([A-Z]{2})(?:\s+(\d{5})(?:-\d{4})?)?$/);
      if (abbr && STATE_BY_ABBR.has(abbr[2])) {
        parts[parts.length - 1] = abbr[1];
        region = abbr[2];
        zip = zip || abbr[3] || "";
      } else {
        const named = last.match(/^(.*\S)(?:\s+(\d{5})(?:-\d{4})?)?$/);
        const body = named[1];
        const lower = body.toLowerCase();
        const stateName = STATE_NAMES_LONGEST_FIRST.find((n) =>
          lower.endsWith(` ${n}`),
        );
        if (stateName && (named[2] || zip)) {
          parts[parts.length - 1] = clean(body.slice(0, -stateName.length));
          region = STATE_BY_NAME.get(stateName);
          zip = zip || named[2];
        }
      }
    }
  }
  return { region, zip };
}

const looksLikeStreet = (value) => /^\d+[a-z]?(?:-\d+)?\s+\S/i.test(value);

export function postalAddress(event) {
  const cityParts = splitParts(event.city);
  const city = takeRegion(cityParts);
  const addrParts = splitParts(event.address);
  const addr = takeRegion(addrParts);

  let addrLocality = "";
  if (addrParts.length > 1) {
    const last = addrParts[addrParts.length - 1];
    if (
      !/\d/.test(last) &&
      (addr.region || last.toLowerCase() === cityParts.join(" ").toLowerCase())
    )
      addrLocality = addrParts.pop();
  } else if (addrParts.length === 1 && !/\d/.test(addrParts[0])) {
    const only = addrParts[0];
    if (only.toLowerCase() === cityParts.join(" ").toLowerCase()) {
      addrLocality = addrParts.pop();
    } else if (addr.region && !cityParts.length) {
      addrLocality = addrParts.pop();
    }
  }

  const region =
    city.region ||
    addr.region ||
    extractStateAbbrFromCity(event.city) ||
    extractStateAbbrFromCity(event.address) ||
    extractStateAbbrFromCity(event.location);
  let locality = cityParts.join(", ") || addrLocality;
  if (!locality && region && !cityParts.length && city.region === "")
    locality = "";

  const address = { "@type": "PostalAddress" };
  if (addrParts.length > 1 && !looksLikeStreet(addrParts[0]) && looksLikeStreet(addrParts[1])) addrParts.shift();
  const street = addrParts.join(", ");
  if (street) address.streetAddress = street;
  if (locality) address.addressLocality = locality;
  if (region) address.addressRegion = region;
  const zip = addr.zip || city.zip;
  if (zip) address.postalCode = zip;
  address.addressCountry = "US";
  return address;
}

export function eventPlace(event) {
  const address = postalAddress(event);
  const venue = clean(event.location);
  const name =
    (looksLikeStreet(venue) && venue.includes(",") ? splitParts(venue)[0] : venue) ||
    address.streetAddress ||
    [address.addressLocality, address.addressRegion].filter(Boolean).join(", ") ||
    clean(event.city) ||
    "Local Venue";
  if (!address.streetAddress && !address.addressLocality && venue) {
    if (looksLikeStreet(venue)) address.streetAddress = venue;
    else address.addressLocality = venue;
  }
  return { "@type": "Place", name, address };
}

/* ---------- Offers ---------- */

const FREE_RE = new RegExp(
  [
    String.raw`\bspectators?(?:\s+(?:are|admission|entry|get\s+in))?(?:\s+(?:is|are))?\s*[:\-–]?\s*(?:always\s+)?free\b`,
    String.raw`\bfree\s+(?:for|to)\s+(?:all\s+)?(?:the\s+)?(?:public|spectators?|attendees?|everyone|all|attend|enter|watch)\b`,
    String.raw`\bfree\s+(?:and|&)\s+open\s+to\s+(?:the\s+)?(?:public|all)\b`,
    String.raw`\bfree\s+(?:general\s+)?(?:entry|admission|entrance|event|show|car\s+show|meet)\b`,
    String.raw`\b(?:admission|entry|entrance|cost|price)(?:\s+(?:is|fee))?\s*[:\-–]?\s*(?:always\s+)?free\b`,
    String.raw`\bno\s+(?:charge|admission(?:\s+fee)?|cover|entry\s+fee|fee|cost)\b`,
    String.raw`\bopen\s+to\s+the\s+public\s+(?:for\s+)?free\b`,
  ].join("|"),
  "i",
);

const NON_ADMISSION_RE =
  /\b(?:prizes?|payouts?|purses?|jackpot|cash(?!\s*(?:only|or|app|accepted|at\b|preferred))|win(?:s|ners?|nings)?|won|awards?|best\s+(?:of|in)\s+show|best\s+[a-z]+|giveaways?|gift\s*cards?|certificates?|valued|worth|raised?|raising|donated|goal|proceeds|scholarships?|ballots?|raffles?|50\s*\/\s*50|troph(?:y|ies)|plaques?|vendors?|booths?|swap|spaces?|sponsor(?:s|ship)?|extra|additional|t-?shirts?|shirts?|merch|food|burgers?|lunch|breakfast|drinks?|beer|deposit|refund|discount|late\s+fee|fine|penalty|bounty|pot|rooms?|per\s+night|hotel|specials?|tacos?|spent|purchase|insurance|damage|waiver)\b/i;

const ADMISSION_RE =
  /\b(?:admission|entry|entries|entrance|enter|registration|register|pre-?reg(?:istration|ister)?|tickets?|spectat(?:ors?|e)|gate|buy-?in|\d-day|regular|standard|general|adults?|per\s+(?:car|vehicle|person|driver|truck|bike|show\s+car)|\/\s*(?:car|vehicle|person|driver)|show\s+cars?|participants?|day[\s-]of|door|cost|fee|price|cover|pass|drivers?|parking|exhibitors?|show\s+vehicles?|to\s+show|bikes?|cycles?)\b/i;

const LIST_CONTEXT_RE =
  /\b(?:prizes?|payouts?|awards?|vendors?|booths?|sponsor(?:s|ship)?|giveaways?)\b[^:.]{0,30}:/i;

const MAX_PLAUSIBLE_PRICE = 1000;

function clauseBefore(text, index) {
  const slice = text.slice(Math.max(0, index - 45), index);
  return slice.split(/[.;!|\n•](?:\s|$)|,\s|\$\s*[\d,.]+/).pop();
}

function clauseAfter(text, index) {
  const slice = text.slice(index, index + 35);
  return slice.split(/[.;!|\n•](?:\s|$)|,\s|\s(?:and|or|&|with|plus)\s|\$/)[0];
}

export function parsedPrice(event) {
  const text = `${event.title || ""}. ${event.description || ""}. ${tagText(event)}`;
  const free = text.match(FREE_RE);
  if (free) {
    const after = text.slice(free.index + free[0].length, free.index + free[0].length + 25);
    if (!/^\s*(?:for\s+)?(?:kids|children|child|under|ages?|members|military|veterans|seniors)/i.test(after) &&
        !/^\s*(?:raffle|food|coffee|t-?shirt|parking|giveaway)/i.test(after))
      return 0;
  }

  const admission = [];
  const priceRe = /\$\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(\s*(?:k|million|grand)\b)?/gi;
  let match;
  while ((match = priceRe.exec(text))) {
    if (match[3]) continue;
    const amount = Number(match[1].replace(/,/g, "") + (match[2] || ""));
    if (!Number.isFinite(amount) || amount > MAX_PLAUSIBLE_PRICE) continue;
    if (/^\s*off\b/i.test(text.slice(match.index + match[0].length))) continue;
    const end = match.index + match[0].length;
    const before = clauseBefore(text, match.index);
    const after = clauseAfter(text, end);
    const sentence = text.slice(Math.max(0, match.index - 160), match.index).split(/[.!\n]\s/).pop();
    if (LIST_CONTEXT_RE.test(sentence)) continue;

    const strong = /\b(?:admission|entry|entries|registration|register|pre-?reg\w*|tickets?|spectat\w*|buy-?in)\b/i;
    const lead = after.split(/\b(?:includ\w*|which|plus|featur\w*)\b/i)[0];
    const strongAfter = strong.test(lead.slice(0, 24));
    const strongBefore = strong.test(before);
    const isAdmission = strongAfter || strongBefore || ADMISSION_RE.test(lead.slice(0, 24)) || ADMISSION_RE.test(before);
    if (NON_ADMISSION_RE.test(before) || NON_ADMISSION_RE.test(lead)) {
      const hard = /\b(?:vendors?|booths?|raffles?|prizes?|extra|additional|late|swap)\b/i.test(before + " " + lead);
      if (hard || !(strongAfter || strongBefore)) continue;
    }
    const listContext = /\b(?:tickets?|admission|pricing|prices)\b/i.test(sentence) && !/\b(?:kids?|child(?:ren)?|youth|juniors?)\b/i.test(before);
    if (isAdmission || listContext) admission.push(amount);
  }
  return admission.length ? Math.min(...admission) : null;
}

/** Numeric price, 0 for unpriced meets and cruises, or null when unknown. */
export function offerPrice(event) {
  const price = parsedPrice(event);
  if (price != null) return price;
  const type = effectiveType(event);
  return type === "meet" || type === "cruise" ? 0 : null;
}

const SOLD_OUT_RE =
  /\b(?:sold[- ]out|(?:(?:is|are|now|we'?re|currently)\s+(?:now\s+)?at|(?:have|has|we'?ve)\s+reached)\s+(?:full\s+|max(?:imum)?\s+)?capacity|(?:event|show|registration|field|car\s+show|lot)\s+(?:is\s+)?(?:now\s+)?full\b|registration\s+(?:is\s+)?(?:now\s+)?closed|at\s+full\s+capacity|no\s+(?:more\s+)?(?:spots|spaces|entries)\s+(?:left|available|remaining))/i;
const CONDITIONAL_RE =
  /\b(?:until|till|til|before|once|when|if|unless|not|never|almost|nearly|usually|often|typically|always|last\s+year|previously|will|may|might|could|can|tends?\s+to|expected|likely|or)\b[^.!]{0,30}$/i;

export function isSoldOut(event) {
  const text = [event.title, event.status_note, tagText(event), event.description]
    .map(clean)
    .join(". ");
  const re = new RegExp(SOLD_OUT_RE.source, "gi");
  let match;
  while ((match = re.exec(text))) {
    const before = text.slice(Math.max(0, match.index - 45), match.index);
    const after = text.slice(match.index + match[0].length).slice(0, 20);
    if (CONDITIONAL_RE.test(before)) continue;
    if (/\b(?:vendors?|vendor\s+(?:spots|spaces|booths)|booths?|vip|sponsor\w*)\b[^.!]{0,25}$/i.test(before)) continue;
    if (/^\s*(?:last\s+year|every\s+year|in\s+20\d\d)/i.test(after)) continue;
    return true;
  }
  return false;
}

function offerValidFrom(event, startDate) {
  const created = clean(event.created_at);
  if (created) {
    const dt = new Date(created);
    if (Number.isFinite(dt.getTime())) return dt.toISOString();
  }
  if (!startDate) return undefined;
  return startDate.includes("T") ? startDate : `${startDate}T00:00:00`;
}

function buildEventOffer(event, url, startDate) {
  const price = offerPrice(event);
  if (price == null) return undefined;
  const offer = {
    "@type": "Offer",
    price,
    priceCurrency: "USD",
    availability: isSoldOut(event)
      ? "https://schema.org/SoldOut"
      : "https://schema.org/InStock",
    url,
  };
  const validFrom = offerValidFrom(event, startDate);
  if (validFrom) offer.validFrom = validFrom;
  return offer;
}

/* ---------- Event ---------- */

export function eventStatusKey(event) {
  const status = clean(event.status).toLowerCase();
  if (status === "canceled" || status === "cancelled") return "cancelled";
  if (status === "delayed" || status === "postponed") return "postponed";
  return "scheduled";
}

const SCHEMA_STATUS = {
  scheduled: "https://schema.org/EventScheduled",
  cancelled: "https://schema.org/EventCancelled",
  postponed: "https://schema.org/EventPostponed",
};

export function buildEventJsonLd(event) {
  const url = eventPageUrl(event);
  const startDate = schemaDateTime(event.date, event.time);
  const title = clean(event.title) || "Car Meet";
  const host = clean(event.host);
  const item = {
    "@type": "Event",
    name: title,
    description: eventDescription(event),
    url,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: SCHEMA_STATUS[eventStatusKey(event)],
    location: eventPlace(event),
    organizer: {
      "@type": "Organization",
      name: host || clean(event.location) || title,
      url,
    },
    performer: {
      "@type": "PerformingGroup",
      name: host || title,
    },
  };
  const offer = buildEventOffer(event, url, startDate);
  if (offer) item.offers = offer;
  if (startDate) {
    item.startDate = startDate;
    const startClock = parseClock(event.time);
    const endClock =
      parseEndClockFromText(event.time) ||
      parseEndClockFromText(`${event.title || ""} ${event.description || ""}`);
    if (endClock && (!startClock || endClock > startClock))
      item.endDate = `${event.date}T${endClock}:00`;
    else if (!startClock) item.endDate = event.date;
  }
  if (event.photo_url) item.image = [event.photo_url];
  return item;
}
