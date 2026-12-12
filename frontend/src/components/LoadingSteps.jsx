import { CheckCircle2, Loader2 } from 'lucide-react'

const STEPS = [
  'Finding origin & destination',
  'Generating 3 route options',
  'Sampling weather checkpoints',
  'Evaluating wind & load risk',
  'Ranking routes by safety',
]

export default function LoadingSteps({ activeStep, compareDepartures }) {
  const steps = compareDepartures
    ? [...STEPS, 'Comparing selected, +3h and +6h departures']
    : STEPS

  return (
    <div className="loading-steps">
      {steps.map((label, i) => {
        const done = i < activeStep
        const active = i === activeStep
        return (
          <div key={i} className={`loading-step ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
            {done
              ? <CheckCircle2 size={14} className="step-check" />
              : active
                ? <Loader2 size={14} className="spin step-spin" />
                : <span className="step-dot" />
            }
            <span>{label}</span>
          </div>
        )
      })}
    </div>
  )
}
