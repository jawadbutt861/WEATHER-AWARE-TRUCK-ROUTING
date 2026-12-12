import { CloudRainWind, MapPin, BarChart2, Map } from 'lucide-react'

export default function WelcomeOverlay() {
  return (
    <div className="welcome-overlay">
      <div className="welcome-box">
        <div className="welcome-icon"><CloudRainWind size={36} /></div>
        <h2>Weather-Aware Truck Routing</h2>
        <p>Plan safer routes based on live weather, load weight, and driving time.</p>
        <div className="welcome-steps">
          <Step num="1" icon={<MapPin size={16} />} text="Enter origin, destination & departure time" />
          <Step num="2" icon={<BarChart2 size={16} />} text="Set your load weight — heavier loads raise risk in high winds" />
          <Step num="3" icon={<Map size={16} />} text="Get 3 route options with weather risk, ETAs, and a 48h forecast" />
        </div>
        <p className="welcome-hint">👇 Or click a demo trip below to load instantly</p>
      </div>
    </div>
  )
}

function Step({ num, icon, text }) {
  return (
    <div className="welcome-step">
      <span className="step-num">{num}</span>
      <span className="step-icon">{icon}</span>
      <span>{text}</span>
    </div>
  )
}
