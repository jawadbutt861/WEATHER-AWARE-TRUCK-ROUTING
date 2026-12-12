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
        <div className="slider-heading">
          <span className="slider-icon"><CloudRainWind size={16} /></span>
          <span className="slider-title-wrap">
            <span className="slider-title">Forecast timeline</span>
            <span className="slider-subtitle">48-hour weather outlook</span>
          </span>
        </div>
        <div className="slider-current" aria-live="polite">
          <span className="readout-hour">+{forecastHour}h</span>
          <time className="readout-time" dateTime={at.toISOString()}>{readout}</time>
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

      <div className="slider-footer">
        <div className="slider-ticks">
          <span>Now</span><span>+12h</span><span>+24h</span><span>+36h</span><span>+48h</span>
        </div>
        <div className="slider-controls" aria-label="Forecast playback controls">
          <button type="button" className="slider-speed" onClick={cycleSpeed} title="Playback speed">
            {speed}×
          </button>
          <div className="slider-playback">
            <button type="button" className="slider-control" onClick={() => step(-1)} aria-label="Previous hour" title="Previous hour">
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="slider-control slider-play" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'} title={isPlaying ? 'Pause forecast' : 'Play forecast'}>
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button type="button" className="slider-control" onClick={() => step(1)} aria-label="Next hour" title="Next hour">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
