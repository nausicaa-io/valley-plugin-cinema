export interface CinemaSettings {
  libraryPath: string
  region: string
  includeAdult: boolean
}

export const DEFAULT_SETTINGS: CinemaSettings = {
  libraryPath: '.meadow/lounge/entertainment',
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
    region: normalizeRegion(value.region),
    includeAdult: value.includeAdult === true
  }
}
