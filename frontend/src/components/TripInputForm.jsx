/**
 * TripInputForm - the form the dispatcher fills in.
 *
 * Controlled inputs: React state is the single source of truth for
 * what the user typed, which makes validation and loading states easy.
 */
import { useState } from 'react'
import { Truck, MapPin, Calendar, Weight, Ruler, Search, Loader2 } from 'lucide-react'

const INPUT_MIN_HEIGHT = 44 // touch-friendly, prevents mobile auto-zoom

export default function TripInputForm({ onSubmit, isLoading }) {
  // Default departure: now, rounded to the next 15 minutes.
  const now = new Date()
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0)

  const [form, setForm] = useState({
    origin: '',
    destination: '',
    departure_time: localInputValue(now),
    load_weight: '',
    interval_miles: '25',
  })
  const [errors, setErrors] = useState({})

  // Update one field (e.g. onChange of the origin input).
  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  // datetime-local needs "YYYY-MM-DDTHH:mm" in LOCAL time.
  function localInputValue(date) {
    const pad = (n) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }

  function validate() {
    const e = {}
    if (!form.origin.trim()) e.origin = 'Origin is required.'
    if (!form.destination.trim()) e.destination = 'Destination is required.'
    if (!form.departure_time) e.departure_time = 'Departure date/time is required.'
    if (form.load_weight === '' || Number(form.load_weight) < 0)
      e.load_weight = 'Enter a load weight in lbs (0 or more).'
    if (form.origin.trim() && form.origin.trim().toLowerCase() === form.destination.trim().toLowerCase())
      e.destination = 'Origin and destination must differ.'
    return e
  }

  function handleSubmit(event) {
    event.preventDefault() // stop the browser from reloading the page
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    // Convert the local datetime-local value to an ISO-8601 UTC string.
    const departureISO = new Date(form.departure_time).toISOString()

    onSubmit({
      origin: form.origin.trim(),
      destination: form.destination.trim(),
      departure_time: departureISO,
      load_weight: Number(form.load_weight),
      interval_miles: form.interval_miles,
    })
  }

  const inputStyle = { minHeight: INPUT_MIN_HEIGHT, fontSize: 16 }

  return (
    <form className="trip-form card" onSubmit={handleSubmit} noValidate>
      <h2 className="section-title">
        <Truck size={18} /> Plan a Trip
      </h2>

      <label className="field">
        <span className="field-label">
          <MapPin size={14} /> Origin
        </span>
        <input
          type="text"
          style={inputStyle}
          placeholder="e.g. Karachi, Pakistan"
          value={form.origin}
          onChange={(e) => update('origin', e.target.value)}
        />
        {errors.origin && <p className="field-error">{errors.origin}</p>}
      </label>

      <label className="field">
        <span className="field-label">
          <MapPin size={14} /> Destination
        </span>
        <input
          type="text"
          style={inputStyle}
          placeholder="e.g. Lahore, Pakistan"
          value={form.destination}
          onChange={(e) => update('destination', e.target.value)}
        />
        {errors.destination && <p className="field-error">{errors.destination}</p>}
      </label>

      <label className="field">
        <span className="field-label">
          <Calendar size={14} /> Departure Date &amp; Time
        </span>
        <input
          type="datetime-local"
          style={inputStyle}
          value={form.departure_time}
          onChange={(e) => update('departure_time', e.target.value)}
        />
        {errors.departure_time && <p className="field-error">{errors.departure_time}</p>}
      </label>

      <label className="field">
        <span className="field-label">
          <Weight size={14} /> Load Weight (lbs)
        </span>
        <input
          type="number"
          min="0"
          step="100"
          style={inputStyle}
          placeholder="e.g. 35000"
          value={form.load_weight}
          onChange={(e) => update('load_weight', e.target.value)}
        />
        {errors.load_weight && <p className="field-error">{errors.load_weight}</p>}
      </label>

      <label className="field">
        <span className="field-label">
          <Ruler size={14} /> Sampling Interval (miles)
        </span>
        <select
          style={inputStyle}
          value={form.interval_miles}
          onChange={(e) => update('interval_miles', e.target.value)}
        >
          <option value="10">Every 10 miles</option>
          <option value="25">Every 25 miles</option>
          <option value="50">Every 50 miles</option>
        </select>
      </label>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 size={16} className="spin" /> Analyzing routes…
          </>
        ) : (
          <>
            <Search size={16} /> Analyze Routes
          </>
        )}
      </button>
    </form>
  )
}
