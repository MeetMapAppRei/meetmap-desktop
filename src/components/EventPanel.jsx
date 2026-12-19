import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../lib/ThemeContext'
import { formatEventAddressLine, getDirectionsUrl } from '../lib/eventLocation'
import { effectiveType, eventTypeLabel } from '../lib/eventDisplay.mjs'
import { recordEventEngagement } from '../lib/supabase'
import { useDirectionsAppPreference } from '../lib/useDirectionsAppPreference'
import { formatEventWhen } from '../lib/formatEventWhen'
import { CANCELED_RED, TYPE_COLORS, themePalette } from '../lib/themePalette'
import { isEventPromoted } from '../lib/eventPromotion.mjs'

const STATUS_META = {
  moved: { label: 'Moved', fg: '#00D4FF', bg: '#00D4FF22' },
  delayed: { label: 'Delayed', fg: '#FFD700', bg: '#FFD70022' },
  canceled: { label: 'Canceled', fg: CANCELED_RED, bg: '#EF444422' },
}

const HEADER_H = 34
const CARD_H = 110
const CARD_POSTER_H = 135
const OVERSCAN_PX = 700

function showsPoster(event) {
  const name = event?.profiles?.username
  return !!(name && !/^flyer_agent/i.test(String(name).trim()))
}

