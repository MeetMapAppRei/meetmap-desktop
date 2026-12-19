import { useState, useEffect, useRef } from 'react'
import { supabase, fetchComments, postComment, updateEvent, setEventFeatured, fetchIsModerationAdmin, uploadEventPhoto, createEventUpdate, fetchEventById, recordEventEngagement, fetchOwnerEventEngagement } from '../lib/supabase'
import { displayTags, effectiveType, eventTypeLabel } from '../lib/eventDisplay.mjs'
import { useTheme } from '../lib/ThemeContext'
import { getEventQuality } from '../lib/eventQuality'
import ReportEventModal from './ReportEventModal'
import { formatEventWhen } from '../lib/formatEventWhen'
import { downloadCalendarEvent, getGoogleCalendarLink } from '../lib/calendarEvent'
import { ACCENT, CANCELED_RED, ON_ACCENT, TYPE_COLORS, themePalette } from '../lib/themePalette'
import { useDirectionsAppPreference } from '../lib/useDirectionsAppPreference'
import {
  buildEventLocationQuery,
  formatEventAddressLine,
  getDirectionsUrl,
} from '../lib/eventLocation'
import { areEventCoordsPlausible, geocodeAddress } from '../lib/geocode'
import {
  canPurchasePromotion,
  isEventPromoted,
  PROMOTION_PRICE_CENTS,
} from '../lib/eventPromotion.mjs'
import { startMeetPromotion } from '../lib/promoteCheckout'

const STATUS_META = {
  active: { label: 'Active', fg: '#7CFF6B', bg: '#7CFF6B22' },
  moved: { label: 'Moved', fg: '#00D4FF', bg: '#00D4FF22' },
  delayed: { label: 'Delayed', fg: '#FFD700', bg: '#FFD70022' },
  canceled: { label: 'Canceled', fg: CANCELED_RED, bg: '#EF444422' },
}

const inp = {
  width: '100%', background: '#22262E', border: '1px solid #262A32',
  borderRadius: 8, padding: '10px 13px', color: '#F4F5F7',
  fontFamily: "'DM Sans', sans-serif", fontSize: 13, outline: 'none',
  marginBottom: 12, colorScheme: 'dark',
}
const lbl = {
  fontFamily: "'DM Sans', sans-serif", fontSize: 11, color: '#9CA3AF',
  letterSpacing: 1, display: 'block', marginBottom: 4, textTransform: 'uppercase',
}

