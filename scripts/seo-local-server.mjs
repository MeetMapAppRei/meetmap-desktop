/** Serve the production build with the same middleware and SEO handlers Vercel runs. */
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import middleware from "../middleware.js";
import carMeets from "../api/car-meets.js";
import eventPage from "../api/event-page.js";
import sitemap from "../api/sitemap.xml.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {}

const handlers = {
  "/api/car-meets": carMeets,
  "/api/event-page": eventPage,
  "/api/sitemap.xml": sitemap,
};
const rewrites = [
  [/^\/sitemap\.xml$/, () => "/api/sitemap.xml"],
  [/^\/find-car-meets-near-me\/?$/, () => "/api/car-meets?near=1"],
  [/^\/car-meets\/([^/]+)\/?$/, (m) => `/api/car-meets?slug=${m[1]}`],
  [/^\/car-meets-in-([^/]+)\/?$/, (m) => `/api/car-meets?city=${m[1]}`],
];
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json",
  ".txt": "text/plain",
};

const port = Number(process.env.PORT || 3000);

http
  .createServer(async (req, res) => {
    try {
      let url = new URL(req.url, `http://localhost:${port}`);
      const routed = middleware(new Request(url)).headers.get("x-middleware-rewrite");
      if (routed) url = new URL(routed);
      for (const [pattern, target] of rewrites) {
        const match = url.pathname.match(pattern);
        if (match) url = new URL(target(match), url);
      }
      const handler = handlers[url.pathname];
      if (handler) {
        req.url = url.pathname + url.search;
        req.query = Object.fromEntries(url.searchParams);
        return await handler(req, res);
      }
      const file = path.join(dist, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
      if (!file.startsWith(dist + path.sep)) throw Object.assign(new Error(), { code: "ENOENT" });
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) {
      const missing = ["ENOENT", "EISDIR"].includes(error.code);
      if (!missing) console.error(error);
      res.writeHead(missing ? 404 : 500, { "Content-Type": "text/plain" });
      res.end(missing ? "Not found" : "Server error");
    }
  })
  .listen(port, () => console.log(`SEO server running at http://localhost:${port}`));
