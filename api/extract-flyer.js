import { refineExtractedEvent } from "../src/lib/eventDisplay.mjs";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb",
    },
  },
};

function buildFlyerPrompt(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const year = now.getUTCFullYear();
  return `Extract car meet event info from this flyer. Return ONLY a JSON object with these fields (no markdown, no explanation):
{
  "title": "event name",
  "type": "meet|car show|track day|cruise",
  "date": "YYYY-MM-DD",
  "time": "HH:MM",
  "location": "venue/spot name",
  "address": "full street address if visible",
  "city": "City, ST",
  "host": "organizer name",
  "description": "any details about the event",
  "tags": "comma separated tags like JDM, All Makes, etc"
}
If a field is not found, use empty string. Today is ${today}. The current year is ${year}. Last year is ${year - 1}. For date, convert to YYYY-MM-DD. If the flyer shows a month and day but no four-digit year, use the next future occurrence of that month and day, which is ${year} unless that month and day has already passed this year. Never output ${year - 1} unless the digits ${year - 1} are printed on the flyer. For time use 24hr format. Type rules: use "track day" for drag racing, eighth-mile, autocross, and open track. Use "cruise" for cruise nights and cruise-ins. Use "car show" for car shows. Use "meet" for cars and coffee and other meets. Tags are short separate phrases. Never glue the city, state, or event type into one tag.`;
}

const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6";

const norm = (value) =>
  String(value ?? "")
    .replace(/\u2013|\u2014/g, "-") // en/em dash
    .replace(/\s+/g, " ")
    .trim();

function normalizeAnthropicModelId(model) {
  const m = norm(model);
  if (!m) return "";
  const lower = m.toLowerCase();

  // Sonnet 4 (and dated variants) were retired — map them to Sonnet 4.6.
  if (
    lower === "claude-sonnet-4" ||
    lower.startsWith("claude-sonnet-4-") ||
    lower === "sonnet-4" ||
    lower.startsWith("sonnet-4-")
  ) {
    return DEFAULT_ANTHROPIC_MODEL;
  }

  return m;
}

