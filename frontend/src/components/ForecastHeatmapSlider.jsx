import { useEffect, useState, useMemo } from 'react'
import { Play, Pause, CloudRainWind, ChevronLeft, ChevronRight } from 'lucide-react'

const SPEEDS = [1, 2, 4]

export default function ForecastHeatmapSlider({
  forecastHour, onChangeForecastHour, departureTime, isPlaying, onTogglePlay, tripDurationSeconds,
}) {
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    if (!isPlaying) return
    const id = setInterval(() => {
      onChangeForecastHour((h) => (h >= 48 ? 0 : h + 1))
    }, Math.round(1000 / speed))
    return () => clearInterval(id)
  }, [isPlaying, speed, onChangeForecastHour])

  const start = departureTime ? new Date(departureTime) : new Date()
  const at = new Date(start.getTime() + forecastHour * 3600 * 1000)
  const readout = at.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })

  const tripEndHour = useMemo(() => {
    if (!tripDurationSeconds) return null
    return Math.min(48, Math.round(tripDurationSeconds / 3600))
  }, [tripDurationSeconds])

  const tripStartPct = 0
  const tripEndPct = tripEndHour ? (tripEndHour / 48) * 100 : null

  function cycleSpeed() {
    setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])
  }

  function step(delta) {
    onChangeForecastHour((h) => Math.min(48, Math.max(0, h + delta)))
  }

  return (
    <div className="heatmap-slider card">
      <div className="slider-head">
        <span className="slider-title"><CloudRainWind size={14} /> Forecast Timeline</span>
        <div className="slider-controls">
          <button type="button" className="btn-icon btn-sm" onClick={cycleSpeed} title="Playback speed">{speed}x</button>
          <button type="button" className="btn-icon btn-sm" onClick={() => step(-1)} aria-label="-1 hour"><ChevronLeft size={14} /></button>
          <button type="button" className="btn-icon btn-sm" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button type="button" className="btn-icon btn-sm" onClick={() => step(1)} aria-label="+1 hour"><ChevronRight size={14} /></button>
        </div>
      </div>

      <div className="slider-track-wrap">
        {tripEndPct !== null && (
          <div
            className="trip-window"
            style={{ left: `${tripStartPct}%`, width: `${tripEndPct - tripStartPct}%` }}
            title={`Your trip window: now → +${tripEndHour}h`}
          />
        )}
        <input
          type="range" min="0" max="48" step="1"
          value={forecastHour}
          onChange={(e) => onChangeForecastHour(Number(e.target.value))}
          className="hour-slider"
          aria-label="Forecast hour"
        />
      </div>

      <div className="slider-bottom">
        <div className="slider-ticks">
          <span>Now</span><span>+12h</span><span>+24h</span><span>+36h</span><span>+48h</span>
        </div>
        <span className="slider-readout-inline">
          <span className="readout-hour">+{forecastHour}h</span>
          <span className="readout-time">{readout}</span>
        </span>
      </div>
    </div>
  )
}
