import { consumeUpcomingEventsPrefetch } from "./upcomingEventsBootstrap";
import { createClient } from "@supabase/supabase-js";
import { compressImageForUpload } from "./compressImageForUpload";
import { apiUrl, apiUrlCandidates } from "./apiOrigin";
import { eventsLikelyDuplicatePair } from "./eventDedupe";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Public reads skip the logged-in session lock. The first open of the day
// otherwise waits on an expired access-token refresh before the map query runs.
const supabaseRead = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: "meetmap-public-read",
  },
});

export const signUp = (email, password, username) =>
  supabase.auth.signUp({ email, password, options: { data: { username } } });

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password });

export const signOut = () => supabase.auth.signOut();

const normalizeStatus = (value) => {
  const v = String(value || "").toLowerCase();
  return ["active", "moved", "delayed", "canceled"].includes(v) ? v : "active";
};

const ALLOWED_EVENT_TYPES = ["meet", "car show", "track day", "cruise"];

function normalizeEventType(raw, fallback = "meet") {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (ALLOWED_EVENT_TYPES.includes(cleaned)) return cleaned;
  if (
    cleaned.includes("track") ||
    cleaned.includes("drag") ||
    cleaned.includes("race")
  ) {
    return "track day";
  }
  if (cleaned.includes("cruise")) return "cruise";
  if (cleaned.includes("show")) return "car show";
  if (cleaned.includes("meet")) return "meet";
  const fb = String(fallback ?? "meet")
    .trim()
    .toLowerCase();
  return ALLOWED_EVENT_TYPES.includes(fb) ? fb : "meet";
}

const DUPLICATE_EVENT_MESSAGE =
  "An event at the same place on this date already exists.";

const mapCreateEventError = (error) => {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  const details = String(error?.details || "");
  if (
    code === "23505" ||
    /events_title_date_city_unique/i.test(message) ||
    /events_title_date_city_unique/i.test(details)
  ) {
    return new Error(DUPLICATE_EVENT_MESSAGE);
  }
  return error;
};

const fetchEventStatusMap = async (eventIds) => {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return {};
  const { data, error } = await supabaseRead
    .from("event_statuses")
    .select("event_id, status, status_note")
    .in("event_id", eventIds);
  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    map[row.event_id] = {
      status: normalizeStatus(row.status),
      status_note: row.status_note || "",
    };
  }
  return map;
};

const upsertEventStatus = async (
  eventId,
  status = "active",
  statusNote = "",
) => {
  if (!eventId) return;
  const { error } = await supabase.from("event_statuses").upsert(
    [
      {
        event_id: eventId,
        status: normalizeStatus(status),
        status_note: statusNote || null,
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: "event_id" },
  );
  if (error) throw error;
};

const fetchLatestEventUpdateMap = async (eventIds) => {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return {};
  const { data, error } = await supabaseRead
    .from("event_updates")
    .select("id, event_id, message, created_at")
    .in("event_id", eventIds)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    if (!map[row.event_id]) {
      map[row.event_id] = {
        latest_update_id: row.id,
        latest_update_message: row.message || "",
        latest_update_created_at: row.created_at || "",
      };
    }
  }
  return map;
};

const fetchEventRsvpStatsMap = async (eventIds) => {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return {};
  const { data, error } = await supabase
    .from("event_rsvps")
    .select("event_id, status")
    .in("event_id", eventIds);
  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    if (!map[row.event_id])
      map[row.event_id] = { interested_count: 0, going_count: 0 };
    if (row.status === "going") map[row.event_id].going_count += 1;
    if (row.status === "interested") map[row.event_id].interested_count += 1;
  }
  return map;
};

const fetchProfilesByIds = async (userIds) => {
  const ids = Array.from(new Set((userIds || []).filter(Boolean)));
  if (!ids.length) return {};
  const { data, error } = await supabaseRead
    .from("profiles")
    .select("id, username, avatar_url")
    .in("id", ids);
  if (error) throw error;
  return Object.fromEntries(
    (data || []).map((profile) => [profile.id, profile]),
  );
};

