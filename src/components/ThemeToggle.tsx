"use client"
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'

const noopSubscribe = () => () => {}

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  if (!mounted) return null
  const isDark = theme === 'dark'
  return (
    <button
      aria-label="Toggle theme"
      className="px-2 py-1 rounded-md border"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {isDark ? '🌙' : '☀️'}
    </button>
  )
}
