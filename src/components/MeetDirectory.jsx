import { lazy, Suspense } from "react";
import FirstEventNudge from "./FirstEventNudge";
import { formatEventAddressLine } from "../lib/eventLocation";
import { formatEventWhen } from "../lib/formatEventWhen";
import { ACCENT, TYPE_COLORS, themePalette } from "../lib/themePalette";
import { displayTags, effectiveType, eventTypeLabel } from "../lib/eventDisplay.mjs";
import { isEventPromoted } from "../lib/eventPromotion.mjs";

const MapView = lazy(() => import("./MapView"));

const display = "'Inter', 'DM Sans', sans-serif";
const sans = "'DM Sans', sans-serif";

function milesBetween(origin, event) {
  const lat = Number(event?.lat);
  const lng = Number(event?.lng);
  if (!origin || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat - origin.lat);
  const dLon = toRad(lng - origin.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(origin.lat)) * Math.cos(toRad(lat)) * Math.sin(dLon / 2) ** 2;
  const miles = 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  if (!Number.isFinite(miles)) return null;
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

function tagList(event) {
  return displayTags(event?.tags);
}

export default function MeetDirectory({
  isLight,
  events,
  loading,
  selectedEvent,
  hoveredEvent,
  onEventClick,
  onSelect,
  onHover,
  onOpenDetail,
  distanceOrigin,
  onReset,
  mapCenter,
  userId,
  onPost,
}) {
  const t = themePalette(isLight);
  const rankedEvents = [...events].sort(
    (a, b) => Number(isEventPromoted(b)) - Number(isEventPromoted(a)),
  );
  const countLabel = `${events.length} ${events.length === 1 ? "Meet" : "Meets"} Found`;

  return (
    <section
      id="explore"
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        padding: "28px 20px 64px",
        scrollMarginTop: 84,
      }}
    >
      <style>{`
        .meet-directory-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(340px, 0.92fr);
          gap: 18px;
          align-items: start;
        }
        @media (max-width: 900px) {
          .meet-directory-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              fontFamily: sans,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 1.2,
              color: t.accent,
              marginBottom: 6,
            }}
          >
            LIVE DIRECTORY
          </div>
          <h2
            style={{
              fontFamily: display,
              fontWeight: 800,
              fontSize: 32,
              letterSpacing: "-0.03em",
              color: t.text,
            }}
          >
            Upcoming Meets Near You
          </h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontFamily: sans, fontSize: 13, color: t.secondary, fontWeight: 700 }}>
            {loading ? "Loading meets…" : countLabel}
          </span>
          <button
            type="button"
            onClick={onReset}
            style={{
              background: "transparent",
              border: "none",
              color: t.secondary,
              fontFamily: sans,
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      <FirstEventNudge userId={userId} onPost={onPost} />

      <div className="meet-directory-grid" style={{ marginTop: 14 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            maxHeight: 680,
            overflowY: "auto",
            paddingRight: 4,
          }}
        >
          {!loading && events.length === 0 ? (
            <div
              style={{
                border: `1px solid ${t.border}`,
                borderRadius: 16,
                padding: 22,
                color: t.secondary,
                fontFamily: sans,
                background: t.card,
              }}
            >
              No meets match these filters.
            </div>
          ) : null}
          {rankedEvents.map((event) => {
            const color = TYPE_COLORS[effectiveType(event)] || TYPE_COLORS.meet;
            const promoted = isEventPromoted(event);
            const when = formatEventWhen(event);
            const miles = milesBetween(distanceOrigin, event);
            const going = Number(event.going_count);
            const selected = selectedEvent?.id === event.id;
            const tags = tagList(event);
            return (
              <article
                key={event.id}
                onClick={() => onEventClick(event)}
                onMouseEnter={() => onHover?.(event)}
                onMouseLeave={() => onHover?.(null)}
                style={{
                  border: `1px solid ${selected || promoted ? t.accent : t.border}`,
                  borderRadius: 16,
                  padding: "14px 14px 12px",
                  background: selected ? t.accentWash : t.card,
                  cursor: "pointer",
                  boxShadow: selected ? `0 0 0 1px ${t.accent}` : "none",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <div
                    style={{
                      fontFamily: sans,
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: 0.6,
                      color,
                    }}
                  >
                    {eventTypeLabel(event).toUpperCase()}
                    {miles ? <span style={{ color: t.muted, fontWeight: 700 }}> · {miles}</span> : null}
                    {promoted ? <span style={{ color: t.accent, fontWeight: 800 }}> · PROMOTED</span> : null}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEventClick(event);
                    }}
                    style={{
                      borderRadius: 999,
                      border: `1px solid ${t.chipBorder}`,
                      background: "transparent",
                      color: t.text,
                      fontFamily: sans,
                      fontSize: 12,
                      fontWeight: 700,
                      padding: "4px 10px",
                      cursor: "pointer",
                    }}
                  >
                    RSVP
                  </button>
                </div>
                <h3
                  style={{
                    fontFamily: display,
                    fontWeight: 800,
                    fontSize: 18,
                    letterSpacing: "-0.02em",
                    color: t.text,
                    margin: "6px 0 4px",
                  }}
                >
                  {event.title || "Untitled meet"}
                </h3>
                <div style={{ fontFamily: sans, fontSize: 13, color: t.secondary }}>
                  {when.text}
                  {event.city ? ` · ${event.city}` : ""}
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    alignItems: "center",
                    marginTop: 10,
                  }}
                >
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          fontFamily: sans,
                          fontSize: 11,
                          color: t.muted,
                          background: t.chipBg,
                          borderRadius: 999,
                          padding: "3px 8px",
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  {going > 0 ? (
                    <span style={{ fontFamily: sans, fontSize: 12, fontWeight: 800, color: t.text, whiteSpace: "nowrap" }}>
                      {going} Going
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>

        <div
          id="map"
          style={{
            position: "sticky",
            top: 84,
            height: 680,
            borderRadius: 20,
            overflow: "hidden",
            border: `1px solid ${t.border}`,
            background: "#0E1626",
            scrollMarginTop: 84,
          }}
        >
          <Suspense fallback={<div style={{ width: "100%", height: "100%", background: "#0E1626" }} />}>
            <MapView
              events={events}
              selectedEvent={selectedEvent}
              hoveredEvent={hoveredEvent}
              onEventClick={onSelect || onEventClick}
              centerOn={mapCenter}
            />
          </Suspense>
          <div
            style={{
              position: "absolute",
              top: 14,
              left: 14,
              zIndex: 2,
              pointerEvents: "none",
              background: "rgba(11,18,32,0.82)",
              color: "#F4F7FB",
              borderRadius: 999,
              padding: "6px 10px",
              fontFamily: sans,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.4,
            }}
          >
            MEET MAP
          </div>
          {selectedEvent ? (
            <div
              style={{
                position: "absolute",
                left: 12,
                right: 12,
                bottom: 12,
                zIndex: 2,
                background: "rgba(14, 20, 34, 0.94)",
                border: "1px solid #2C3A52",
                borderRadius: 16,
                padding: "12px 14px",
                display: "flex",
                gap: 12,
                alignItems: "center",
                color: "#F4F7FB",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: sans, fontSize: 11, fontWeight: 800, color: "#FF8AAB", letterSpacing: 0.4 }}>
                  SELECTED
                  {selectedEvent.city ? ` · ${selectedEvent.city}` : ""}
                </div>
                <div
                  style={{
                    fontFamily: display,
                    fontWeight: 800,
                    fontSize: 16,
                    marginTop: 2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {selectedEvent.title}
                </div>
                <div
                  style={{
                    fontFamily: sans,
                    fontSize: 12,
                    color: "#C5D0E0",
                    marginTop: 2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {formatEventAddressLine(selectedEvent) ||
                    selectedEvent.location ||
                    formatEventWhen(selectedEvent).text}
                </div>
                {selectedEvent.description ? (
                  <div
                    style={{
                      fontFamily: sans,
                      fontSize: 12,
                      color: "#A8B3C7",
                      marginTop: 2,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {selectedEvent.description}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail(selectedEvent)}
                style={{
                  flexShrink: 0,
                  background: ACCENT,
                  color: "#fff",
                  border: "none",
                  borderRadius: 999,
                  height: 38,
                  padding: "0 14px",
                  fontFamily: sans,
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                View details
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
