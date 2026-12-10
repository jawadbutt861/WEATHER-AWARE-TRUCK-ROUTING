import { useState } from 'react'
import { Truck, MapPin, Calendar, Weight, Ruler, Search, Loader2 } from 'lucide-react'

const pad = (n) => String(n).padStart(2, '0')

function nowRoundedTo15() {
  const d = new Date()
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  return d
}

function toLocalInput(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

export default function TripInputForm({ onSubmit, isLoading }) {
  const [form, setForm] = useState(() => ({
    origin: '',
    destination: '',
    departure_time: toLocalInput(nowRoundedTo15()),
    load_weight: '',
    interval_miles: '25',
  }))
  const [errors, setErrors] = useState({})

  const set = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }))

  function check() {
    const e = {}
    if (!form.origin.trim()) e.origin = 'Origin is required.'
    if (!form.destination.trim()) e.destination = 'Destination is required.'
    else if (form.origin.trim().toLowerCase() === form.destination.trim().toLowerCase())
      e.destination = 'Origin and destination must differ.'
    if (!form.departure_time) e.departure_time = 'Pick a departure date and time.'
    if (form.load_weight === '' || Number(form.load_weight) < 0)
      e.load_weight = 'Enter a load weight in lbs (0 or more).'
    return e
  }

  function handleSubmit(e) {
    e.preventDefault()
    const e_ = check()
    setErrors(e_)
    if (Object.keys(e_).length) return

    onSubmit({
      origin: form.origin.trim(),
      destination: form.destination.trim(),
      departure_time: new Date(form.departure_time).toISOString(),
      load_weight: Number(form.load_weight),
      interval_miles: form.interval_miles,
    })
  }

  const inputStyle = { minHeight: 44, fontSize: 16 }

  return (
    <form className="trip-form card" onSubmit={handleSubmit} noValidate>
      <h2 className="section-title">
        <Truck size={18} /> Plan a Trip
      </h2>

      <label className="field">
        <span className="field-label"><MapPin size={14} /> Origin</span>
        <input
          type="text"
          style={inputStyle}
          placeholder="e.g. Karachi, Pakistan"
          value={form.origin}
          onChange={set('origin')}
        />
        {errors.origin && <p className="field-error">{errors.origin}</p>}
      </label>

      <label className="field">
        <span className="field-label"><MapPin size={14} /> Destination</span>
        <input
          type="text"
          style={inputStyle}
          placeholder="e.g. Lahore, Pakistan"
          value={form.destination}
          onChange={set('destination')}
        />
        {errors.destination && <p className="field-error">{errors.destination}</p>}
      </label>

      <label className="field">
        <span className="field-label"><Calendar size={14} /> Departure Date &amp; Time</span>
        <input
          type="datetime-local"
          style={inputStyle}
          value={form.departure_time}
          onChange={set('departure_time')}
        />
        {errors.departure_time && <p className="field-error">{errors.departure_time}</p>}
      </label>

      <label className="field">
        <span className="field-label"><Weight size={14} /> Load Weight (lbs)</span>
        <input
          type="number"
          min="0"
          step="100"
          style={inputStyle}
          placeholder="e.g. 35000"
          value={form.load_weight}
          onChange={set('load_weight')}
        />
        {errors.load_weight && <p className="field-error">{errors.load_weight}</p>}
      </label>

      <label className="field">
        <span className="field-label"><Ruler size={14} /> Sampling Interval (miles)</span>
        <select style={inputStyle} value={form.interval_miles} onChange={set('interval_miles')}>
          <option value="10">Every 10 miles</option>
          <option value="25">Every 25 miles</option>
          <option value="50">Every 50 miles</option>
        </select>
      </label>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? (
          <><Loader2 size={16} className="spin" /> Analyzing routes…</>
        ) : (
          <><Search size={16} /> Analyze Routes</>
        )}
      </button>
    </form>
  )
}
