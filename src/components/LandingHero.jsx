import { themePalette } from "../lib/themePalette";

const display = "'Inter', 'DM Sans', sans-serif";
const sans = "'DM Sans', sans-serif";

const defaultPlayUrl =
  "https://play.google.com/store/apps/details?id=com.meetmap.app";
const defaultAppStoreUrl =
  "https://apps.apple.com/us/app/meet-map-car-meets/id6775626296";

export function storeUrls() {
  const playUrl =
    String(import.meta.env.VITE_PLAY_STORE_URL || defaultPlayUrl).trim() ||
    defaultPlayUrl;
  const appStoreUrl =
    String(import.meta.env.VITE_APP_STORE_URL || defaultAppStoreUrl).trim() ||
    defaultAppStoreUrl;
  return { playUrl, appStoreUrl };
}

const CATEGORIES = [
  { value: "all", label: "All Meets" },
  { value: "meet", label: "Meets" },
  { value: "cars and coffee", label: "Cars & Coffee" },
  { value: "car show", label: "Car Shows" },
  { value: "track day", label: "Track / Autocross" },
  { value: "cruise", label: "Cruises" },
];

const DATES = [
  { value: null, label: "All Dates" },
  { value: "tonight", label: "Tonight" },
  { value: "weekend", label: "This Weekend" },
  { value: "month", label: "This Month" },
];

function StoreButton({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        height: 44,
        padding: "0 16px",
        borderRadius: 12,
        background: "#1C2433",
        color: "#F4F7FB",
        textDecoration: "none",
        fontFamily: sans,
        fontSize: 13,
        fontWeight: 700,
        border: "1px solid #2C3A52",
      }}
    >
      {children}
    </a>
  );
}

