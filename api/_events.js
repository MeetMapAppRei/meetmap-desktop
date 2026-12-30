/** Public event reads shared by the SEO pages and sitemap.xml. */
import { createClient } from "@supabase/supabase-js";
import { todayKeyPacific } from "../src/lib/eventPromotion.mjs";

const EVENT_COLUMNS =
  "id, title, type, date, time, location, city, address, host, description, tags, photo_url, featured, featured_from, featured_until, moderation_status, lat, lng, created_at";
const PAGE_SIZE = 1000;
const MAX_ROWS = 5000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isEventId(value) {
  return UUID_RE.test(String(value || ""));
}

export function isPublicEvent(row) {
  return Boolean(row) && (!row.moderation_status || row.moderation_status === "active");
}

export function isPastEvent(row, today = todayKeyPacific()) {
  return String(row?.date || "").slice(0, 10) < today;
}

function client() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase credentials are not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

function withStatus(row, status) {
  return {
    ...row,
    date: String(row.date || "").slice(0, 10),
    status: String(status?.status || "active").toLowerCase(),
    status_note: status?.status_note || "",
  };
}

async function readAll(buildQuery) {
  const rows = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message || "Supabase query failed");
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

const supabaseSource = {
  async listUpcoming(today) {
    const supabase = client();
    const [rows, statuses] = await Promise.all([
      readAll(() =>
        supabase
          .from("events")
          .select(EVENT_COLUMNS)
          .gte("date", today)
          .order("date", { ascending: true })
          .order("id", { ascending: true }),
      ),
      readAll(() =>
        supabase
          .from("event_statuses")
          .select("event_id, status, status_note")
          .neq("status", "active")
          .order("event_id", { ascending: true }),
      ),
    ]);
    const byId = new Map(statuses.map((s) => [s.event_id, s]));
    return rows.map((row) => withStatus(row, byId.get(row.id)));
  },

  async getById(id) {
    const supabase = client();
    const [event, status] = await Promise.all([
      supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle(),
      supabase
        .from("event_statuses")
        .select("event_id, status, status_note")
        .eq("event_id", id)
        .maybeSingle(),
    ]);
    const error = event.error || status.error;
    if (error) throw new Error(error.message || "Supabase query failed");
    return event.data ? withStatus(event.data, status.data) : null;
  },
};

let source = supabaseSource;

/** Swap the data source in tests. Pass nothing to restore Supabase. */
export function setEventSource(next) {
  source = next || supabaseSource;
}

/** Upcoming public events. Throws when the data cannot be loaded. */
export async function fetchUpcomingEvents(today = todayKeyPacific()) {
  const rows = await source.listUpcoming(today);
  return rows.filter(
    (row) => isPublicEvent(row) && row.date && !isPastEvent(row, today),
  );
}

/** One public event, or null when it does not exist. Throws on load failure. */
export async function fetchPublicEvent(id) {
  if (!isEventId(id)) return null;
  const row = await source.getById(String(id).toLowerCase());
  return isPublicEvent(row) ? row : null;
}