export const fetchEventStatuses = async (eventIds) => {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return {};
  const { data, error } = await supabase
    .from("event_statuses")
    .select("event_id, status, status_note, updated_at")
    .in("event_id", eventIds);
  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    map[row.event_id] = {
      status: normalizeStatus(row.status),
      status_note: row.status_note || "",
      updated_at: row.updated_at || "",
    };
  }
  return map;
};

export const fetchLatestEventUpdates = async (eventIds) => {
  return fetchLatestEventUpdateMap(eventIds);
};

export const createEventUpdate = async (eventId, userId, message) => {
  if (!eventId || !userId || !String(message || "").trim())
    throw new Error("Missing event update data");
  const { data, error } = await supabase
    .from("event_updates")
    .insert([
      {
        event_id: eventId,
        user_id: userId,
        message: String(message).trim(),
      },
    ])
    .select("id, event_id, message, created_at")
    .single();
  if (error) throw error;
  return data;
};

const EVENT_LIST_SELECT =
  "id, user_id, title, type, date, time, location, city, address, lat, lng, tags, host, photo_url, featured, featured_from, featured_until, created_at, moderation_status";

const mapListRows = (rows) =>
  rows.map((e) => ({
    ...e,
    profiles: e.profiles || null,
    status: e.status || "active",
    status_note: e.status_note || "",
    latest_update_id: e.latest_update_id || "",
    latest_update_message: e.latest_update_message || "",
    latest_update_created_at: e.latest_update_created_at || "",
    interested_count: e.interested_count || 0,
    going_count: e.going_count || e.event_attendees?.[0]?.count || 0,
  }));

const isDefaultUpcomingQuery = (filters) =>
  !filters.showPast &&
  (!filters.type || filters.type === "all") &&
  !filters.search;

export const fetchEvents = async (filters = {}, onRows) => {
  let prefetchedRows = null;
  if (isDefaultUpcomingQuery(filters)) {
    const pending = consumeUpcomingEventsPrefetch();
    if (pending) prefetchedRows = await pending;
  }

  let query = supabaseRead
    .from("events")
    .select(`${EVENT_LIST_SELECT}, event_attendees(count)`)
    .order("date", { ascending: true });
  if (filters.type && filters.type !== "all")
    query = query.eq("type", filters.type);
  if (filters.search)
    query = query.or(
      `title.ilike.%${filters.search}%,city.ilike.%${filters.search}%`,
    );
  // Hide past events by default unless showPast is true
  if (!filters.showPast) {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    query = query.gte("date", todayKey);
  }

  let rows;
  if (Array.isArray(prefetchedRows)) {
    rows = prefetchedRows;
  } else {
    const { data, error } = await query;
    if (error) throw error;
    rows = data || [];
  }
  if (typeof onRows === "function") onRows(mapListRows(rows));
  return enrichEventRows(rows);
};

const safeLookup = async (fn) => {
  try {
    return await fn();
  } catch {
    return {};
  }
};

const enrichEventRows = async (rows) => {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const ids = rows.map((e) => e.id);
  const [profileMap, statusMap, updateMap] = await Promise.all([
    safeLookup(() => fetchProfilesByIds(rows.map((e) => e.user_id))),
    safeLookup(() => fetchEventStatusMap(ids)),
    safeLookup(() => fetchLatestEventUpdateMap(ids)),
  ]);
  return rows.map((e) => ({
    ...e,
    profiles: profileMap[e.user_id] || e.profiles || null,
    status: statusMap[e.id]?.status || "active",
    status_note: statusMap[e.id]?.status_note || "",
    latest_update_id: updateMap[e.id]?.latest_update_id || "",
    latest_update_message: updateMap[e.id]?.latest_update_message || "",
    latest_update_created_at: updateMap[e.id]?.latest_update_created_at || "",
    interested_count: 0,
    going_count: e.event_attendees?.[0]?.count || 0,
  }));
};