function EditModal({ event, user, onSaved, onCancel }) {
  const fileRef = useRef()
  const [form, setForm] = useState({
    title: event.title || '',
    type: event.type || 'meet',
    date: event.date || '',
    time: event.time || '',
    location: event.location || '',
    city: event.city || '',
    address: event.address || '',
    description: event.description || '',
    tags: (event.tags || []).join(', '),
    host: event.host || '',
    status: event.status || 'active',
    status_note: event.status_note || '',
  })
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(event.photo_url || null)
  const [coords, setCoords] = useState(event.lat && event.lng ? { lat: event.lat, lng: event.lng } : null)
  const [geocoding, setGeocoding] = useState(false)
  const [addressStatus, setAddressStatus] = useState(event.lat ? 'found' : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleAddressBlur = async () => {
    if (!form.address.trim()) return
    setGeocoding(true); setAddressStatus(''); setCoords(null)
    const result = await geocodeAddress(
      buildEventLocationQuery({
        address: form.address,
        location: form.location,
        city: form.city,
      }),
    ).catch(() => null)
    setCoords(result)
    setAddressStatus(result ? 'found' : 'notfound')
    setGeocoding(false)
  }

  const handleSave = async () => {
    const required = [
      { key: 'title', label: 'Event Name' },
      { key: 'date', label: 'Date' },
      { key: 'city', label: 'City, State' },
    ]
    const missing = required.filter((f) => !String(form[f.key] || '').trim())
    if (missing.length > 0) {
      setError(`Please complete: ${missing.map((m) => m.label).join(', ')}.`)
      return
    }
    setError(''); setSaving(true)
    try {
      let finalCoords = coords
      if (form.address.trim()) {
        const geocoded = await geocodeAddress(
          buildEventLocationQuery({
            address: form.address,
            location: form.location,
            city: form.city,
          }),
        ).catch(() => null)
        if (geocoded) finalCoords = geocoded
      }
      const tags = Array.isArray(form.tags)
        ? form.tags.map((t) => String(t || '').trim()).filter(Boolean)
        : String(form.tags || '').split(',').map(t => t.trim()).filter(Boolean)
      const updates = {
        title: form.title, type: form.type, date: form.date, time: form.time,
        location: form.location, city: form.city, address: form.address,
        description: form.description, tags, host: form.host,
        status: form.status,
        status_note: form.status_note,
        lat: finalCoords?.lat || null, lng: finalCoords?.lng || null,
      }
      if (photo) {
        const photoUrl = await uploadEventPhoto(photo, event.id)
        updates.photo_url = photoUrl
      }
      const updated = await updateEvent(event.id, updates)
      onSaved(updated)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div onClick={e => e.target === e.currentTarget && onCancel()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', zIndex: 100010, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 560, background: '#181B20', borderRadius: 16, border: '1px solid #262A32', overflow: 'hidden', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ padding: '24px 28px 32px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
            <div style={{ fontFamily: "'Bebas Neue'", fontSize: 26, letterSpacing: 2, color: ACCENT }}>EDIT EVENT</div>
            <button onClick={onCancel} style={{ background: 'none', border: 'none', color: '#555', fontSize: 24, cursor: 'pointer' }}>×</button>
          </div>

          {error && <div style={{ background: '#1A0A0A', border: '1px solid #FF353544', borderRadius: 8, padding: '10px 14px', marginBottom: 14, color: '#FF6060', fontFamily: "'DM Sans'", fontSize: 13 }}>{error}</div>}

          {/* Photo */}
          <label style={lbl}>Event Photo</label>
          <div onClick={() => fileRef.current.click()} style={{ border: '2px dashed #1E1E1E', borderRadius: 10, marginBottom: 14, height: photoPreview ? 160 : 80, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#111' }}>
            {photoPreview
              ? <img src={photoPreview} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="preview" />
              : <div style={{ textAlign: 'center' }}><div style={{ fontSize: 24 }}>📸</div><div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: '#444' }}>Click to change photo</div></div>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={e => { const f = e.target.files[0]; if (f) { setPhoto(f); setPhotoPreview(URL.createObjectURL(f)) } }} style={{ display: 'none' }} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px' }}>
            <div>
              <label style={lbl}>Event Type</label>
              <select style={{ ...inp, appearance: 'none' }} value={form.type} onChange={e => set('type', e.target.value)}>
                <option value="meet">Meet</option>
                <option value="car show">Car Show</option>
                <option value="track day">Track Day</option>
                <option value="cruise">Cruise</option>
              </select>

              <label style={lbl}>Event Name *</label>
              <input style={inp} value={form.title} onChange={e => set('title', e.target.value)} placeholder="Sunday Funday Car Meet" />

              <label style={lbl}>Hosted By</label>
              <input style={inp} value={form.host} onChange={e => set('host', e.target.value)} placeholder="Your crew or org" />

              <label style={lbl}>Tags (comma separated)</label>
              <input style={inp} value={form.tags} onChange={e => set('tags', e.target.value)} placeholder="JDM, Stance, All Welcome" />

              <label style={lbl}>Event Status</label>
              <select style={{ ...inp, appearance: 'none' }} value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="active">Active</option>
                <option value="moved">Moved</option>
                <option value="delayed">Delayed</option>
                <option value="canceled">Canceled</option>
              </select>
            </div>

            <div>
              <label style={lbl}>Street Address</label>
              <input
                style={{ ...inp, marginBottom: 4, borderColor: addressStatus === 'found' ? `${ACCENT}55` : '#262A32' }}
                value={form.address}
                onChange={e => { set('address', e.target.value); setAddressStatus(''); setCoords(null) }}
                onBlur={handleAddressBlur}
                placeholder="123 Main St, City, ST"
              />
              <div style={{ fontFamily: "'DM Sans'", fontSize: 11, height: 18, marginBottom: 10 }}>
                {geocoding && <span style={{ color: '#444' }}>🔍 Looking up...</span>}
                {!geocoding && addressStatus === 'found' && <span style={{ color: ACCENT }}>✓ Address found</span>}
                {!geocoding && addressStatus === 'notfound' && <span style={{ color: '#FF9944' }}>⚠️ Not found</span>}
              </div>

              <label style={lbl}>Venue / Spot Name (optional)</label>
              <input style={inp} value={form.location} onChange={e => set('location', e.target.value)} placeholder="AutoZone Parking" />

              <label style={lbl}>City, State *</label>
              <input style={inp} value={form.city} onChange={e => set('city', e.target.value)} placeholder="Riverside, CA" />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div><label style={lbl}>Date *</label><input style={inp} type="date" value={form.date} onChange={e => set('date', e.target.value)} /></div>
                <div><label style={lbl}>Time</label><input style={inp} type="time" value={form.time} onChange={e => set('time', e.target.value)} /></div>
              </div>

              <label style={lbl}>Details</label>
              <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={3} placeholder="What's the vibe?" style={{ ...inp, resize: 'none' }} />

              <label style={lbl}>Status Note</label>
              <input style={inp} value={form.status_note} onChange={e => set('status_note', e.target.value)} placeholder="Optional: New address or timing update" />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button onClick={onCancel} style={{ flex: 1, background: 'transparent', color: '#666', border: '1px solid #222', borderRadius: 10, padding: 12, fontFamily: "'Bebas Neue'", fontSize: 17, cursor: 'pointer' }}>
              CANCEL
            </button>
            <button onClick={handleSave} disabled={saving} style={{ flex: 2, background: saving ? '#22262E' : ACCENT, color: saving ? '#9CA3AF' : ON_ACCENT, border: 'none', borderRadius: 10, padding: 12, fontFamily: "'Bebas Neue'", fontSize: 18, letterSpacing: 1.5, cursor: saving ? 'default' : 'pointer' }}>
              {saving ? 'SAVING...' : 'SAVE CHANGES'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function EventDetail({
  event: initialEvent,
  user,
  saved = false,
  onToggleSaved,
  onClose,
  onAuthNeeded,
  onDeleted,
  onUpdated,
  onPrevious,
  onNext,
  eventPosition,
  canFeaturePinHint = false,
}) {
  const [event, setEvent] = useState(initialEvent)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [posting, setPosting] = useState(false)
  const [postingUpdate, setPostingUpdate] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(false)
  const [updateMessage, setUpdateMessage] = useState('')
  const [updateError, setUpdateError] = useState('')
  const [showReport, setShowReport] = useState(false)
  const [expandedPhoto, setExpandedPhoto] = useState(false)
  const [calendarMenuOpen, setCalendarMenuOpen] = useState(false)
  const [engagement, setEngagement] = useState(null)
  const [featuring, setFeaturing] = useState(false)
  const [promoting, setPromoting] = useState(false)
  const [promoteError, setPromoteError] = useState('')
  const [promoteNotice, setPromoteNotice] = useState('')
  const [isModerationAdmin, setIsModerationAdmin] = useState(false)
  const canFeaturePin = Boolean(canFeaturePinHint || isModerationAdmin)
  const coordRepairRef = useRef(null)

  const { isLight } = useTheme()
  const colors = themePalette(isLight)
  const directionsApp = useDirectionsAppPreference()

  const color = TYPE_COLORS[effectiveType(event)] || TYPE_COLORS.meet
  const statusKey = ['active', 'moved', 'delayed', 'canceled'].includes(String(event.status || '').toLowerCase())
    ? String(event.status).toLowerCase()
    : 'active'
  const statusMeta = STATUS_META[statusKey]
  const quality = getEventQuality(event)
  const directionsUrl = getDirectionsUrl(event, { app: directionsApp })
  const when = formatEventWhen(event)
  const googleCalUrl = getGoogleCalendarLink(event)
  const isOwner = user && event.user_id === user.id

  useEffect(() => {
    if (!event?.id) return undefined
    let cancelled = false
    recordEventEngagement(event.id, 'open').finally(() => {
      if (cancelled || !isOwner) return
      fetchOwnerEventEngagement(event.id).then((counts) => {
        if (!cancelled) setEngagement(counts)
      })
    })
    return () => {
      cancelled = true
    }
  }, [event?.id, isOwner])

  useEffect(() => {
    let cancelled = false
    if (!user?.id) {
      setIsModerationAdmin(false)
      return undefined
    }
    fetchIsModerationAdmin(user.id).then((ok) => {
      if (!cancelled) setIsModerationAdmin(ok)
    })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const toggleFeatured = async () => {
    if (!event?.id || featuring || !canFeaturePin) return
    setFeaturing(true)
    try {
      const updated = await setEventFeatured(event.id, !event.featured)
      const next = { ...event, ...updated }
      setEvent(next)
      onUpdated?.(next)
    } catch (error) {
      console.error(error)
    } finally {
      setFeaturing(false)
    }
  }

  const promoteMeet = async () => {
    if (!event?.id || promoting) return
    if (!user) return onAuthNeeded?.()
    setPromoteError('')
    setPromoting(true)
    try {
      await startMeetPromotion(event.id)
    } catch (error) {
      setPromoteError(error.message || 'Could not start checkout.')
      setPromoting(false)
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined' || !event?.id) return undefined
    const params = new URLSearchParams(window.location.search)
    const status = params.get('promoted')
    if (status !== 'success' && status !== 'cancel') return undefined
    params.delete('promoted')
    const nextSearch = params.toString()
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`,
    )
    if (status === 'cancel') {
      setPromoteNotice('Promotion checkout canceled.')
      return undefined
    }
    setPromoteNotice('Payment received. Promotion turns on after Stripe confirms it.')
    let cancelled = false
    fetchEventById(event.id)
      .then((fresh) => {
        if (cancelled || !fresh) return
        const next = { ...event, ...fresh }
        setEvent(next)
        onUpdated?.(next)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [event?.id])

  useEffect(() => {
    setEvent(initialEvent)
    setExpandedPhoto(false)
    setEditing(false)
    setConfirmDelete(false)
    setUpdateMessage('')
    setUpdateError('')
    setCalendarMenuOpen(false)
  }, [initialEvent])

  useEffect(() => {
    if (!initialEvent?.id || typeof initialEvent.description === 'string') return undefined
    let cancelled = false
    fetchEventById(initialEvent.id)
      .then((full) => {
        if (cancelled || !full) return
        setEvent((current) =>
          current?.id === full.id ? { ...current, description: full.description || '' } : current,
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [initialEvent])

  useEffect(() => {
    if (editing || areEventCoordsPlausible(event)) return
    if (coordRepairRef.current === event.id) return
    const query = buildEventLocationQuery(event)
    if (!query) return
    coordRepairRef.current = event.id
    let cancelled = false
    geocodeAddress(query)
      .then(async (fixed) => {
        if (cancelled || !fixed) return
        const next = { ...event, lat: fixed.lat, lng: fixed.lng }
        setEvent(next)
        if (isOwner) {
          try {
            const updated = await updateEvent(event.id, { lat: fixed.lat, lng: fixed.lng })
            onUpdated?.(updated || next)
          } catch {
            onUpdated?.(next)
          }
        } else {
          onUpdated?.(next)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [editing, event, isOwner, onUpdated])

  const overlayBg = isLight ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.72)'
  const panelBg = colors.panel
  const panelBorder = colors.panelBorder
  const titleText = colors.text
  const bodyText = colors.secondary
  const muted = colors.muted
  const muted2 = colors.muted2
  const divider = colors.border
  const closeBg = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.6)'
  const closeColor = isLight ? '#333' : colors.text
  const inputBg = colors.input
  const inputBorder = colors.inputBorder
  const inputText = colors.text
  const shareBg = isLight ? colors.chipBg : colors.inset
  const shareBorder = colors.border
  const shareText = colors.muted

  useEffect(() => {
    fetchComments(event.id).then(setComments).catch(console.error)
  }, [event.id])

  const handleComment = async () => {
    if (!user) return onAuthNeeded()
    if (!commentText.trim()) return
    setPosting(true)
    try {
      const c = await postComment(event.id, user.id, commentText.trim())
      setComments(p => [...p, c])
      setCommentText('')
    } catch (e) { console.error(e) }
    finally { setPosting(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await supabase.from('events').delete().eq('id', event.id)
      onDeleted(event.id)
    } catch (e) { console.error(e); setDeleting(false); setConfirmDelete(false) }
  }

  const handleShare = async () => {
    const url = new URL(window.location.href)
    url.searchParams.set('event', event.id)
    const eventUrl = url.toString()
    try {
      if (navigator.share) {
        await navigator.share({
          title: event.title || 'Meet Map event',
          text: event.title || 'Check out this event on Meet Map',
          url: eventUrl,
        })
      } else {
        await navigator.clipboard.writeText(eventUrl)
      }
    } catch {
      try { await navigator.clipboard.writeText(eventUrl) } catch {}
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const handlePostUpdate = async () => {
    const message = updateMessage.trim()
    if (!message) return
    if (!user) return onAuthNeeded()
    setPostingUpdate(true)
    setUpdateError('')
    try {
      const row = await createEventUpdate(event.id, user.id, message)
      const updatedEvent = {
        ...event,
        latest_update_id: row.id,
        latest_update_message: row.message,
        latest_update_created_at: row.created_at,
      }
      setEvent(updatedEvent)
      onUpdated?.(updatedEvent)
      setUpdateMessage('')
    } catch (e) {
      setUpdateError(e.message || 'Failed to post update')
    } finally {
      setPostingUpdate(false)
    }
  }

  return (
    <>
      {editing && (
        <EditModal
          event={event}
          user={user}
          onSaved={(updated) => {
            setEvent(updated)
            setEditing(false)
            onUpdated?.(updated)
          }}
          onCancel={() => setEditing(false)}
        />
      )}

      <div
        onClick={e => e.target === e.currentTarget && onClose()}
        style={{ position: 'fixed', inset: 0, background: overlayBg, zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
      >
        <div style={{ width: '100%', maxWidth: 720, background: panelBg, borderRadius: 16, border: `1px solid ${panelBorder}`, overflow: 'hidden', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

          {/* Hero */}
          <div
            onClick={() => event.photo_url && setExpandedPhoto(true)}
            style={{
              position: 'relative',
              height: event.photo_url ? 320 : 'auto',
              background: isLight ? '#F2F2F2' : '#0B0B0B',
              cursor: event.photo_url ? 'zoom-in' : 'default',
            }}
            title={event.photo_url ? 'Click to expand flyer' : undefined}
          >
            {event.photo_url && (
              <img
                src={event.photo_url}
                style={{ width: '100%', height: 320, objectFit: 'contain', background: isLight ? '#F2F2F2' : '#0B0B0B' }}
                alt=""
              />
            )}
            {event.photo_url && (
              <div style={{ position: 'absolute', left: 14, bottom: 14, background: closeBg, color: closeColor, borderRadius: 999, padding: '6px 10px', fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 700 }}>
                Click to expand
              </div>
            )}
            <div style={{ height: 4, background: color }} />
            <button onClick={(e) => { e.stopPropagation(); onClose() }} style={{ position: 'absolute', top: 14, right: 14, background: closeBg, border: 'none', color: closeColor, fontSize: 20, width: 34, height: 34, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex' }}>
            {/* Left — event info */}
            <div style={{ flex: 1, padding: '24px 28px', color: bodyText }}>
              <span style={{ fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 700, color, background: color + '22', padding: '3px 10px', borderRadius: 20 }}>{eventTypeLabel(event)}</span>
              {statusKey !== 'active' && (
                <span style={{ marginLeft: 8, fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 700, color: statusMeta.fg, background: statusMeta.bg, padding: '3px 10px', borderRadius: 20, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  {statusMeta.label}
                </span>
              )}
              {quality && (
                <span
                  style={{
                    marginLeft: 8,
                    fontFamily: "'DM Sans'",
                    fontSize: 11,
                    fontWeight: 700,
                    color: quality.fg,
                    background: quality.bg,
                    padding: '3px 10px',
                    borderRadius: 20,
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                  }}
                  title={`${quality.label} (${quality.score}/100)`}
                >
                  {quality.short}
                </span>
              )}
              <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 36, letterSpacing: 2, marginTop: 10, marginBottom: 8, lineHeight: 1, color: titleText }}>{event.title}</h1>
              {(onPrevious || onNext) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <button
                    type="button"
                    onClick={onPrevious}
                    disabled={!onPrevious}
                    style={{
                      flex: 1,
                      background: shareBg,
                      color: onPrevious ? shareText : muted,
                      border: `1px solid ${shareBorder}`,
                      borderRadius: 999,
                      padding: '8px 10px',
                      fontFamily: "'DM Sans'",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: onPrevious ? 'pointer' : 'default',
                      opacity: onPrevious ? 1 : 0.5,
                    }}
                  >
                    ← Previous
                  </button>
                  {eventPosition && (
                    <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: muted, whiteSpace: 'nowrap' }}>
                      {eventPosition.current} of {eventPosition.total}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onNext}
                    disabled={!onNext}
                    style={{
                      flex: 1,
                      background: shareBg,
                      color: onNext ? shareText : muted,
                      border: `1px solid ${shareBorder}`,
                      borderRadius: 999,
                      padding: '8px 10px',
                      fontFamily: "'DM Sans'",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: onNext ? 'pointer' : 'default',
                      opacity: onNext ? 1 : 0.5,
                    }}
                  >
                    Next →
                  </button>
                </div>
              )}
              {statusKey !== 'active' && (
                <div style={{ marginBottom: 10, border: `1px solid ${statusMeta.fg}66`, background: statusMeta.bg, color: statusMeta.fg, borderRadius: 8, padding: '8px 10px', fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600 }}>
                  {statusMeta.label}{event.status_note ? `: ${event.status_note}` : ''}
                </div>
              )}

              <div style={{ fontFamily: "'DM Sans'", fontSize: 14, color: muted2, marginBottom: 6 }}>📍 {formatEventAddressLine(event)}</div>
              {when.text && (
                <div style={{ fontFamily: "'DM Sans'", fontSize: 14, color: when.isToday ? colors.accent : colors.text, fontWeight: 700, marginBottom: 6 }}>
                  {when.text}
                </div>
              )}
              {event.host && <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: muted2, marginBottom: 14 }}>🎤 Hosted by <span style={{ color: isLight ? '#353535' : '#E0E0E0' }}>{event.host}</span></div>}

              {event.tags?.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  {displayTags(event.tags, 8).map(t => <span key={t} style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, border: `1px solid ${color}55`, color: isLight ? '#D1491A' : color, background: color + '1A', margin: '2px', fontFamily: "'DM Sans'" }}>{t}</span>)}
                </div>
              )}

              {event.description && <p style={{ fontFamily: "'DM Sans'", fontSize: 14, color: muted2, lineHeight: 1.7, marginBottom: 20 }}>{event.description}</p>}
              {event.latest_update_message && (
                <div style={{ marginBottom: 14, border: `1px solid ${isLight ? '#F0C3B3' : '#3A241C'}`, background: isLight ? '#FFF3ED' : '#1A110D', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: isLight ? '#D1491A' : '#FF8A5C', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>Host update</div>
                  <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: isLight ? '#444' : '#D8D8D8', lineHeight: 1.5 }}>{event.latest_update_message}</div>
                </div>
              )}

              {/* Report button (opens modal) */}
              {!isOwner && (
                <div style={{ marginBottom: 12 }}>
                  <button
                    onClick={() => {
                      if (!user) return onAuthNeeded()
                      setShowReport(true)
                    }}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: `1px solid ${shareBorder}`,
                      borderRadius: 8,
                      padding: '10px 12px',
                      fontFamily: "'Bebas Neue'",
                      fontSize: 16,
                      letterSpacing: 1.2,
                      cursor: 'pointer',
                      color: isLight ? '#444' : '#aaa',
                    }}
                  >
                    🚩 REPORT EVENT
                  </button>
                </div>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                <button
                  onClick={onToggleSaved}
                  style={{
                    flex: 1,
                    background: saved ? colors.accentWashStrong : shareBg,
                    color: saved ? colors.accentSoft : shareText,
                    border: `1px solid ${saved ? colors.accent : shareBorder}`,
                    borderRadius: 8,
                    padding: 12,
                    fontFamily: "'Bebas Neue'",
                    fontSize: 15,
                    cursor: 'pointer',
                  }}
                >
                  {saved ? '★ SAVED' : '☆ SAVE'}
                </button>
                <button onClick={handleShare} style={{ flex: 1, background: shareBg, color: copied ? '#7CFF6B' : shareText, border: `1px solid ${shareBorder}`, borderRadius: 8, padding: 12, fontFamily: "'Bebas Neue'", fontSize: 15, cursor: 'pointer' }}>
                  {copied ? '✓ COPIED!' : '🔗 SHARE'}
                </button>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => recordEventEngagement(event.id, 'directions')}
                  style={{
                    flex: 1,
                    background: shareBg,
                    color: colors.accentText,
                    border: `1px solid ${shareBorder}`,
                    borderRadius: 8,
                    padding: 12,
                    fontFamily: "'Bebas Neue'",
                    fontSize: 15,
                    textDecoration: 'none',
                    textAlign: 'center',
                  }}
                >
                  📍 DIRECTIONS
                </a>
              </div>

              <div style={{ position: 'relative', marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => setCalendarMenuOpen((open) => !open)}
                  disabled={!googleCalUrl}
                  style={{
                    width: '100%',
                    background: shareBg,
                    color: googleCalUrl ? shareText : muted,
                    border: `1px solid ${shareBorder}`,
                    borderRadius: 8,
                    padding: 12,
                    fontFamily: "'Bebas Neue'",
                    fontSize: 15,
                    letterSpacing: 1,
                    cursor: googleCalUrl ? 'pointer' : 'not-allowed',
                  }}
                >
                  ADD TO CALENDAR
                </button>
                {calendarMenuOpen && googleCalUrl && (
                  <div style={{ marginTop: 8, background: colors.panel, border: `1px solid ${colors.border}`, borderRadius: 8, overflow: 'hidden' }}>
                    <button
                      type="button"
                      onClick={() => {
                        downloadCalendarEvent(event)
                        setCalendarMenuOpen(false)
                      }}
                      style={{ display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderBottom: `1px solid ${colors.border}`, padding: '12px 14px', color: colors.text, fontFamily: "'DM Sans', sans-serif", fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
                    >
                      Download .ics
                    </button>
                    <a
                      href={googleCalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setCalendarMenuOpen(false)}
                      style={{ display: 'block', padding: '12px 14px', color: colors.text, fontFamily: "'DM Sans', sans-serif", fontSize: 14, fontWeight: 600, textDecoration: 'none' }}
                    >
                      Google Calendar
                    </a>
                  </div>
                )}
              </div>

              {canFeaturePin && (
                <button
                  type="button"
                  onClick={toggleFeatured}
                  disabled={featuring}
                  style={{
                    width: '100%',
                    marginBottom: 8,
                    background: event.featured ? colors.accentWash : 'transparent',
                    color: colors.accentText,
                    border: `1px solid ${colors.accent}`,
                    borderRadius: 8,
                    padding: '10px',
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: featuring ? 'default' : 'pointer',
                  }}
                >
                  {event.featured ? 'Remove featured pin' : 'Feature this pin'}
                </button>
              )}

              {isOwner && (
                <div style={{ marginBottom: 8 }}>
                  {promoteNotice ? (
                    <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 12, color: colors.secondary, marginBottom: 8 }}>
                      {promoteNotice}
                    </div>
                  ) : null}
                  {isEventPromoted(event) ? (
                    <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 13, color: colors.accentText, fontWeight: 700, marginBottom: 8 }}>
                      This meet is promoted{event.featured_until ? ` through ${event.featured_until}` : ''}.
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={promoteMeet}
                        disabled={promoting || !canPurchasePromotion(event).ok}
                        style={{
                          width: '100%',
                          marginBottom: 6,
                          background: ACCENT,
                          color: '#fff',
                          border: 'none',
                          borderRadius: 8,
                          padding: '10px',
                          fontFamily: "'DM Sans', sans-serif",
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: promoting || !canPurchasePromotion(event).ok ? 'default' : 'pointer',
                          opacity: canPurchasePromotion(event).ok ? 1 : 0.7,
                        }}
                      >
                        {promoting
                          ? 'Opening checkout…'
                          : `Promote this meet · $${(PROMOTION_PRICE_CENTS / 100).toFixed(2)}`}
                      </button>
                      <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 12, color: colors.secondary, marginBottom: 8 }}>
                        {canPurchasePromotion(event).ok
                          ? 'Larger pin, Promoted badge, and top placement through the meet date. Available within 14 days of the meet.'
                          : canPurchasePromotion(event).reason}
                      </div>
                      {promoteError ? (
                        <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 12, color: CANCELED_RED, marginBottom: 8 }}>
                          {promoteError}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              )}

              {/* Owner controls */}
              {isOwner && (
                <div style={{ marginBottom: 8 }}>
                  {engagement && (
                    <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 13, color: colors.secondary, marginBottom: 8 }}>
                      {engagement.opens} opens · {engagement.directions} direction taps
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <input
                      value={updateMessage}
                      onChange={e => setUpdateMessage(e.target.value)}
                      placeholder="Post update for saved attendees..."
                      maxLength={220}
                      style={{ flex: 1, background: inputBg, border: `1px solid ${inputBorder}`, borderRadius: 8, padding: '8px 10px', color: inputText, fontFamily: "'DM Sans'", fontSize: 12, outline: 'none' }}
                    />
                    <button
                      onClick={handlePostUpdate}
                      disabled={postingUpdate || !updateMessage.trim()}
                      style={{ background: postingUpdate || !updateMessage.trim() ? '#22262E' : ACCENT, color: postingUpdate || !updateMessage.trim() ? '#9CA3AF' : ON_ACCENT, border: 'none', borderRadius: 8, padding: '0 12px', fontFamily: "'Bebas Neue'", fontSize: 14, letterSpacing: 0.8, cursor: postingUpdate || !updateMessage.trim() ? 'default' : 'pointer' }}
                    >
                      {postingUpdate ? 'POSTING...' : 'POST UPDATE'}
                    </button>
                  </div>
                  {updateError && <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: '#FF7A7A', marginBottom: 8 }}>{updateError}</div>}
                  <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    onClick={() => setEditing(true)}
                    style={{ flex: 1, background: shareBg, color: isLight ? '#444' : '#888', border: `1px solid ${shareBorder}`, borderRadius: 8, padding: 10, fontFamily: "'Bebas Neue'", fontSize: 14, cursor: 'pointer', letterSpacing: 1 }}
                  >
                    ✏️ EDIT EVENT
                  </button>
                  {!confirmDelete ? (
                    <button
                      onClick={() => setConfirmDelete(true)}
                      style={{ flex: 1, background: 'transparent', color: isLight ? '#444' : '#444', border: `1px solid ${isLight ? '#E5E5E5' : '#1A1A1A'}`, borderRadius: 8, padding: 10, fontFamily: "'Bebas Neue'", fontSize: 14, cursor: 'pointer', letterSpacing: 1 }}
                    >
                      🗑 DELETE
                    </button>
                  ) : (
                    <div style={{ flex: 1, background: '#1A0A0A', border: '1px solid #FF353533', borderRadius: 8, padding: '8px 12px' }}>
                      <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: '#FF6060', textAlign: 'center', marginBottom: 8 }}>Are you sure?</div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => setConfirmDelete(false)} style={{ flex: 1, background: '#141414', color: '#888', border: '1px solid #222', borderRadius: 6, padding: '6px', cursor: 'pointer', fontFamily: "'Bebas Neue'", fontSize: 13 }}>CANCEL</button>
                        <button onClick={handleDelete} disabled={deleting} style={{ flex: 1, background: '#FF3535', color: '#fff', border: 'none', borderRadius: 6, padding: '6px', cursor: 'pointer', fontFamily: "'Bebas Neue'", fontSize: 13 }}>{deleting ? '...' : 'DELETE'}</button>
                      </div>
                    </div>
                  )}
                  </div>
                </div>
              )}
            </div>

            {/* Right — comments */}
            <div style={{ width: 280, borderLeft: `1px solid ${divider}`, display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '20px 16px 12px', fontFamily: "'Bebas Neue'", fontSize: 16, letterSpacing: 2, color: isLight ? '#2F2F2F' : '#B8B8B8', borderBottom: `1px solid ${divider}` }}>
                COMMENTS <span style={{ color }}>{comments.length || ''}</span>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
                {comments.length === 0 && <div style={{ color: isLight ? '#555' : '#333', fontSize: 13, fontFamily: "'DM Sans'", textAlign: 'center', paddingTop: 20 }}>No comments yet</div>}
                {comments.map(c => (
                  <div key={c.id} style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 4, alignItems: 'center' }}>
                      <div style={{ width: 24, height: 24, borderRadius: '50%', background: color + '33', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Bebas Neue'", fontSize: 12, color, flexShrink: 0 }}>
                        {(c.profiles?.username || 'U')[0].toUpperCase()}
                      </div>
                      <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: isLight ? '#3F3F3F' : '#aaa' }}>{c.profiles?.username || 'Anonymous'}</span>
                    </div>
                    <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: isLight ? '#4A4A4A' : '#B8B8B8', paddingLeft: 32, lineHeight: 1.5 }}>{c.text}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding: '12px 16px', borderTop: `1px solid ${divider}`, display: 'flex', gap: 8 }}>
                <input
                  placeholder={user ? 'Add comment...' : 'Log in to comment'}
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleComment()}
                  disabled={!user}
                  style={{ flex: 1, background: inputBg, border: `1px solid ${inputBorder}`, borderRadius: 6, padding: '8px 10px', color: inputText, fontSize: 12, outline: 'none' }}
                />
                <button onClick={user ? handleComment : onAuthNeeded} disabled={posting} style={{ background: color, color: ON_ACCENT, border: 'none', borderRadius: 6, padding: '0 12px', fontFamily: "'Bebas Neue'", fontSize: 14, cursor: 'pointer' }}>
                  {posting ? '...' : 'POST'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showReport && (
        <ReportEventModal
          event={event}
          user={user}
          onAuthNeeded={onAuthNeeded}
          onClose={() => setShowReport(false)}
        />
      )}

      {expandedPhoto && event.photo_url && (
        <div
          onClick={() => setExpandedPhoto(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100020,
            background: 'rgba(0,0,0,0.96)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            cursor: 'zoom-out',
          }}
        >
          <img
            src={event.photo_url}
            alt={event.title}
            style={{ width: '100%', height: '100%', maxWidth: 1100, maxHeight: '92vh', objectFit: 'contain' }}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setExpandedPhoto(false)
            }}
            style={{
              position: 'fixed',
              top: 18,
              right: 18,
              zIndex: 100021,
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.16)',
              color: '#fff',
              fontSize: 26,
              cursor: 'pointer',
            }}
            aria-label="Close expanded flyer"
          >
            ×
          </button>
        </div>
      )}
    </>
  )
}
