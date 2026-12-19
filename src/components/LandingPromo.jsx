import { BrandLockup } from "./Icons";
import { ACCENT, themePalette } from "../lib/themePalette";
import { storeUrls } from "./LandingHero";

const display = "'Inter', 'DM Sans', sans-serif";
const sans = "'DM Sans', sans-serif";

function StoreButton({ href, dark, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        height: 46,
        padding: "0 16px",
        borderRadius: 14,
        background: dark ? "#121A2B" : ACCENT,
        color: "#F4F7FB",
        textDecoration: "none",
        fontFamily: sans,
        fontSize: 14,
        fontWeight: 800,
        border: dark ? "1px solid #2C3A52" : "none",
      }}
    >
      {children}
    </a>
  );
}

function Feature({ title, body, isLight }) {
  const t = themePalette(isLight);
  return (
    <div
      style={{
        border: `1px solid ${t.border}`,
        background: t.card,
        borderRadius: 16,
        padding: "14px 14px 13px",
      }}
    >
      <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 14, color: t.text }}>
        {title}
      </div>
      <div
        style={{
          fontFamily: sans,
          fontSize: 13,
          color: t.secondary,
          marginTop: 4,
          lineHeight: 1.45,
        }}
      >
        {body}
      </div>
    </div>
  );
}