export const fetchEventById = async (eventId) => {
  const id = String(eventId || "").trim();
  if (!id) return null;
  const { data, error } = await supabaseRead
    .from("events")
    .select("*, event_attendees(count)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [enriched] = await enrichEventRows([data]);
  return enriched || null;
};

export const fetchEventScheduleByIds = async (eventIds) => {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return {};
  const ids = eventIds.filter(Boolean);
  if (!ids.length) return {};
  const { data, error } = await supabase
    .from("events")
    .select("id, date, time, title")
    .in("id", ids);
  if (error) throw error;
  const map = {};
  for (const row of data || []) map[row.id] = row;
  return map;
};

export const createEvent = async (eventData, userId) => {
  const dateKey = String(eventData?.date || "").slice(0, 10);
  if (dateKey) {
    const { data: sameDay } = await supabase
      .from("events")
      .select("id,title,date,city,address,location,lat,lng,photo_url")
      .eq("date", dateKey)
      .limit(500);
    if (
      (sameDay || []).some((row) => eventsLikelyDuplicatePair(row, eventData))
    ) {
      throw new Error(DUPLICATE_EVENT_MESSAGE);
    }
  }

  const { data, error } = await supabase
    .from("events")
    .insert([
      {
        ...eventData,
        type: normalizeEventType(eventData?.type),
        user_id: userId,
        featured: false,
        featured_from: null,
        featured_until: null,
      },
    ])
    .select(
      "id, user_id, title, type, date, time, location, city, address, lat, lng, description, tags, host, photo_url, featured, featured_from, featured_until, created_at, event_attendees(count)",
    )
    .single();
  if (error) throw mapCreateEventError(error);
  const status = normalizeStatus(eventData?.status);
  const statusNote = eventData?.status_note || "";
  try {
    await upsertEventStatus(data.id, status, statusNote);
  } catch {}
  return {
    ...data,
    status,
    status_note: statusNote,
    latest_update_id: "",
    latest_update_message: "",
    latest_update_created_at: "",
    interested_count: 0,
    going_count: 0,
  };
};

export const updateEvent = async (eventId, updates) => {
  const { status, status_note, ...eventUpdates } = updates || {};
  delete eventUpdates.featured;
  delete eventUpdates.featured_from;
  delete eventUpdates.featured_until;
  if (Object.prototype.hasOwnProperty.call(eventUpdates, "type")) {
    eventUpdates.type = normalizeEventType(eventUpdates.type);
  }
  const { data, error } = await supabase
    .from("events")
    .update(eventUpdates)
    .eq("id", eventId)
    .select(
      "id, user_id, title, type, date, time, location, city, address, lat, lng, description, tags, host, photo_url, featured, featured_from, featured_until, created_at, event_attendees(count)",
    )
    .single();
  if (error) throw error;
  let finalStatus = normalizeStatus(status);
  let finalStatusNote = status_note || "";
  if (status !== undefined || status_note !== undefined) {
    try {
      await upsertEventStatus(eventId, finalStatus, finalStatusNote);
    } catch {}
  } else {
    try {
      const statusMap = await fetchEventStatusMap([eventId]);
      finalStatus = statusMap[eventId]?.status || "active";
      finalStatusNote = statusMap[eventId]?.status_note || "";
    } catch {
      finalStatus = "active";
      finalStatusNote = "";
    }
  }
  let latest = {
    latest_update_id: "",
    latest_update_message: "",
    latest_update_created_at: "",
  };
  try {
    const updateMap = await fetchLatestEventUpdateMap([eventId]);
    latest = updateMap[eventId] || latest;
  } catch {}
  let rsvpStats = { interested_count: 0, going_count: 0 };
  try {
    const rsvpMap = await fetchEventRsvpStatsMap([eventId]);
    rsvpStats = rsvpMap[eventId] || rsvpStats;
  } catch {
    rsvpStats = {
      interested_count: 0,
      going_count: data.event_attendees?.[0]?.count || 0,
    };
  }
  return {
    ...data,
    status: finalStatus,
    status_note: finalStatusNote,
    ...latest,
    ...rsvpStats,
  };
};

const ENGAGEMENT_KINDS = new Set(["open", "directions"]);

/** One open or direction tap per browser session. Fails quietly if the table is not created yet. */
export async function recordEventEngagement(eventId, kind) {
  const id = String(eventId || "").trim();
  if (!id || !ENGAGEMENT_KINDS.has(kind)) return;
  const key = `mm-eng:${kind}:${id}`;
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    /* private mode */
  }
  const { error } = await supabase.from("event_engagement").insert([{ event_id: id, kind }]);
  if (error) return;
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
}

