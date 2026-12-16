import HeaderOptionsMenu from "./HeaderOptionsMenu";
import { BrandLockup } from "./Icons";
import { ACCENT, themePalette } from "../lib/themePalette";
import { BUY_DEVELOPER_COFFEE_URL } from "../lib/buyDeveloperCoffee";

const sans = "'DM Sans', sans-serif";

function NavLink({ children, onClick, dot }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: "transparent",
        border: "none",
        color: "inherit",
        fontFamily: sans,
        fontSize: 14,
        fontWeight: 600,
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 2px",
        whiteSpace: "nowrap",
      }}
    >
      {dot ? (
        <span
          aria-hidden="true"
          style={{
            width: 6,
            height: 6,
            borderRadius: 99,
            background: ACCENT,
            display: "inline-block",
          }}
        />
      ) : null}
      {children}
    </button>
  );
}

function IconButton({ label, onClick, children, border, background, color }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      style={{
        width: 40,
        height: 40,
        borderRadius: 999,
        border: `1px solid ${border || "rgba(255,255,255,0.08)"}`,
        background: background || "rgba(255,255,255,0.04)",
        color: color || "inherit",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </button>
  );
}

export default function LandingHeader({
  isLight,
  onToggleTheme,
  onExplore,
  onMap,
  onSubmit,
  onApp,
  user,
  onSignOut,
  onLogIn,
  onJoin,
  showCoffee,
  alertsEnabled,
  onAlertsClick,
  showSavedOnly,
  onToggleSavedOnly,
  savedCount,
  showCanceled,
  onToggleCanceled,
  canAccessImports,
  pendingImportsCount,
  onOpenImports,
  onOpenAutoImports,
  onOpenModeration,
}) {
  const t = themePalette(isLight);
  const name = user?.user_metadata?.username || user?.email?.split("@")[0];

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 1000,
        background: isLight ? "rgba(246,247,251,0.92)" : "rgba(11,18,32,0.92)",
        backdropFilter: "blur(16px)",
        borderBottom: `1px solid ${t.headerBorder}`,
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          padding: "12px 20px",
          display: "flex",
          alignItems: "center",
          gap: 18,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          aria-label="FindCarMeets.com Meet Map"
          onClick={onExplore}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "transparent",
            border: "none",
            color: t.text,
            cursor: "pointer",
            padding: 0,
          }}
        >
          <BrandLockup width={160} tone={isLight ? "onLight" : "onDark"} />
        </button>

        <nav
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            color: t.secondary,
            flex: "1 1 auto",
            minWidth: 0,
          }}
        >
          <NavLink onClick={onExplore}>Explore Meets</NavLink>
          <NavLink onClick={onMap} dot>
            Interactive Map
          </NavLink>
          <NavLink onClick={onSubmit}>Submit a Meet</NavLink>
          <NavLink onClick={onApp}>Get the App</NavLink>
        </nav>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginLeft: "auto",
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <IconButton
            label={isLight ? "Switch to dark mode" : "Switch to light mode"}
            onClick={onToggleTheme}
            border={t.iconBorder}
            background={isLight ? t.card : "rgba(255,255,255,0.04)"}
            color={t.text}
          >
            {isLight ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            )}
          </IconButton>
          <HeaderOptionsMenu
            isLight={isLight}
            onToggleTheme={onToggleTheme}
            alertsEnabled={alertsEnabled}
            onAlertsClick={onAlertsClick}
            showSavedOnly={showSavedOnly}
            onToggleSavedOnly={onToggleSavedOnly}
            savedCount={savedCount}
            showCanceled={showCanceled}
            onToggleCanceled={onToggleCanceled}
            canAccessImports={canAccessImports}
            pendingImportsCount={pendingImportsCount}
            onOpenImports={onOpenImports}
            onOpenAutoImports={onOpenAutoImports}
            onOpenModeration={onOpenModeration}
            topBtnBg={isLight ? t.card : "rgba(255,255,255,0.04)"}
            topBtnBorder={t.iconBorder}
            topBtnColor={t.iconText}
            navBtnHeight={40}
            navBtnPaddingX={14}
            navBtnBorderRadius={999}
          />
          {name ? (
            <span
              style={{
                fontFamily: sans,
                fontSize: 13,
                color: t.secondary,
                maxWidth: 120,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </span>
          ) : null}
          {showCoffee ? (
            <a
              href={BUY_DEVELOPER_COFFEE_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: t.accent,
                fontFamily: sans,
                fontSize: 12,
                fontWeight: 700,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              Buy a coffee
            </a>
          ) : null}
          <button
            type="button"
            onClick={onSubmit}
            style={{
              background: t.accent,
              color: t.onAccent,
              border: "none",
              borderRadius: 999,
              height: 40,
              padding: "0 16px",
              fontFamily: sans,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            + Post Meet
          </button>
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              style={{
                background: "transparent",
                color: t.text,
                border: `1px solid ${t.iconBorder}`,
                borderRadius: 999,
                height: 40,
                padding: "0 14px",
                fontFamily: sans,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Sign Out
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onLogIn}
                style={{
                  background: "transparent",
                  color: t.text,
                  border: `1px solid ${t.iconBorder}`,
                  borderRadius: 999,
                  height: 40,
                  padding: "0 14px",
                  fontFamily: sans,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={onJoin}
                style={{
                  background: "transparent",
                  color: t.text,
                  border: `1px solid ${t.iconBorder}`,
                  borderRadius: 999,
                  height: 40,
                  padding: "0 14px",
                  fontFamily: sans,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Join Free
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