function CompanionPhone() {
  const pin = (x, y, fill, label, active) => (
    <div
      key={label}
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: "translate(-50%, -100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
      }}
    >
      <span
        style={{
          background: active ? ACCENT : "rgba(18,26,43,0.88)",
          color: "#fff",
          borderRadius: 999,
          fontFamily: sans,
          fontSize: 9,
          fontWeight: 800,
          padding: "2px 6px",
          lineHeight: 1.3,
        }}
      >
        {label}
      </span>
      <svg width="22" height="28" viewBox="0 0 22 28" aria-hidden="true">
        <path
          d="M11 27s-8-7.2-8-13.2a8 8 0 1 1 16 0C19 19.8 11 27 11 27z"
          fill={fill}
          stroke={fill === "#F4F7FB" ? "#1B2433" : "#fff"}
          strokeWidth="1.4"
        />
        <circle cx="11" cy="13.5" r="3" fill="#fff" />
      </svg>
    </div>
  );

  return (
    <div
      aria-hidden="true"
      style={{
        width: 292,
        height: 612,
        borderRadius: 42,
        padding: 10,
        background: "#070B12",
        boxShadow: "0 30px 70px rgba(0,0,0,0.45)",
        position: "relative",
      }}
    >
      <div
        style={{
          height: "100%",
          borderRadius: 32,
          overflow: "hidden",
          position: "relative",
          background: "#E6EDF4",
          color: "#12141A",
        }}
      >
        <svg
          viewBox="0 0 272 592"
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0 }}
          aria-hidden="true"
        >
          <rect width="272" height="592" fill="#E6EDF4" />
          {Array.from({ length: 16 }, (_, i) => (
            <line
              key={`h-${i}`}
              x1="0"
              y1={i * 38}
              x2="272"
              y2={i * 38}
              stroke="#F8FBFD"
              strokeWidth="1.2"
            />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 38}
              y1="0"
              x2={i * 38}
              y2="592"
              stroke="#F8FBFD"
              strokeWidth="1.2"
            />
          ))}
          <path
            d="M-20 150 C 70 130, 90 210, 300 170"
            stroke="#F4F7FB"
            strokeWidth="26"
            fill="none"
          />
          <path
            d="M70 -20 C 110 120, 60 240, 150 620"
            stroke="#FFFFFF"
            strokeWidth="22"
            fill="none"
          />
          <path
            d="M10 90 C 120 150, 150 250, 250 470"
            stroke="#1B2433"
            strokeWidth="2"
            strokeDasharray="6 7"
            fill="none"
            opacity="0.7"
          />
          <circle cx="148" cy="286" r="7" fill="#3D8FD1" stroke="#fff" strokeWidth="3" />
        </svg>

        <div
          style={{
            position: "absolute",
            top: 8,
            left: "50%",
            transform: "translateX(-50%)",
            width: 108,
            height: 22,
            borderRadius: 20,
            background: "#070B12",
            zIndex: 3,
          }}
        />

        <div style={{ position: "absolute", inset: 0, zIndex: 2, fontFamily: sans }}>
          <div
            style={{
              margin: "38px 12px 0",
              height: 34,
              borderRadius: 12,
              background: "rgba(11,18,32,0.92)",
              color: "#F4F7FB",
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "0 10px",
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            <span style={{ color: ACCENT, fontSize: 12 }}>●</span>
            City, event, or tag
          </div>
          <div style={{ display: "flex", gap: 6, padding: "8px 12px 0", overflow: "hidden" }}>
            {[
              ["All Meets", true],
              ["Tonight", false],
              ["Weekend", false],
              ["Cruise", false],
            ].map(([label, active]) => (
              <span
                key={label}
                style={{
                  flex: "0 0 auto",
                  height: 24,
                  padding: "0 10px",
                  borderRadius: 999,
                  background: active ? ACCENT : "rgba(11,18,32,0.88)",
                  color: "#fff",
                  fontSize: 10,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                {label}
              </span>
            ))}
          </div>

          {pin("38%", "34%", "#E0A84A", "4.2 mi", false)}
          {pin("72%", "30%", "#F4F7FB", "12 mi", false)}
          {pin("58%", "46%", ACCENT, "8.7 mi", true)}
          {pin("34%", "58%", "#F4F7FB", "18 mi", false)}

          <div
            style={{
              position: "absolute",
              left: 10,
              right: 10,
              bottom: 62,
              background: "rgba(14,20,34,0.96)",
              border: "1px solid #2C3A52",
              borderRadius: 18,
              padding: "12px 12px 10px",
              color: "#F4F7FB",
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: 0.6,
                color: "#FF8AAB",
              }}
            >
              CARS & COFFEE
            </div>
            <div style={{ fontFamily: display, fontWeight: 800, fontSize: 15, marginTop: 4 }}>
              Saved meet
            </div>
            <div style={{ fontSize: 11, color: "#A8B3C7", marginTop: 3 }}>
              Open directions, or turn on an alert
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <span
                style={{
                  flex: 1,
                  height: 34,
                  borderRadius: 12,
                  background: "#1FA971",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                Directions
              </span>
              <span
                style={{
                  height: 34,
                  padding: "0 12px",
                  borderRadius: 12,
                  border: "1px solid #2C3A52",
                  color: "#F4F7FB",
                  fontSize: 12,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                Alerts
              </span>
            </div>
          </div>

          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 54,
              background: "#0B1220",
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              alignItems: "center",
              color: "#8B97AB",
              fontSize: 9,
              fontWeight: 700,
              textAlign: "center",
            }}
          >
            {[
              ["Map", true],
              ["Meets", false],
              ["Post", false],
              ["Saved", false],
            ].map(([label, active]) => (
              <div key={label} style={{ color: active ? ACCENT : "#8B97AB" }}>
                <div style={{ height: 18, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {label === "Post" ? (
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 99,
                        background: ACCENT,
                        color: "#fff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 16,
                        lineHeight: 1,
                      }}
                    >
                      +
                    </span>
                  ) : (
                    <span style={{ fontSize: 13, lineHeight: 1 }}>
                      {label === "Map" ? "⌖" : label === "Meets" ? "☰" : "🔖"}
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 2 }}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPromo({ isLight, onExplore, onSubmit }) {
  const t = themePalette(isLight);
  const { playUrl, appStoreUrl } = storeUrls();
  const year = new Date().getFullYear();

  return (
    <>
      <section
        id="app"
        style={{
          background: isLight ? "#F3F5FA" : "#070D18",
          borderTop: `1px solid ${t.border}`,
          scrollMarginTop: 84,
        }}
      >
        <div
          className="landing-promo"
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            padding: "56px 20px 48px",
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.05fr) minmax(280px, 0.8fr)",
            gap: 36,
            alignItems: "center",
          }}
        >
          <style>{`
            @media (max-width: 800px) {
              .landing-promo { grid-template-columns: 1fr !important; }
            }
          `}</style>
          <div>
            <div style={{ marginBottom: 14 }}>
              <BrandLockup width={160} tone={isLight ? "onLight" : "onDark"} />
              <div
                style={{
                  fontFamily: sans,
                  fontSize: 12,
                  color: t.secondary,
                  marginTop: 8,
                }}
              >
                Companion app to FindCarMeets.com
                <span style={{ color: t.accent, fontWeight: 800 }}> · iOS / ANDROID</span>
              </div>
            </div>
            <h2
              style={{
                fontFamily: display,
                fontWeight: 800,
                fontSize: "clamp(32px, 4vw, 48px)",
                letterSpacing: "-0.035em",
                lineHeight: 1.05,
                color: t.text,
                marginBottom: 12,
              }}
            >
              The same meets, <span style={{ color: t.accent }}>in your pocket</span>
            </h2>
            <p
              style={{
                fontFamily: sans,
                fontSize: 16,
                lineHeight: 1.55,
                color: t.secondary,
                maxWidth: 540,
                marginBottom: 18,
              }}
            >
              Save meets from the map, open directions when you head out, and
              turn on alerts before a saved meet starts.
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                maxWidth: 540,
              }}
            >
              <Feature
                isLight={isLight}
                title="Saved meets"
                body="Keep a list of the events you want to go to."
              />
              <Feature
                isLight={isLight}
                title="Directions"
                body="Open the address in your maps app when it is time to leave."
              />
              <Feature
                isLight={isLight}
                title="Nearby alerts"
                body="Get a reminder before a meet you saved is about to start."
              />
              <Feature
                isLight={isLight}
                title="Post a meet"
                body="Add a public car meet, show, cruise, or track day."
              />
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 18,
                flexWrap: "wrap",
              }}
            >
              <StoreButton href={appStoreUrl} dark>
                App Store
              </StoreButton>
              <StoreButton href={playUrl}>Google Play</StoreButton>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
            <CompanionPhone />
            <p
              style={{
                fontFamily: sans,
                fontSize: 13,
                color: t.secondary,
                textAlign: "center",
                maxWidth: 320,
                lineHeight: 1.45,
              }}
            >
              Filter meets, save one, get directions, or post a new pin.
            </p>
          </div>
        </div>
      </section>

      <footer
        style={{
          borderTop: `1px solid ${t.border}`,
          padding: "22px 20px 32px",
          background: t.page,
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            color: t.secondary,
            fontFamily: sans,
            fontSize: 13,
          }}
        >
          <BrandLockup width={160} tone={isLight ? "onLight" : "onDark"} />
          <div>© {year} FindCarMeets.com & Meet Map. Built for enthusiasts, cruisers, and drivers.</div>
          <div style={{ display: "flex", gap: 14, fontWeight: 700 }}>
            <button type="button" onClick={onExplore} style={linkStyle(t)}>
              Directory
            </button>
            <button type="button" onClick={onSubmit} style={linkStyle(t)}>
              Submit Event
            </button>
            <a href={appStoreUrl} style={{ color: t.secondary }} target="_blank" rel="noopener noreferrer">
              iOS
            </a>
            <a href={playUrl} style={{ color: t.secondary }} target="_blank" rel="noopener noreferrer">
              Android
            </a>
          </div>
        </div>
        <div
          style={{
            maxWidth: 1180,
            margin: "14px auto 0",
            paddingTop: 14,
            borderTop: `1px solid ${t.border}`,
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
            fontFamily: sans,
            fontSize: 12,
            color: t.secondary,
          }}
        >
          <a href="/find-car-meets-near-me/" style={{ color: t.secondary, fontWeight: 700 }}>
            Car meets near me
          </a>
          <span style={{ fontWeight: 700 }}>Browse by state:</span>
          <a href="/car-meets/new-jersey/" style={{ color: t.secondary }}>New Jersey</a>
          <a href="/car-meets/new-york/" style={{ color: t.secondary }}>New York</a>
          <a href="/car-meets/pennsylvania/" style={{ color: t.secondary }}>Pennsylvania</a>
          <a href="/car-meets/connecticut/" style={{ color: t.secondary }}>Connecticut</a>
          <a href="/car-meets/maryland/" style={{ color: t.secondary }}>Maryland</a>
          <a href="/car-meets/california/" style={{ color: t.secondary }}>California</a>
          <a href="/car-meets/florida/" style={{ color: t.secondary }}>Florida</a>
          <a href="/car-meets/texas/" style={{ color: t.secondary }}>Texas</a>
        </div>
      </footer>
    </>
  );
}

function linkStyle(t) {
  return {
    background: "transparent",
    border: "none",
    color: t.secondary,
    fontFamily: sans,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    padding: 0,
  };
}
