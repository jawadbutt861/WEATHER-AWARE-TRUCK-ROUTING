/**
 * ForecastHeatmapSlider - scrubs through the 0-48h forecast.
 *
 * All 49 hours were pre-fetched by the backend, so scrubbing is pure
 * in-memory state: zero extra API calls, buttery smooth.
 */
import { useEffect, useRef } from 'react'
import { Play, Pause, CloudRainWind } from 'lucide-react'

export default function ForecastHeatmapSlider({
  forecastHour,
  onChangeForecastHour,
  departureTime,
  isPlaying,
  onTogglePlay,
}) {
  // The readout shows the exact timestamp being previewed.
  const departure = departureTime ? new Date(departureTime) : new Date()
  const previewTime = new Date(departure.getTime() + forecastHour * 3600 * 1000)
  const readout = previewTime.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  // Play/Pause: advance one hour per second while playing.
  const timerRef = useRef(null)
  useEffect(() => {
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        onChangeForecastHour((h) => (h >= 48 ? 0 : h + 1))
      }, 1000)
    }
    return () => clearInterval(timerRef.current)
  }, [isPlaying, onChangeForecastHour])

  return (
    <div className="heatmap-slider card">
      <div className="slider-head">
        <span className="slider-title">
          <CloudRainWind size={15} /> Forecast Timeline
        </span>
        <button
          type="button"
          className="btn-icon"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} />}
        </button>
      </div>

      <div className="slider-readout">
        <span className="readout-hour">+{forecastHour}h</span>
        <span className="readout-time">{readout}</span>
      </div>

      <input
        type="range"
        min="0"
        max="48"
        step="1"
        value={forecastHour}
        onChange={(e) => onChangeForecastHour(Number(e.target.value))}
        className="hour-slider"
        aria-label="Forecast hour offset"
      />
      <div className="slider-ticks">
        <span>Now</span>
        <span>+12h</span>
        <span>+24h</span>
        <span>+36h</span>
        <span>+48h</span>
      </div>
    </div>
  )
}