function milesBetween(origin, event) {
  const lat = Number(event?.lat)
  const lng = Number(event?.lng)
  if (!origin || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat - origin.lat)
  const dLon = toRad(lng - origin.lng)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(origin.lat)) * Math.cos(toRad(lat)) * Math.sin(dLon / 2) ** 2
  const miles = 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  if (!Number.isFinite(miles)) return null
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`
}

export default function EventPanel({ events, loading, selectedEvent, onEventClick, onHover, savedEventIds = [], onToggleSaved, distanceOrigin = null }) {
  const { isLight } = useTheme()
  const t = themePalette(isLight)
  const today = new Date().toISOString().split('T')[0]
  const upcoming = events.filter(e => e.date >= today)
  const promoted = upcoming.filter(e => isEventPromoted(e))
  const upcomingRest = upcoming.filter(e => !isEventPromoted(e))
  const past = events.filter(e => e.date < today)
  const directionsApp = useDirectionsAppPreference()
  const scrollRef = useRef(null)
  const [windowRange, setWindowRange] = useState({ start: 0, end: 14 })

  const EventCard = ({ event }) => {
    const color = TYPE_COLORS[effectiveType(event)] || TYPE_COLORS.meet
    const when = formatEventWhen(event)
    const goingCount = Number(event.going_count)
    const isSelected = selectedEvent?.id === event.id
    const isPast = event.date < today
    const posterUsername = event?.profiles?.username
    const posterAvatarUrl = event?.profiles?.avatar_url
    const showPoster = posterUsername && !/^flyer_agent/i.test(String(posterUsername).trim())
    const milesLabel = milesBetween(distanceOrigin, event)
    const isSaved = savedEventIds.includes(event.id)
    const directionsUrl = getDirectionsUrl(event, { app: directionsApp })
    const statusKey = String(event.status || 'active').toLowerCase()
    const statusMeta = STATUS_META[statusKey]

    return (
      <div
        onClick={() => onEventClick(event)}
        onMouseEnter={(e) => {
          onHover(event)
          if (!isLight && !isSelected) e.currentTarget.style.background = t.hover
        }}
        onMouseLeave={(e) => {
          onHover(null)
          e.currentTarget.style.background = isSelected ? t.sunken : 'transparent'
        }}
        style={{
          padding: '14px 16px', cursor: 'pointer', borderBottom: `1px solid ${t.border}`,
          background: isSelected ? t.sunken : 'transparent',
          borderLeft: isEventPromoted(event) ? `3px solid ${t.accent}` : isSelected ? `3px solid ${color}` : '3px solid transparent',
          transition: 'all 0.15s', opacity: isPast ? 0.5 : 1,
        }}
      >
        <div style={{ display: 'flex', gap: 12 }}>
          {/* Photo or color block */}
          <div style={{
            width: 72, height: 72, borderRadius: 8, flexShrink: 0, overflow: 'hidden',
            background: color + '22', border: `1px solid ${color}33`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {event.photo_url
              ? <img
                  src={event.photo_url}
                  loading="lazy"
                  decoding="async"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  alt=""
                />
              : <span style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
            }
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Type badge */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{
                fontFamily: "'DM Sans', sans-serif", fontSize: 10, fontWeight: 700,
                color, textTransform: 'capitalize', letterSpacing: 0.5,
              }}>{eventTypeLabel(event)}</span>
              {statusMeta && (
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 10, fontWeight: 700, color: statusMeta.fg, background: statusMeta.bg, borderRadius: 999, padding: '2px 7px', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                  {statusMeta.label}
                </span>
              )}
              {isEventPromoted(event) && (
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 10, fontWeight: 700, color: t.accentText, background: t.accentWash, borderRadius: 999, padding: '2px 7px', letterSpacing: 0.4 }}>
                  Promoted
                </span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleSaved?.(event.id)
                }}
                style={{
                  border: `1px solid ${isSaved ? t.accent : t.chipBorder}`,
                  background: isSaved ? t.accentWash : 'transparent',
                  color: isSaved ? t.accentText : t.muted,
                  borderRadius: 999,
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: 10,
                  padding: '2px 7px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {isSaved ? '★ Saved' : '☆ Save'}
              </button>
            </div>

            {/* Title */}
            <div style={{
              fontFamily: "'Bebas Neue', sans-serif", fontSize: 17, letterSpacing: 1,
              lineHeight: 1.1, marginTop: 2, marginBottom: showPoster ? 2 : 4,
              color: isLight ? '#1A1A1A' : '#F0F0F0',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{event.title}</div>

            {showPoster && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: 12,
                  color: isLight ? '#777' : '#888',
                  marginBottom: 3,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {posterAvatarUrl ? (
                  <img
                    src={posterAvatarUrl}
                    alt={posterUsername}
                    loading="lazy"
                    decoding="async"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      objectFit: 'cover',
                      flex: '0 0 auto',
                    }}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      background: isLight ? '#E5E5E5' : '#2A2A2A',
                      color: isLight ? '#555' : '#AAA',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textTransform: 'uppercase',
                      flex: '0 0 auto',
                    }}
                  >
                    {String(posterUsername).trim().slice(0, 1)}
                  </div>
                )}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>by {posterUsername}</span>
              </div>
            )}

            {/* Location */}
            <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 11, color: isLight ? '#2C2C2C' : '#B8B8B8', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {formatEventAddressLine(event)}
            </div>
            {event.latest_update_message && (
              <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 11, color: isLight ? '#D1491A' : '#FF8A5C', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                📣 {event.latest_update_message}
              </div>
            )}

            {/* Date + attendees */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 11, color: when.isToday ? t.accent : t.text, fontWeight: 700 }}>
                {when.text}
                {milesLabel ? <span style={{ color: t.secondary, fontWeight: 600 }}> · {milesLabel}</span> : null}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {goingCount > 0 && (
                  <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 10, fontWeight: 700, color: t.secondary }}>
                    {goingCount} Going
                  </span>
                )}
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.stopPropagation()
                    recordEventEngagement(event.id, 'directions')
                  }}
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 10,
                    color: t.accentText,
                    border: `1px solid ${t.radiusBorder}`,
                    borderRadius: 999,
                    padding: '2px 7px',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Directions
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const placed = []
  let offset = 0
  const pushHeader = (key, label, promotedHeader) => {
    placed.push({
      kind: 'header',
      key,
      label,
      promotedHeader,
      height: HEADER_H,
      offset,
    })
    offset += HEADER_H
  }
  const pushCards = (list) => {
    for (const event of list) {
      const height = showsPoster(event) ? CARD_POSTER_H : CARD_H
      placed.push({ kind: 'card', key: event.id, event, height, offset })
      offset += height
    }
  }
  if (promoted.length) {
    pushHeader('promoted', 'Promoted', true)
    pushCards(promoted)
  }
  if (upcomingRest.length) {
    pushHeader('upcoming', `Upcoming · ${upcomingRest.length}`, false)
    pushCards(upcomingRest)
  }
  if (past.length) {
    pushHeader('past', `Past · ${past.length}`, false)
    pushCards(past)
  }
  const totalHeight = offset

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const update = () => {
      const top = Math.max(0, el.scrollTop - OVERSCAN_PX)
      const bottom = el.scrollTop + el.clientHeight + OVERSCAN_PX
      let start = 0
      while (start < placed.length && placed[start].offset + placed[start].height < top) start += 1
      let end = start
      while (end < placed.length && placed[end].offset < bottom) end += 1
      setWindowRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [placed.length, totalHeight, loading])

  const visible = placed.slice(windowRange.start, windowRange.end)

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#333', fontFamily: "'Bebas Neue'", fontSize: 20, letterSpacing: 2 }}>LOADING...</div>
    </div>
  )

  return (
    <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: isLight ? '#E5E5E5 #FFFFFF' : '#1A1A1A #0D0D0D' }}>
      {events.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center' }}>
          <div style={{ fontFamily: "'Bebas Neue'", fontSize: 22, color: '#333', letterSpacing: 2 }}>NO EVENTS FOUND</div>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: '#333', marginTop: 8 }}>Be the first to post a meet!</div>
        </div>
      ) : (
        <div style={{ position: 'relative', height: totalHeight }}>
          {visible.map((row) => (
            <div key={row.key} style={{ position: 'absolute', top: row.offset, left: 0, right: 0 }}>
              {row.kind === 'header' ? (
                <div style={{ padding: '12px 16px 8px', height: HEADER_H, boxSizing: 'border-box', fontFamily: "'DM Sans', sans-serif", fontSize: 10, fontWeight: 700, color: row.promotedHeader ? t.accentText : (isLight ? '#1F1F1F' : '#AFAFAF'), letterSpacing: 2, textTransform: 'uppercase', borderBottom: `1px solid ${row.promotedHeader ? t.border : (isLight ? '#E5E5E5' : '#141414')}` }}>
                  {row.label}
                </div>
              ) : (
                <EventCard event={row.event} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
