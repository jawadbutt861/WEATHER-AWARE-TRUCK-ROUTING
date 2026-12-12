import { useEffect, useState } from 'react'
import { Play, Pause, CloudRainWind } from 'lucide-react'

const SPEEDS = [1, 2, 4]

export default function ForecastHeatmapSlider({
  forecastHour, onChangeForecastHour, departureTime, isPlaying, onTogglePlay,
}) {
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    if (!isPlaying) return
    const ms = Math.round(1000 / speed)
    const id = setInterval(() => {
      onChangeForecastHour((h) => (h >= 48 ? 0 : h + 1))
    }, ms)
    return () => clearInterval(id)
  }, [isPlaying, speed, onChangeForecastHour])

  const start = departureTime ? new Date(departureTime) : new Date()
  const at = new Date(start.getTime() + forecastHour * 3600 * 1000)
  const readout = at.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })

  function cycleSpeed() {
    setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])
  }

  return (
    <div className="heatmap-slider card">
      <div className="slider-head">
        <span className="slider-title"><CloudRainWind size={14} /> Forecast Timeline</span>
        <div className="slider-controls">
          <button type="button" className="btn-icon btn-sm" onClick={cycleSpeed} title="Playback speed">
            {speed}x
          </button>
          <button type="button" className="btn-icon btn-sm" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
        </div>
      </div>
      <div className="slider-row">
        <span className="readout-hour">+{forecastHour}h</span>
        <input
          type="range" min="0" max="48" step="1"
          value={forecastHour}
          onChange={(e) => onChangeForecastHour(Number(e.target.value))}
          className="hour-slider"
        />
        <span className="readout-time">{readout}</span>
      </div>
      <div className="slider-ticks">
        <span>Now</span><span>+12h</span><span>+24h</span><span>+36h</span><span>+48h</span>
      </div>
    </div>
  )
}
