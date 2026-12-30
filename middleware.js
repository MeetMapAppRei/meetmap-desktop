import { next, rewrite } from "@vercel/functions";

// Vercel serves the static index.html for "/" before rewrites run, so event
// and filter query strings are routed to the server handler here.
export const config = { matcher: "/" };

const SERVER_PARAMS = ["event", "q", "city", "near"];

export default function middleware(request) {
  const url = new URL(request.url);
  if (url.pathname !== "/" || !SERVER_PARAMS.some((key) => url.searchParams.has(key)))
    return next();
  url.pathname = "/api/event-page";
  return rewrite(url);
}