/** Counts for the account that posted the event. Null when the table is missing or the viewer is not the owner. */
export async function fetchOwnerEventEngagement(eventId) {
  const id = String(eventId || "").trim();
  if (!id) return null;
  const countKind = async (kind) => {
    const { count, error } = await supabase
      .from("event_engagement")
      .select("id", { count: "exact", head: true })
      .eq("event_id", id)
      .eq("kind", kind);
    if (error) throw error;
    return count || 0;
  };
  try {
    const [opens, directions] = await Promise.all([countKind("open"), countKind("directions")]);
    return { opens, directions };
  } catch {
    return null;
  }
}

// ═══ FLYER IMPORTS (approval queue) ═══════════════════════
export const fetchFlyerImports = async (userId, status = "pending") => {
  const { data, error } = await supabase
    .from("flyer_imports")
    .select(
      "id, user_id, source_url, image_url, status, extracted, title, type, date, time, location, city, address, host, description, tags, created_at",
    )
    .eq("user_id", userId)
    .eq("status", status)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
};

export const createFlyerImport = async ({
  userId,
  sourceUrl,
  imageUrl,
  extracted,
}) => {
  // IMPORTANT: Instagram can return slightly different image URLs (poster/thumbnails)
  // for the same reel. So dedupe must be based on sourceUrl only.
  const { data: existing, error: existingErr } = await supabase
    .from("flyer_imports")
    .select("*")
    .eq("user_id", userId)
    .eq("source_url", sourceUrl)
    .eq("status", "pending")
    .maybeSingle();

  if (existingErr) throw existingErr;
  if (existing) return existing;

  const tagsArray =
    extracted?.tags && Array.isArray(extracted.tags)
      ? extracted.tags
      : extracted?.tags || [];
  const payload = {
    user_id: userId,
    source_url: sourceUrl,
    image_url: imageUrl,
    extracted: extracted || {},
    title: extracted?.title || null,
    type: extracted?.type || null,
    date: extracted?.date || null,
    time: extracted?.time || null,
    location: extracted?.location || null,
    city: extracted?.city || null,
    address: extracted?.address || null,
    host: extracted?.host || null,
    description: extracted?.description || null,
    tags:
      typeof tagsArray === "string"
        ? tagsArray
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : tagsArray,
  };
  const { data, error } = await supabase
    .from("flyer_imports")
    .insert([payload])
    .select("*")
    .single();
  if (error) throw error;
  return data;
};

