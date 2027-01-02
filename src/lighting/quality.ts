import type { Quality } from '@/contracts'

const key = 'flatspace.lighting.quality'

export function savedQuality(): Quality | undefined {
  try {
    const value = localStorage.getItem(key)
    if (value === 'low' || value === 'standard') return value
  } catch {
    // Storage may be disabled.
  }
}

export function saveQuality(value: Quality) {
  chosen = true
  try {
    localStorage.setItem(key, value)
  } catch {
    // The editor choice still works for this session.
  }
}

let chosen = false

export function initialQuality(software: () => boolean) {
  if (chosen) return
  chosen = true
  return savedQuality() ?? (software() ? 'low' : undefined)
}