function pickAnthropicModel() {
  const fromEnv = norm(
    process.env.ANTHROPIC_FLYER_MODEL || process.env.ANTHROPIC_MODEL,
  );
  return normalizeAnthropicModelId(fromEnv) || DEFAULT_ANTHROPIC_MODEL;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Flyers often omit the year. If the model stamps last year, roll to the next future occurrence. */
export function preferUpcomingDate(iso, now = new Date()) {
  const raw = String(iso || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return raw;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const extracted = new Date(Date.UTC(year, month - 1, day));
  const canonical = `${match[1]}-${match[2]}-${match[3]}`;
  if (
    extracted.getUTCFullYear() !== year ||
    extracted.getUTCMonth() !== month - 1 ||
    extracted.getUTCDate() !== day
  ) {
    return raw;
  }
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  if (extracted.getTime() >= todayUtc) return canonical;
  const currentYear = now.getUTCFullYear();
  if (year !== currentYear - 1) return canonical;
  let nextYear = currentYear;
  let nextUtc = Date.UTC(nextYear, month - 1, day);
  if (nextUtc < todayUtc) {
    nextYear += 1;
    nextUtc = Date.UTC(nextYear, month - 1, day);
  }
  const daysAhead = (nextUtc - todayUtc) / 86400000;
  if (daysAhead > 370) return canonical;
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${nextYear}-${mm}-${dd}`;
}

function normalizeExtracted(extracted) {
  if (!extracted || typeof extracted !== "object") return extracted;
  const refined = refineExtractedEvent({
    ...extracted,
    date: preferUpcomingDate(extracted.date),
  });
  if (!refined || typeof refined !== "object") return refined;
  const tags = Array.isArray(refined.tags)
    ? refined.tags
        .map((tag) => String(tag || "").trim())
        .filter(Boolean)
        .join(", ")
    : String(refined.tags || "");
  return { ...refined, tags };
}

function guessMediaTypeFromUrl(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes(".png")) return "image/png";
  if (u.includes(".webp")) return "image/webp";
  if (u.includes(".gif")) return "image/gif";
  return "image/jpeg";
}

function sniffImageMediaType(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function resolveImageMediaType(declared, buf) {
  const sniffed = sniffImageMediaType(buf);
  const declaredClean =
    typeof declared === "string" && declared.startsWith("image/") ? declared : null;
  const resolved = sniffed || declaredClean || "image/jpeg";
  return { resolved, declared: declaredClean, sniffed };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST")
    return res.status(405).json({ error: "Method not allowed" });

  try {
    const {
      imageUrl,
      sourceUrl,
      imageBase64,
      mediaType: mediaTypeInput,
    } = req.body || {};
    if (!imageUrl && !imageBase64)
      return res.status(400).json({ error: "Missing imageUrl or imageBase64" });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey)
      return res.status(500).json({ error: "API key not configured" });

    const model = pickAnthropicModel();

    // If the client already uploaded the image bytes, use that directly.
    if (imageBase64) {
      const declared =
        typeof mediaTypeInput === "string" &&
        mediaTypeInput.startsWith("image/")
          ? mediaTypeInput
          : guessMediaTypeFromUrl(imageUrl);
      const imgBuf = Buffer.from(String(imageBase64), "base64");
      const { resolved: mt } = resolveImageMediaType(declared, imgBuf);

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: AbortSignal.timeout(55000),
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: mt || "image/jpeg",
                    data: String(imageBase64),
                  },
                },
                { type: "text", text: buildFlyerPrompt() },
              ],
            },
          ],
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        console.error("Anthropic error:", data);
        const err =
          data?.error?.message ||
          data?.message ||
          (typeof data?.error === "string" ? data.error : null) ||
          JSON.stringify(data);
        return res
          .status(response.status)
          .json({ error: err, status: response.status });
      }

      const text = data.content?.[0]?.text || "";
      const clean = text.replace(/```json|```/g, "").trim();
      const extracted = normalizeExtracted(JSON.parse(clean));
      return res.status(200).json({ extracted });
    }

    const referer =
      typeof sourceUrl === "string" && sourceUrl
        ? sourceUrl
        : "https://www.instagram.com/";
    const origin =
      typeof sourceUrl === "string" && sourceUrl
        ? (() => {
            try {
              return new URL(sourceUrl).origin;
            } catch {}
            return "https://www.instagram.com";
          })()
        : "https://www.instagram.com";

    const commonHeaders = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Referer: referer,
      Origin: origin,
    };

    const candidates = [];
    const pushCandidate = (v) => {
      if (!v || typeof v !== "string") return;
      candidates.push(v);
    };
    try {
      const u = new URL(imageUrl);
      pushCandidate(u.toString());

      const noQuery = new URL(u.toString());
      noQuery.search = "";
      pushCandidate(noQuery.toString());

      const keepSig = new URL(u.toString());
      for (const [k] of keepSig.searchParams.entries()) {
        if (k !== "oh" && k !== "oe") keepSig.searchParams.delete(k);
      }
      pushCandidate(keepSig.toString());

      const rmStp = new URL(u.toString());
      rmStp.searchParams.delete("stp");
      pushCandidate(rmStp.toString());

      const upscale = u.pathname.replace(/\/s\d+x\d+\//i, "/s1080x1080/");
      if (upscale !== u.pathname) {
        const up = new URL(u.toString());
        up.pathname = upscale;
        pushCandidate(up.toString());
      }
    } catch {
      pushCandidate(imageUrl);
    }

    const uniqueCandidates = [];
    for (const c of candidates) {
      if (!uniqueCandidates.includes(c)) uniqueCandidates.push(c);
    }

    let imgRes = null;
    let lastRes = null;
    for (const candidateUrl of uniqueCandidates) {
      try {
        let resTry = await fetch(candidateUrl, {
          headers: commonHeaders,
          redirect: "follow",
          cache: "no-store",
        });

        if (!resTry.ok && (resTry.status === 403 || resTry.status === 429)) {
          resTry = await fetch(candidateUrl, {
            headers: {
              ...commonHeaders,
              Referer: "https://www.instagram.com/",
            },
            redirect: "follow",
            cache: "no-store",
          });
        }

        lastRes = resTry;
        if (resTry.ok) {
          imgRes = resTry;
          break;
        }
      } catch {
        lastRes = null;
      }
    }

    // Prefer base64 (we already fetched the image), but when Instagram blocks
    // the server-side fetch (403/429) we fall back to passing the URL
    // directly to Claude.
    let imageBlock = { type: "image", source: { type: "url", url: imageUrl } };

    if (imgRes && imgRes.ok) {
      const arrayBuffer = await imgRes.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");

      const contentTypeRaw = imgRes.headers.get("content-type") || "image/jpeg";
      const contentType = contentTypeRaw.split(";")[0].trim();
      const declared = contentType.startsWith("image/")
        ? contentType
        : "image/jpeg";
      const imgBuf = Buffer.from(arrayBuffer);
      const { resolved: mediaType } = resolveImageMediaType(declared, imgBuf);

      imageBlock = {
        type: "image",
        source: { type: "base64", media_type: mediaType, data: base64 },
      };
    } else {
      try {
        const contentType = lastRes?.headers?.get("content-type") || "";
        let snippet = null;
        if (
          contentType.includes("text") ||
          contentType.includes("json") ||
          contentType.includes("html")
        ) {
          snippet = lastRes ? (await lastRes.text()).slice(0, 120) : null;
        }
      } catch {}
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(55000),
      body: JSON.stringify({
        model,
        max_tokens: 1000,
        messages: [
          {
            role: "user",
            content: [imageBlock, { type: "text", text: buildFlyerPrompt() }],
          },
        ],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      console.error("Anthropic error:", data);
      const err =
        data?.error?.message ||
        data?.message ||
        (typeof data?.error === "string" ? data.error : null) ||
        JSON.stringify(data);
      return res
        .status(response.status)
        .json({ error: err, status: response.status });
    }

    const text = data.content?.[0]?.text || "";
    const clean = text.replace(/```json|```/g, "").trim();
    const extracted = normalizeExtracted(JSON.parse(clean));

    res.status(200).json({ extracted });
  } catch (e) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") {
      console.error("extract-flyer timeout:", e);
      return res
        .status(503)
        .json({ error: "Flyer reading timed out. Try again." });
    }
    console.error("extract-flyer error:", e);
    res.status(500).json({ error: e.message || "Failed to extract flyer" });
  }
}
