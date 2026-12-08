import { api } from '../runtime'
import { uiText } from '../localization'

/** One `Intl` object per kind and language, instead of a new one for every value. */
const formatters = new Map<string, unknown>()
function formatter<T>(key: string, make: (language: string) => T): T {
  const language = api.ui.language()
  const id = `${key}|${language}`
  let value = formatters.get(id) as T | undefined
  if (value === undefined) {
    value = make(language)
    formatters.set(id, value)
  }
  return value
}

/** Sorts labels as `localeCompare(…, language)` does, with one collator. */
export function labelOrder(): Intl.Collator {
  return formatter('collator', (language) => new Intl.Collator(language))
}

export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  try {
    return formatter('date', (language) => new Intl.DateTimeFormat(language, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })).format(new Date(`${iso}T00:00:00Z`))
  } catch {
    return iso
  }
}

export function formatMoney(value: number | null): string {
  if (!value) return ''
  try {
    return formatter('money', (language) => new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })).format(value)
  } catch {
    return `$${value}`
  }
}

export function formatNumber(value: number): string {
  try { return formatter('number', (language) => new Intl.NumberFormat(language)).format(value) } catch { return String(value) }
}

export function formatSize(bytes: number): string {
  if (!bytes) return ''
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

export function languageName(code: string): string {
  if (!code) return ''
  try { return formatter('language', (language) => new Intl.DisplayNames([language], { type: 'language' })).of(code) ?? code } catch { return code }
}

export function regionName(code: string): string {
  if (!code) return ''
  try { return formatter('region', (language) => new Intl.DisplayNames([language], { type: 'region' })).of(code) ?? code } catch { return code }
}

/** TMDB's department names are English; the known ones are translated, others shown as TMDB names them. */
export const DEPARTMENTS = ['Acting', 'Directing', 'Writing', 'Production', 'Camera', 'Editing', 'Sound', 'Art', 'Costume & Make-Up', 'Visual Effects', 'Crew', 'Lighting', 'Creator']
export function departmentLabel(department: string): string {
  return DEPARTMENTS.includes(department) ? uiText(`properties.department.${department.replace(/[^A-Za-z]/g, '')}`) : department
}

export function episodeCode(season: number, episode: number): string {
  return `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`
}
