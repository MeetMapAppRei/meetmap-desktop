/** Keep the server-rendered head tags in step with the open event. */

const HOME_URL = "https://www.findcarmeets.com/";
const HOME_TITLE = "Meet Map — Find Car Meets Near You";
const HOME_DESCRIPTION =
  "Find car meets near you. Discover local car meets, car shows, cruises, and track days across the U.S. on Meet Map.";

const serverEventId =
  typeof document === "undefined"
    ? ""
    : document.querySelector('meta[name="seo-event-id"]')?.content || "";
const serverTitle = serverEventId ? document.title : "";
const serverDescription = serverEventId
  ? document.querySelector('meta[name="description"]')?.content || ""
  : "";

function setDescription(value) {
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", value);
}

function setCanonical(href) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Only pages served for an event link are managed here. Filtered map views
 * keep the noindex tags the server sent.
 */
export function syncEventHead(event) {
  if (!serverEventId) return;
  if (!event?.id) {
    document.title = HOME_TITLE;
    setDescription(HOME_DESCRIPTION);
    setCanonical(HOME_URL);
    return;
  }
  const same = event.id === serverEventId;
  const city = String(event.city || "").trim();
  document.title = same
    ? serverTitle
    : `${event.title || "Car Meet"}${city ? ` in ${city}` : ""} | FindCarMeets`;
  setDescription(same ? serverDescription : HOME_DESCRIPTION);
  setCanonical(`${HOME_URL}?event=${encodeURIComponent(event.id)}`);
}