export const updateFlyerImportStatus = async (importId, status) => {
  const { data, error } = await supabase
    .from("flyer_imports")
    .update({ status })
    .eq("id", importId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
};

export const updateFlyerImport = async (importId, updates) => {
  const { data, error } = await supabase
    .from("flyer_imports")
    .update(updates)
    .eq("id", importId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
};

export const fetchDailyFlyerImportReview = async (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const start = `${yyyy}-${mm}-${dd}T00:00:00.000`;
  const endDate = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
  endDate.setDate(endDate.getDate() + 1);
  const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(
    endDate.getDate(),
  ).padStart(2, "0")}T00:00:00.000`;

  const { data: runs, error: runsError } = await supabase
    .from("flyer_import_runs")
    .select("*")
    .gte("started_at", start)
    .lt("started_at", end)
    .order("started_at", { ascending: false });

  if (runsError) throw runsError;
  const runIds = (runs || []).map((r) => r.id).filter(Boolean);
  if (!runIds.length) return { runs: [], candidates: [] };

  const { data: candidates, error: candidatesError } = await supabase
    .from("flyer_import_candidates")
    .select(
      "*, events(id, title, date, city, address, location, photo_url, created_at)",
    )
    .in("run_id", runIds)
    .order("created_at", { ascending: false });

  if (candidatesError) throw candidatesError;
  return { runs: runs || [], candidates: candidates || [] };
};

function useR2Storage() {
  const v = import.meta.env.VITE_USE_R2_STORAGE;
  if (v === true) return true;
  const s = String(v ?? "")
    .trim()
    .toLowerCase();
  return s === "true" || s === "1" || s === "yes";
}

async function uploadImageViaR2Presign(file, body) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error("Sign in to upload photos");

  const presignUrls = apiUrlCandidates("/api/storage-presign");
  let json = {};
  let lastPresignErr = null;
  for (const url of presignUrls) {
    try {
      const pres = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const j = await pres.json().catch(() => ({}));
      if (pres.ok && j?.uploadUrl && j?.publicUrl && j?.key) {
        json = j;
        break;
      }
      lastPresignErr = new Error(j.error || `Presign failed (${pres.status})`);
    } catch (e) {
      lastPresignErr = e;
    }
  }
  if (!json?.uploadUrl) {
    throw (
      lastPresignErr || new Error("Could not reach upload service. Try again.")
    );
  }
  const { uploadUrl, publicUrl, key } = json;
  if (!uploadUrl || !publicUrl || !key)
    throw new Error("Invalid presign response");

  try {
    const put = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: {
        "Content-Type": file.type || "application/octet-stream",
      },
    });
    if (!put.ok) {
      const t = await put.text().catch(() => "");
      throw new Error(`Upload failed (${put.status}) ${t.slice(0, 120)}`);
    }
  } catch (err) {
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const result = String(reader.result || "");
          const comma = result.indexOf(",");
          resolve(comma >= 0 ? result.slice(comma + 1) : "");
        } catch (e) {
          reject(e);
        }
      };
      reader.onerror = () =>
        reject(new Error("Failed to read image for upload"));
      reader.onabort = () => reject(new Error("Image read was aborted"));
      reader.readAsDataURL(file);
    });
    const relayPayload = JSON.stringify({
      key,
      contentType: file.type || "application/octet-stream",
      base64Data,
    });
    const relayUrls = apiUrlCandidates("/api/storage-upload");
    let lastRelayErr = err;
    for (const relayUrl of relayUrls) {
      try {
        const relay = await fetch(relayUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: relayPayload,
        });
        const relayJson = await relay.json().catch(() => ({}));
        if (relay.ok) {
          return publicUrl;
        }
        lastRelayErr = new Error(
          relayJson.error || `Upload relay failed (${relay.status})`,
        );
      } catch (e) {
        lastRelayErr = e;
      }
    }
    throw lastRelayErr instanceof Error
      ? lastRelayErr
      : new Error(String(lastRelayErr));
  }
  return publicUrl;
}

export const uploadEventPhoto = async (file, eventId) => {
  const ready = await compressImageForUpload(file);
  const ext = (ready.name.split(".").pop() || "jpg").toLowerCase();
  const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
  const contentType =
    ready.type || `image/${safeExt === "jpg" ? "jpeg" : safeExt}`;

  if (useR2Storage()) {
    return uploadImageViaR2Presign(ready, {
      folder: "events",
      eventId,
      fileExt: safeExt,
      contentType,
    });
  }

  const path = `events/${eventId}/${Date.now()}.${safeExt}`;
  const { error } = await supabase.storage
    .from("event-photos")
    .upload(path, ready, {
      contentType,
      upsert: false,
    });
  if (error) throw error;
  const { data } = supabase.storage.from("event-photos").getPublicUrl(path);
  return data.publicUrl;
};

export const uploadFlyerImportImage = async (file, userId) => {
  if (!file) throw new Error("Missing file");
  if (!userId) throw new Error("Missing userId");
  const ready = await compressImageForUpload(file);
  const ext = (ready.name.split(".").pop() || "jpg").toLowerCase();
  const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";

  const contentType =
    ready.type || `image/${safeExt === "jpg" ? "jpeg" : safeExt}`;
  if (useR2Storage()) {
    return uploadImageViaR2Presign(ready, {
      folder: "flyer-imports",
      userId,
      fileExt: safeExt,
      contentType,
    });
  }

  const path = `flyer-imports/${userId}/${Date.now()}.${safeExt}`;
  const { error } = await supabase.storage
    .from("event-photos")
    .upload(path, ready, {
      upsert: false,
      contentType,
    });
  if (error) throw error;
  const { data } = supabase.storage.from("event-photos").getPublicUrl(path);
  return data.publicUrl;
};

export const toggleAttendance = async (eventId, userId) => {
  const { data: existing } = await supabase
    .from("event_attendees")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .single();
  if (existing) {
    await supabase.from("event_attendees").delete().eq("id", existing.id);
    return false;
  }
  await supabase
    .from("event_attendees")
    .insert([{ event_id: eventId, user_id: userId }]);
  return true;
};

export const getAttendanceStatus = async (eventId, userId) => {
  const { data } = await supabase
    .from("event_attendees")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .single();
  return !!data;
};

export const getEventRsvpStatus = async (eventId, userId) => {
  if (!eventId || !userId) return null;
  try {
    const { data, error } = await supabase
      .from("event_rsvps")
      .select("status")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data?.status || null;
  } catch {
    const attending = await getAttendanceStatus(eventId, userId).catch(
      () => false,
    );
    return attending ? "going" : null;
  }
};

export const setEventRsvp = async (eventId, userId, status) => {
  if (!eventId || !userId) return null;
  if (!status) {
    try {
      const { error } = await supabase
        .from("event_rsvps")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", userId);
      if (error) throw error;
      return null;
    } catch {
      await supabase
        .from("event_attendees")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", userId);
      return null;
    }
  }

  if (!["interested", "going"].includes(status))
    throw new Error("Invalid RSVP status");

  try {
    const { error } = await supabase
      .from("event_rsvps")
      .upsert([{ event_id: eventId, user_id: userId, status }], {
        onConflict: "event_id,user_id",
      });
    if (error) throw error;
    return status;
  } catch {
    if (status === "going") {
      const attending = await getAttendanceStatus(eventId, userId).catch(
        () => false,
      );
      if (!attending)
        await supabase
          .from("event_attendees")
          .insert([{ event_id: eventId, user_id: userId }]);
      return "going";
    }
    return "interested";
  }
};

export const fetchEventRsvpStats = async (eventIds) => {
  try {
    return await fetchEventRsvpStatsMap(eventIds);
  } catch {
    return {};
  }
};

export const fetchComments = async (eventId) => {
  const { data, error } = await supabase
    .from("comments")
    .select("*, profiles(username, avatar_url)")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
};

export const postComment = async (eventId, userId, text) => {
  const { data, error } = await supabase
    .from("comments")
    .insert([{ event_id: eventId, user_id: userId, text }])
    .select("*, profiles(username, avatar_url)")
    .single();
  if (error) throw error;
  return data;
};

export const fetchSavedEventIds = async (userId) => {
  if (!userId) return [];
  const { data, error } = await supabase
    .from("saved_events")
    .select("event_id")
    .eq("user_id", userId);
  if (error) throw error;
  return (data || []).map((row) => row.event_id).filter(Boolean);
};

export const setSavedEventStatus = async (userId, eventId, shouldSave) => {
  if (!userId || !eventId) return;
  if (shouldSave) {
    const { error } = await supabase
      .from("saved_events")
      .upsert([{ user_id: userId, event_id: eventId }], {
        onConflict: "user_id,event_id",
        ignoreDuplicates: true,
      });
    if (error) throw error;
    return true;
  }
  const { error } = await supabase
    .from("saved_events")
    .delete()
    .eq("user_id", userId)
    .eq("event_id", eventId);
  if (error) throw error;
  return false;
};

export const upsertSavedEvents = async (userId, eventIds) => {
  if (!userId || !Array.isArray(eventIds) || eventIds.length === 0) return;
  const rows = eventIds
    .filter(Boolean)
    .map((eventId) => ({ user_id: userId, event_id: eventId }));
  if (rows.length === 0) return;
  const { error } = await supabase
    .from("saved_events")
    .upsert(rows, { onConflict: "user_id,event_id", ignoreDuplicates: true });
  if (error) throw error;
};

export const fetchNotificationPreferences = async (userId) => {
  if (!userId) return null;
  const { data, error } = await supabase
    .from("user_notification_preferences")
    .select(
      "user_id, reminders_enabled, event_updates_enabled, reminder_24h_enabled, reminder_2h_enabled, created_at, updated_at",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
};

export const upsertNotificationPreferences = async (userId, prefs = {}) => {
  if (!userId) return null;
  const existing = await fetchNotificationPreferences(userId);
  const current = {
    reminders_enabled: existing?.reminders_enabled !== false,
    event_updates_enabled: existing?.event_updates_enabled !== false,
    reminder_24h_enabled: existing?.reminder_24h_enabled !== false,
    reminder_2h_enabled: existing?.reminder_2h_enabled !== false,
  };
  const payload = {
    user_id: userId,
    reminders_enabled:
      typeof prefs.reminders_enabled === "boolean"
        ? prefs.reminders_enabled
        : current.reminders_enabled,
    event_updates_enabled:
      typeof prefs.event_updates_enabled === "boolean"
        ? prefs.event_updates_enabled
        : current.event_updates_enabled,
    reminder_24h_enabled:
      typeof prefs.reminder_24h_enabled === "boolean"
        ? prefs.reminder_24h_enabled
        : current.reminder_24h_enabled,
    reminder_2h_enabled:
      typeof prefs.reminder_2h_enabled === "boolean"
        ? prefs.reminder_2h_enabled
        : current.reminder_2h_enabled,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("user_notification_preferences")
    .upsert([payload], { onConflict: "user_id" })
    .select(
      "user_id, reminders_enabled, event_updates_enabled, reminder_24h_enabled, reminder_2h_enabled, created_at, updated_at",
    )
    .single();
  if (error) throw error;
  return data;
};

/** True when the signed-in account is a moderation admin. */
export async function fetchIsModerationAdmin(userId) {
  const id = String(userId || "").trim();
  if (!id) return false;
  const { data, error } = await supabase
    .from("moderation_admins")
    .select("user_id")
    .eq("user_id", id)
    .maybeSingle();
  if (error) return false;
  return Boolean(data?.user_id);
}

/** Admin-only featured pin toggle. Generic event edits cannot change this flag. */
export const setEventFeatured = async (eventId, featured) => {
  const { data, error } = await supabase
    .from("events")
    .update({
      featured: Boolean(featured),
      featured_from: null,
      featured_until: null,
    })
    .eq("id", eventId)
    .select(
      "id, user_id, title, type, date, time, location, city, address, lat, lng, description, tags, host, photo_url, featured, featured_from, featured_until, created_at, event_attendees(count)",
    )
    .single();
  if (error) throw error;
  return data;
};

// ═══ EVENT REPORTS (moderation queue) ═══════════════════════
export const createEventReport = async (
  eventId,
  reporterUserId,
  reason,
  details,
) => {
  const safeReason = String(reason || "").trim();
  const safeDetails = details == null ? "" : String(details || "").trim();
  if (!eventId || !reporterUserId) throw new Error("Missing report data");
  if (!safeReason) throw new Error("Missing report reason");

  const { data, error } = await supabase
    .from("event_reports")
    .insert([
      {
        event_id: eventId,
        reporter_user_id: reporterUserId,
        reason: safeReason,
        details: safeDetails || null,
      },
    ])
    .select("id, event_id, reason, details, status, created_at")
    .single();

  if (error) throw error;
  return data;
};

export const fetchEventReports = async (status = "pending") => {
  try {
    const { data, error } = await supabase
      .from("event_reports")
      .select(
        "id, event_id, reason, details, status, created_at, review_note, reviewed_at, reporter_user_id, profiles(username, avatar_url), events(title, type, date, location, city, photo_url)",
      )
      .eq("status", status)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  } catch {
    return [];
  }
};

export const resolveEventReport = async (
  reportId,
  reviewerUserId,
  status,
  reviewNote,
) => {
  if (!reportId || !reviewerUserId) throw new Error("Missing resolve data");
  const safeStatus = status === "ignored" ? "ignored" : "resolved";
  const safeNote = reviewNote == null ? "" : String(reviewNote || "").trim();

  const { data, error } = await supabase
    .from("event_reports")
    .update({
      status: safeStatus,
      review_note: safeNote || null,
      reviewed_by: reviewerUserId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .select("id, status, reviewed_at")
    .single();

  if (error) throw error;
  return data;
};
