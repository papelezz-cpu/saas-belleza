'use client'

import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { Theme } from '@/lib/themes'
import { DEFAULT_THEME } from '@/lib/themes'

interface ThemeContextType {
  theme:      Theme
  accent:     string | null   // null = usar el acento del tema
  setTheme:   (t: Theme) => void
  setAccent:  (hex: string | null) => void
  applyAccent:(hex: string | null) => void
}

const ThemeContext = createContext<ThemeContextType>({
  theme: DEFAULT_THEME, accent: null,
  setTheme: () => {}, setAccent: () => {}, applyAccent: () => {},
})

/* ── Helpers de color ─────────────────────────────────────────── */
function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.replace('#','').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  if (!m) return null
  return [parseInt(m[1],16), parseInt(m[2],16), parseInt(m[3],16)]
}

function luminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const n = c / 255
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

function clamp(v: number): number { return Math.max(0, Math.min(255, v)) }

export function applyAccentVars(hex: string | null): void {
  const el = document.documentElement
  if (!hex) {
    // Remove all overrides → theme default takes over
    [
      '--accent','--accent-hover','--accent-fg',
      '--accent-subtle','--accent-subtle-2','--border-strong',
      '--shadow-accent','--sidebar-active-accent',
    ].forEach(v => el.style.removeProperty(v))
    return
  }
  const rgb = hexToRgb(hex)
  if (!rgb) return
  const [r, g, b] = rgb
  const lum  = luminance(r, g, b)
  const fg   = lum > 0.33 ? '#0A0A0A' : '#FFFFFF'
  const hr   = clamp(Math.round(r * 1.12))
  const hg   = clamp(Math.round(g * 1.12))
  const hb   = clamp(Math.round(b * 1.12))

  el.style.setProperty('--accent',              hex)
  el.style.setProperty('--accent-hover',        `rgb(${hr},${hg},${hb})`)
  el.style.setProperty('--accent-fg',           fg)
  el.style.setProperty('--accent-subtle',       `rgba(${r},${g},${b},.065)`)
  el.style.setProperty('--accent-subtle-2',     `rgba(${r},${g},${b},.12)`)
  el.style.setProperty('--border-strong',       `rgba(${r},${g},${b},.22)`)
  el.style.setProperty('--shadow-accent',       `0 8px 32px rgba(${r},${g},${b},.18)`)
  el.style.setProperty('--sidebar-active-accent', hex)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme,  setThemeState]  = useState<Theme>(DEFAULT_THEME)
  const [accent, setAccentState] = useState<string | null>(null)

  useEffect(() => {
    const savedTheme  = localStorage.getItem('bs-theme')  as Theme  | null
    const savedAccent = localStorage.getItem('bs-accent') as string | null
    const valid: Theme[] = ['barbershop', 'beauty', 'tech']

    if (savedTheme && valid.includes(savedTheme)) {
      setThemeState(savedTheme)
      document.documentElement.setAttribute('data-theme', savedTheme)
    } else {
      document.documentElement.setAttribute('data-theme', DEFAULT_THEME)
    }
    if (savedAccent) {
      setAccentState(savedAccent)
      applyAccentVars(savedAccent)
    }
  }, [])

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    document.documentElement.setAttribute('data-theme', t)
    localStorage.setItem('bs-theme', t)
  }, [])

  const applyAccent = useCallback((hex: string | null) => {
    applyAccentVars(hex)
  }, [])

  const setAccent = useCallback((hex: string | null) => {
    setAccentState(hex)
    applyAccentVars(hex)
    if (hex) localStorage.setItem('bs-accent', hex)
    else     localStorage.removeItem('bs-accent')
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, accent, setTheme, setAccent, applyAccent }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