export default function LandingHero({
  isLight,
  search,
  onSearchChange,
  dateQuick,
  onDateQuick,
  typeFilter,
  onTypeFilter,
  nearMeOnly,
  nearMeRadiusMiles,
  nearMeError,
  onRequestNearMe,
  onClearNearMe,
  onRadiusChange,
  radiusMin,
  radiusMax,
  radiusStep,
  onSearchMeets,
  activeCityFilter,
  onClearCity,
}) {
  const t = themePalette(isLight);
  const { playUrl, appStoreUrl } = storeUrls();

  return (
    <section
      style={{
        maxWidth: 980,
        margin: "0 auto",
        padding: "54px 20px 28px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: 999,
          background: t.card,
          border: `1px solid ${t.border}`,
          color: t.secondary,
          fontFamily: sans,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 0.6,
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 99,
            background: t.accent,
            boxShadow: `0 0 0 4px ${t.accent}33`,
          }}
        />
        LIVE MEETS SYNCED WITH THE MEET MAP APP
      </div>

      <h1
        style={{
          fontFamily: display,
          fontWeight: 800,
          fontSize: "clamp(40px, 5.4vw, 64px)",
          letterSpacing: "-0.035em",
          lineHeight: 1.02,
          margin: "22px auto 14px",
          maxWidth: 820,
          color: t.text,
        }}
      >
        Find Local <span style={{ color: t.accent }}>Car Meets,</span>
        <br />
        Cruises & Track Days
      </h1>

      <p
        style={{
          fontFamily: sans,
          fontSize: 16,
          lineHeight: 1.55,
          color: t.secondary,
          maxWidth: 640,
          margin: "0 auto 22px",
        }}
      >
        Discover cars and coffee, car shows, cruises, and track days near you,
        with pins from the Meet Map app.{" "}
        <a href="/find-car-meets-near-me/" style={{ color: t.accent, fontWeight: 700 }}>
          Find car meets near me
        </a>
      </p>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 28,
        }}
      >
        <StoreButton href={appStoreUrl}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.4 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8s-1.8-.8-3-.8c-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7 2-.1 2.9-2.3c.7-1 1.2-2.1 1.5-3.2-3.9-1.5-3.8-5.4-3.8-5.1zM14.7 6.2c.6-.8 1.1-1.9.9-3-1 .1-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.2-.5 2.9-1.4z" />
          </svg>
          App Store
        </StoreButton>
        <StoreButton href={playUrl}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M4 3.5v17l12.2-8.5L4 3.5zm13.2 7.2 2.3 1.3c.7.4.7 1.1 0 1.5l-2.3 1.3-2.6-2.1 2.6-2z" />
          </svg>
          Google Play
        </StoreButton>
      </div>

      <div
        style={{
          textAlign: "left",
          background: t.card,
          border: `1px solid ${t.border}`,
          borderRadius: 22,
          padding: 16,
          boxShadow: isLight
            ? "0 16px 40px rgba(16, 24, 40, 0.06)"
            : "0 16px 40px rgba(0, 0, 0, 0.28)",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <label style={{ flex: "1 1 240px", position: "relative", minWidth: 200 }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: t.accent,
                display: "inline-flex",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z" />
                <circle cx="12" cy="11" r="2" />
              </svg>
            </span>
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSearchMeets();
              }}
              placeholder={
                nearMeOnly
                  ? `Near you (${nearMeRadiusMiles} mi radius)`
                  : "City, event, or tag"
              }
              aria-label="Search meets"
              style={{
                width: "100%",
                height: 46,
                borderRadius: 14,
                border: `1px solid ${t.inputBorder}`,
                background: t.input,
                color: t.text,
                padding: "0 14px 0 38px",
                fontSize: 14,
                outline: "none",
              }}
            />
          </label>

          <button
            type="button"
            onClick={nearMeOnly ? onClearNearMe : onRequestNearMe}
            style={{
              height: 46,
              padding: "0 14px",
              borderRadius: 14,
              border: `1px solid ${nearMeOnly ? t.accent : t.inputBorder}`,
              background: nearMeOnly ? t.accentWash : t.input,
              color: nearMeOnly ? t.accentText : t.text,
              fontFamily: sans,
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {nearMeOnly ? "Using my location" : "Use my location"}
          </button>

          <div
            style={{
              display: "flex",
              gap: 4,
              padding: 4,
              borderRadius: 14,
              background: t.inset,
              flexWrap: "wrap",
            }}
          >
            {DATES.map((option) => {
              const active = (dateQuick || null) === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => onDateQuick(option.value)}
                  style={{
                    height: 38,
                    padding: "0 12px",
                    borderRadius: 10,
                    border: "none",
                    background: active ? (isLight ? "#FFFFFF" : "#F4F7FB") : "transparent",
                    color: active ? "#12141A" : t.secondary,
                    fontFamily: sans,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onSearchMeets}
            style={{
              height: 46,
              padding: "0 18px",
              borderRadius: 14,
              border: "none",
              background: t.accent,
              color: t.onAccent,
              fontFamily: sans,
              fontSize: 14,
              fontWeight: 800,
              cursor: "pointer",
              marginLeft: "auto",
            }}
          >
            Search Meets
          </button>
        </div>

        {nearMeOnly ? (
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginTop: 12,
              color: t.secondary,
              fontFamily: sans,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span style={{ minWidth: 52 }}>{nearMeRadiusMiles} mi</span>
            <input
              type="range"
              min={radiusMin}
              max={radiusMax}
              step={radiusStep}
              value={nearMeRadiusMiles}
              onInput={onRadiusChange}
              onChange={onRadiusChange}
              aria-label="Near me radius"
              style={{ flex: 1, accentColor: t.accent }}
            />
          </label>
        ) : null}

        {nearMeError ? (
          <div
            style={{
              marginTop: 10,
              color: t.accentText,
              fontFamily: sans,
              fontSize: 12,
            }}
          >
            {nearMeError}
          </div>
        ) : null}

        {activeCityFilter ? (
          <button
            type="button"
            onClick={onClearCity}
            style={{
              marginTop: 12,
              background: t.accentWashStrong,
              border: `1px solid ${t.radiusBorder}`,
              color: t.accentText,
              borderRadius: 999,
              padding: "6px 12px",
              fontFamily: sans,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            City: {activeCityFilter} ×
          </button>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            marginTop: 14,
          }}
        >
          <span
            style={{
              fontFamily: sans,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 1,
              color: t.muted,
            }}
          >
            CATEGORY
          </span>
          {CATEGORIES.map((category) => {
            const active = typeFilter === category.value;
            return (
              <button
                key={category.value}
                type="button"
                onClick={() => onTypeFilter(category.value)}
                style={{
                  height: 32,
                  padding: "0 12px",
                  borderRadius: 999,
                  border: `1px solid ${active ? t.accent : t.chipBorder}`,
                  background: active ? t.accent : "transparent",
                  color: active ? t.onAccent : t.chipText,
                  fontFamily: sans,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {category.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
