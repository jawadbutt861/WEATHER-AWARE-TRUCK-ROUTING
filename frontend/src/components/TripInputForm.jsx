import { useState, useRef, useEffect, useId } from 'react'
import { Truck, MapPin, Calendar, Weight, Ruler, Search, Loader2, LocateFixed, Clock } from 'lucide-react'
import { kgToLbs } from '../riskColors'
import { autocompleteCities } from '../api/routingApi'

const pad = (n) => String(n).padStart(2, '0')

function nextHour() {
  const d = new Date()
  d.setHours(d.getHours() + 1, 0, 0, 0)
  return d
}

function toLocalInput(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

const DEMO_TRIPS = [
  { label: '🛣️ Normal Trip',           origin: 'Karachi',  destination: 'Lahore',    load_weight: 20000, interval_miles: '25' },
  { label: '💨 Heavy Load + Wind Test', origin: 'Karachi',  destination: 'Islamabad', load_weight: 45000, interval_miles: '10' },
  { label: '❄️ Northern Snow Corridor', origin: 'Lahore',   destination: 'Peshawar',  load_weight: 35000, interval_miles: '25' },
]

const GEO_PERMISSION_DENIED = 1
const GEO_TIMEOUT = 3

const WEIGHT_PRESETS = [
  { lbs: 15000 },
  { lbs: 35000 },
  { lbs: 45000 },
]

function LocationInput({
  label, value, onChange, placeholder, onGeolocate, error, locationError, isLocating,
}) {
  const [suggestions, setSuggestions] = useState([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [activeSuggestion, setActiveSuggestion] = useState(-1)
  const timer = useRef(null)
  const requestId = useRef(0)
  const wrapper = useRef(null)
  const listId = useId()

  async function fetchSuggestions(q, currentRequest) {
    setSearching(true)
    try {
      const cities = await autocompleteCities(q)
      if (currentRequest !== requestId.current) return
      setSuggestions(cities)
      setActiveSuggestion(-1)
      setSearchError('')
      setOpen(true)
    } catch {
      if (currentRequest !== requestId.current) return
      setSuggestions([])
      setSearchError('City search is unavailable. Try again later.')
      setOpen(false)
    } finally {
      if (currentRequest === requestId.current) setSearching(false)
    }
  }

  function handleChange(e) {
    const query = e.target.value
    onChange(query)
    const currentRequest = ++requestId.current
    clearTimeout(timer.current)
    setSuggestions([])
    setActiveSuggestion(-1)
    setSearchError('')
    setSearching(false)
    if (query.trim().length < 2) {
      setOpen(false)
      return
    }
    setOpen(true)
    timer.current = setTimeout(() => fetchSuggestions(query.trim(), currentRequest), 350)
  }

  function pick(s) {
    ++requestId.current
    clearTimeout(timer.current)
    onChange(s)
    setSuggestions([])
    setActiveSuggestion(-1)
    setSearching(false)
    setSearchError('')
    setOpen(false)
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!suggestions.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActiveSuggestion((index) => (index + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setActiveSuggestion((index) => (index <= 0 ? suggestions.length - 1 : index - 1))
    } else if (e.key === 'Enter' && open && activeSuggestion >= 0) {
      e.preventDefault()
      pick(suggestions[activeSuggestion])
    }
  }

  useEffect(() => {
    const outside = (e) => {
      if (wrapper.current && !wrapper.current.contains(e.target)) {
        ++requestId.current
        clearTimeout(timer.current)
        setActiveSuggestion(-1)
        setSearching(false)
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', outside)
    return () => {
      document.removeEventListener('mousedown', outside)
      clearTimeout(timer.current)
      ++requestId.current
    }
  }, [])

  return (
    <div className="field autocomplete-wrap" ref={wrapper}>
      <span className="field-label"><MapPin size={14} /> {label}</span>
      <div className="input-row">
        <input
          type="text" style={{ minHeight: 44, fontSize: 16 }}
          placeholder={placeholder} value={value}
          onChange={handleChange} onKeyDown={handleKeyDown}
          onFocus={() => suggestions.length && setOpen(true)}
          role="combobox" aria-label={label} aria-invalid={Boolean(error)}
          aria-autocomplete="list" aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeSuggestion >= 0 ? `${listId}-${activeSuggestion}` : undefined}
          aria-describedby={[
            `${listId}-hint`,
            error ? `${listId}-error` : null,
            locationError ? `${listId}-location-error` : null,
          ].filter(Boolean).join(' ')}
          aria-errormessage={error ? `${listId}-error` : undefined}
          autoComplete="off"
        />
        {onGeolocate && (
          <button type="button" className="btn-icon geo-btn" onClick={onGeolocate}
            title={isLocating ? 'Finding your city' : 'Use current location'}
            aria-label={isLocating ? 'Finding your city' : 'Use current location'}
            disabled={isLocating}>
            {isLocating ? <Loader2 size={16} className="spin" /> : <LocateFixed size={16} />}
          </button>
        )}
      </div>
      <p className="field-hint" id={`${listId}-hint`}>Type at least 2 letters, then select a city.</p>
      {open && suggestions.length > 0 && (
        <ul className="autocomplete-list" id={listId} role="listbox" aria-label={`${label} city suggestions`}>
          {suggestions.map((s, i) => (
            <li
              key={i} id={`${listId}-${i}`} role="option" aria-selected={i === activeSuggestion}
              className={i === activeSuggestion ? 'active' : ''}
              onPointerDown={(e) => { e.preventDefault(); pick(s) }}
            >
              {s}
            </li>
          ))}
        </ul>
      )}
      {open && searching && <p className="autocomplete-status">Searching cities…</p>}
      {searchError && <p className="autocomplete-status" role="status">{searchError}</p>}
      {error && <p className="field-error" id={`${listId}-error`} role="alert">{error}</p>}
      {locationError && <p className="field-error" id={`${listId}-location-error`} role="alert">{locationError}</p>}
    </div>
  )
}

export default function TripInputForm({ onSubmit, isLoading, units, onToggleUnits }) {
  const isMetric = units === 'metric'

  const [form, setForm] = useState(() => ({
    origin: '', destination: '',
    departure_time: toLocalInput(nextHour()),
    load_weight: '', interval_miles: '25',
  }))
  const [errors, setErrors] = useState({})
  const [compareDepartures, setCompareDepartures] = useState(true)
  const [locationError, setLocationError] = useState('')
  const [isLocating, setIsLocating] = useState(false)

  const set = (field) => (val) => {
    setForm((f) => ({ ...f, [field]: typeof val === 'string' ? val : val.target.value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function loadDemo(trip) {
    setForm((f) => ({
      ...f,
      origin: trip.origin,
      destination: trip.destination,
      load_weight: String(isMetric ? Math.round(trip.load_weight * 0.453592) : trip.load_weight),
      interval_miles: trip.interval_miles,
    }))
    setErrors({})
  }

  function geolocate() {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('This browser does not support location. Enter your city manually.')
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`)
        if (!r.ok) throw new Error('Reverse geocoding failed.')
        const d = await r.json()
        const address = d.address || {}
        const city = address.city || address.town || address.municipality || address.village
        if (!city) throw new Error('No city was found for this location.')
        set('origin')(city)
      } catch {
        setLocationError('Could not find a city at your location. Enter it manually.')
      } finally {
        setIsLocating(false)
      }
    }, (positionError) => {
      const message = positionError.code === GEO_PERMISSION_DENIED
        ? 'Location permission is off. Allow it in your browser or enter a city manually.'
        : positionError.code === GEO_TIMEOUT
          ? 'Location lookup timed out. Try again or enter a city manually.'
          : 'Could not get your location. Check device location settings or enter a city manually.'
      setLocationError(message)
      setIsLocating(false)
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 })
  }

  function check() {
    const e = {}
    if (!form.origin.trim()) e.origin = 'Origin is required.'
    if (!form.destination.trim()) e.destination = 'Destination is required.'
    else if (form.origin.trim().toLowerCase() === form.destination.trim().toLowerCase())
      e.destination = 'Origin and destination must differ.'
    const departure = new Date(form.departure_time)
    const latestDeparture = Date.now() + (8 * 24 - (compareDepartures ? 6 : 0)) * 3600000
    if (!form.departure_time || Number.isNaN(departure.getTime())) {
      e.departure_time = 'Choose a valid departure date and time.'
    } else if (departure.getTime() < Date.now()) {
      e.departure_time = 'Departure time must be in the future.'
    } else if (departure.getTime() > latestDeparture) {
      e.departure_time = compareDepartures
        ? 'Choose a time within 7 days and 18 hours to compare all departure options.'
        : 'Choose a departure time within the next 8 days.'
    }
    if (form.load_weight === '' || !Number.isFinite(Number(form.load_weight)) || Number(form.load_weight) < 0)
      e.load_weight = `Enter a load weight in ${isMetric ? 'kg' : 'lbs'}.`
    return e
  }

  function handleSubmit(e) {
    e.preventDefault()
    const errs = check()
    setErrors(errs)
    if (Object.keys(errs).length) return
    const lbs = isMetric ? kgToLbs(Number(form.load_weight)) : Number(form.load_weight)
    onSubmit({
      origin: form.origin.trim(), destination: form.destination.trim(),
      departure_time: new Date(form.departure_time).toISOString(),
      load_weight: lbs, interval_miles: form.interval_miles,
      compare_departures: compareDepartures,
    })
  }

  return (
    <form className="trip-form card" onSubmit={handleSubmit} noValidate>
      <h2 className="section-title"><Truck size={18} /> Plan a Trip</h2>

      <LocationInput
        label="Origin" value={form.origin} placeholder="e.g. Karachi"
        onGeolocate={geolocate} error={errors.origin} locationError={locationError}
        isLocating={isLocating}
        onChange={(value) => { set('origin')(value); setLocationError('') }}
      />

      <LocationInput
        label="Destination" value={form.destination} onChange={set('destination')}
        placeholder="e.g. Lahore" error={errors.destination}
      />

      <div className="field">
        <label className="field-label" htmlFor="departure-time">
          <Calendar size={14} /> Departure Date &amp; Time
        </label>
        <input type="datetime-local" style={{ minHeight: 44, fontSize: 16 }}
          id="departure-time"
          min={toLocalInput(nextHour())}
          max={toLocalInput(new Date(Date.now() + (8 * 24 - (compareDepartures ? 6 : 0)) * 3600000))}
          aria-invalid={Boolean(errors.departure_time)}
          aria-describedby={errors.departure_time ? 'departure-time-hint departure-time-error' : 'departure-time-hint'}
          value={form.departure_time} onChange={set('departure_time')} />
        <p className="field-hint" id="departure-time-hint">Times use your device’s local timezone.</p>
        {errors.departure_time && <p className="field-error" id="departure-time-error" role="alert">{errors.departure_time}</p>}
      </div>

      <div className="field">
        <div className="weight-label-row">
          <label className="field-label" htmlFor="load-weight"><Weight size={14} /> Load Weight</label>
          <button type="button" className="unit-pill-btn" onClick={onToggleUnits}>
            <span className={isMetric ? '' : 'active'}>lbs</span>
            <span className="unit-divider">/</span>
            <span className={isMetric ? 'active' : ''}>kg</span>
          </button>
        </div>
        <input
          id="load-weight"
          type="number" min="0" step={isMetric ? '50' : '100'}
          style={{ minHeight: 44, fontSize: 16 }}
          placeholder={isMetric ? 'e.g. 15000' : 'e.g. 35000'}
          value={form.load_weight}
          aria-invalid={Boolean(errors.load_weight)}
          aria-describedby={errors.load_weight ? 'load-weight-hint load-weight-error' : 'load-weight-hint'}
          onChange={set('load_weight')}
        />
        <p className="field-hint" id="load-weight-hint">Affects how wind risk is scored for your truck.</p>
        <div className="weight-presets">
          {WEIGHT_PRESETS.map((p) => {
            const displayVal = isMetric ? Math.round(p.lbs * 0.453592) : p.lbs
            const storVal = String(displayVal)
            const displayLabel = isMetric
              ? `${displayVal.toLocaleString()} kg`
              : `${p.lbs.toLocaleString()} lbs`
            return (
              <button
                key={p.lbs} type="button" className="preset-chip"
                onClick={() => set('load_weight')(storVal)}
              >
                {displayLabel}
              </button>
            )
          })}
        </div>
        {errors.load_weight && <p className="field-error" id="load-weight-error" role="alert">{errors.load_weight}</p>}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="sampling-interval"><Ruler size={14} /> Sampling Interval (miles)</label>
        <select
          id="sampling-interval" style={{ minHeight: 44, fontSize: 16 }}
          aria-describedby="sampling-interval-hint"
          value={form.interval_miles} onChange={set('interval_miles')}
        >
          <option value="10">Every 10 miles</option>
          <option value="25">Every 25 miles</option>
          <option value="50">Every 50 miles</option>
        </select>
        <p className="field-hint" id="sampling-interval-hint">Closer spacing gives more detailed checkpoint weather.</p>
      </div>

      <label className="departure-compare-toggle">
        <input
          type="checkbox" checked={compareDepartures}
          onChange={(e) => setCompareDepartures(e.target.checked)}
        />
        <span className="departure-compare-copy">
          <span><Clock size={14} /> Compare selected time, +3h and +6h</span>
          <small>Uses extra forecast lookups.</small>
        </span>
      </label>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? <><Loader2 size={16} className="spin" /> Analyzing routes…</> : <><Search size={16} /> Analyze Routes</>}
      </button>
    </form>
  )
}
