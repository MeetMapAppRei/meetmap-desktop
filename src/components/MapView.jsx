import { useEffect, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { ACCENT } from '../lib/themePalette'
import { installEventLayers, syncEventLayers } from '../lib/eventMapLayers'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN

export default function MapView({ events, selectedEvent, hoveredEvent, onEventClick, centerOn }) {
  const mapRef = useRef()
  const mapInstance = useRef()
  const eventsRef = useRef(events)
  const onEventClickRef = useRef(onEventClick)
  eventsRef.current = events
  onEventClickRef.current = onEventClick

  useEffect(() => {
    if (!MAPBOX_TOKEN) return
    mapboxgl.accessToken = MAPBOX_TOKEN
    mapInstance.current = new mapboxgl.Map({
      container: mapRef.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [-98.5795, 39.8283],
      zoom: 4,
    })
    mapInstance.current.addControl(new mapboxgl.NavigationControl(), 'bottom-right')
    mapInstance.current.addControl(new mapboxgl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'bottom-right')
    mapInstance.current.on('load', () => {
      const map = mapInstance.current
      if (!map) return
      installEventLayers(map, {
        getEvent: (id) => eventsRef.current.find((event) => String(event.id) === String(id)),
        onSelect: (event) => onEventClickRef.current?.(event),
      })
      syncEventLayers(map, eventsRef.current)
      map.resize()
    })
    const resizeObserver = new ResizeObserver(() => {
      mapInstance.current?.resize()
    })
    if (mapRef.current) resizeObserver.observe(mapRef.current)
    return () => {
      resizeObserver.disconnect()
      mapInstance.current?.remove()
    }
  }, [])

  useEffect(() => {
    if (!mapInstance.current) return
    syncEventLayers(mapInstance.current, events)
  }, [events])

  // Only fly to selected event (not hovered — causes pins to fly away)
  useEffect(() => {
    if (!selectedEvent?.lat || !selectedEvent?.lng || !mapInstance.current) return
    mapInstance.current.flyTo({ center: [selectedEvent.lng, selectedEvent.lat], zoom: 13, speed: 1.2 })
  }, [selectedEvent])

  useEffect(() => {
    if (!centerOn || !mapInstance.current) return
    mapInstance.current.flyTo({ center: [centerOn.lng, centerOn.lat], zoom: 13, speed: 1.2 })
  }, [centerOn])

  if (!MAPBOX_TOKEN) return (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0D0D0D' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontFamily: "'Bebas Neue'", fontSize: 28, color: ACCENT, marginBottom: 8 }}>MAP SETUP NEEDED</div>
        <div style={{ color: '#555', fontSize: 14 }}>Add VITE_MAPBOX_TOKEN to your .env file</div>
      </div>
    </div>
  )

  return <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
}
