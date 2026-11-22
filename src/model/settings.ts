export type LibraryMode = 'catalogue' | 'library'

export interface CinemaSettings {
  libraryPath: string
  libraryMode: LibraryMode
  region: string
  includeAdult: boolean
}

export const DEFAULT_SETTINGS: CinemaSettings = {
  libraryPath: '.meadow/lounge/entertainment',
  libraryMode: 'catalogue',
  region: 'CH',
  includeAdult: false
}

export function normalizeRegion(value: unknown): string {
  return typeof value === 'string' && /^[A-Za-z]{2}$/.test(value.trim()) ? value.trim().toUpperCase() : DEFAULT_SETTINGS.region
}

export function normalizeSettings(raw: unknown): CinemaSettings {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    libraryPath: typeof value.libraryPath === 'string' ? value.libraryPath : DEFAULT_SETTINGS.libraryPath,
    libraryMode: value.libraryMode === 'library' ? 'library' : 'catalogue',
    region: normalizeRegion(value.region),
    includeAdult: value.includeAdult === true
  }
}
