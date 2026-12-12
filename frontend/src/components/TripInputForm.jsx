import { useState, useRef, useEffect } from 'react'
import { Truck, MapPin, Calendar, Weight, Ruler, Search, Loader2, LocateFixed } from 'lucide-react'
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

const WEIGHT_PRESETS = [
  { lbs: 15000 },
  { lbs: 35000 },
  { lbs: 45000 },
]

function LocationInput({ label, value, onChange, placeholder, onGeolocate }) {
  const [suggestions, setSuggestions] = useState([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const timer = useRef(null)
  const requestId = useRef(0)
  const wrapper = useRef(null)

  async function fetchSuggestions(q, currentRequest) {
    setSearching(true)
    try {
      const cities = await autocompleteCities(q)
      if (currentRequest !== requestId.current) return
      setSuggestions(cities)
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
    setSearching(false)
    setSearchError('')
    setOpen(false)
  }

  useEffect(() => {
    const outside = (e) => {
      if (wrapper.current && !wrapper.current.contains(e.target)) {
        ++requestId.current
        clearTimeout(timer.current)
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
          onChange={handleChange} onFocus={() => suggestions.length && setOpen(true)}
          aria-autocomplete="list" aria-expanded={open}
          autoComplete="off"
        />
        {onGeolocate && (
          <button type="button" className="btn-icon geo-btn" onClick={onGeolocate} title="Use current location">
            <LocateFixed size={16} />
          </button>
        )}
      </div>
      {open && suggestions.length > 0 && (
        <ul className="autocomplete-list">
          {suggestions.map((s, i) => <li key={i} onMouseDown={() => pick(s)}>{s}</li>)}
        </ul>
      )}
      {open && searching && <p className="autocomplete-status">Searching cities…</p>}
      {searchError && <p className="autocomplete-status" role="status">{searchError}</p>}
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

  const set = (field) => (val) =>
    setForm((f) => ({ ...f, [field]: typeof val === 'string' ? val : val.target.value }))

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
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`)
        const d = await r.json()
        set('origin')(d.display_name.split(',')[0].trim())
      } catch { set('origin')(`${lat},${lng}`) }
    })
  }

  function check() {
    const e = {}
    if (!form.origin.trim()) e.origin = 'Origin is required.'
    if (!form.destination.trim()) e.destination = 'Destination is required.'
    else if (form.origin.trim().toLowerCase() === form.destination.trim().toLowerCase())
      e.destination = 'Origin and destination must differ.'
    if (!form.departure_time) e.departure_time = 'Pick a departure date and time.'
    if (form.load_weight === '' || Number(form.load_weight) < 0)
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
    })
  }

  return (
    <form className="trip-form card" onSubmit={handleSubmit} noValidate>
      <h2 className="section-title"><Truck size={18} /> Plan a Trip</h2>

      <LocationInput label="Origin" value={form.origin} onChange={set('origin')} placeholder="e.g. Karachi" onGeolocate={geolocate} />
      {errors.origin && <p className="field-error">{errors.origin}</p>}

      <LocationInput label="Destination" value={form.destination} onChange={set('destination')} placeholder="e.g. Lahore" />
      {errors.destination && <p className="field-error">{errors.destination}</p>}

      <label className="field">
        <span className="field-label"><Calendar size={14} /> Departure Date &amp; Time</span>
        <input type="datetime-local" style={{ minHeight: 44, fontSize: 16 }}
          value={form.departure_time} onChange={set('departure_time')} />
        {errors.departure_time && <p className="field-error">{errors.departure_time}</p>}
      </label>

      <div className="field">
        <div className="weight-label-row">
          <span className="field-label"><Weight size={14} /> Load Weight</span>
          <button type="button" className="unit-pill-btn" onClick={onToggleUnits}>
            <span className={isMetric ? '' : 'active'}>lbs</span>
            <span className="unit-divider">/</span>
            <span className={isMetric ? 'active' : ''}>kg</span>
          </button>
        </div>
        <input
          type="number" min="0" step={isMetric ? '50' : '100'}
          style={{ minHeight: 44, fontSize: 16 }}
          placeholder={isMetric ? 'e.g. 15000' : 'e.g. 35000'}
          value={form.load_weight}
          onChange={set('load_weight')}
        />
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
                onClick={() => setForm((f) => ({ ...f, load_weight: storVal }))}
              >
                {displayLabel}
              </button>
            )
          })}
        </div>
        {errors.load_weight && <p className="field-error">{errors.load_weight}</p>}
      </div>

      <label className="field">
        <span className="field-label"><Ruler size={14} /> Sampling Interval (miles)</span>
        <select style={{ minHeight: 44, fontSize: 16 }} value={form.interval_miles} onChange={set('interval_miles')}>
          <option value="10">Every 10 miles</option>
          <option value="25">Every 25 miles</option>
          <option value="50">Every 50 miles</option>
        </select>
      </label>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? <><Loader2 size={16} className="spin" /> Analyzing routes…</> : <><Search size={16} /> Analyze Routes</>}
      </button>
    </form>
  )
}
