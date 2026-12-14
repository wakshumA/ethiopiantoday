'use client'

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatValue, type Point, type Unit } from '@/lib/economy-format'

function axisLabel(unit: Unit, v: number): string {
  if (unit === 'usd') return v >= 1e9 ? `${(v / 1e9).toFixed(1)}bn` : `${Math.round(v / 1e6)}m`
  if (unit === 'percent') return `${v}%`
  return String(Math.round(v))
}

export default function IndicatorChart({ points, unit, label }: { points: Point[]; unit: Unit; label: string }) {
  if (points.length < 2) return null
  return (
    <div className="h-72" role="img" aria-label={`${label} by year, from ${points[0].year} to ${points[points.length - 1].year}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="year" fontSize={12} minTickGap={16} />
          <YAxis fontSize={12} width={56} domain={['auto', 'auto']} tickFormatter={(v) => axisLabel(unit, Number(v))} />
          <Tooltip labelFormatter={(y) => String(y)} formatter={(value) => [formatValue(unit, Number(value)), label]} />
          <Line type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
