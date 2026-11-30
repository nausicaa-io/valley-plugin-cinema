import type { Genre, Media } from '../model/tmdb'

export const MAIN_INSTANCE = 'main'

export type Route =
  | { page: 'home' }
  | { page: 'browse'; media: Media }
  | { page: 'genre'; media: Media; genres: Genre[]; rating?: [number, number]; years?: [number | null, number | null] }
  | { page: 'shelf'; shelf: string }
  | { page: 'search'; query: string }
  | { page: 'title'; media: Media; id: number }
  | { page: 'person'; id: number }
  | { page: 'episode'; id: number; season: number; episode: number }
  | { page: 'myList' }
  | { page: 'downloads' }
  | { page: 'library'; filter: 'all' | 'movie' | 'tv' | 'unmatched' }
  | { page: 'local'; key: string }

interface History {
  stack: Route[]
  index: number
}

const HISTORY_MAX = 60

export const sameRoute = (a: Route, b: Route): boolean => JSON.stringify(a) === JSON.stringify(b)

const isMedia = (value: unknown): value is Media => value === 'movie' || value === 'tv'
const positiveId = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0
const text = (value: unknown, max = 300): value is string => typeof value === 'string' && value.length > 0 && value.length <= max

/** A saved route, checked field by field; anything else is null. */
export const RATING_MIN = 1
export const RATING_MAX = 10
export const YEAR_MIN = 1900

const halfStep = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(value * 2) / 2)) : null
const year = (value: unknown): number | null => typeof value === 'number' && Number.isInteger(value) && value >= YEAR_MIN && value <= 2200 ? value : null

function ratingRange(value: unknown): [number, number] | null {
  if (!Array.isArray(value)) return null
  const low = halfStep(value[0])
  const high = halfStep(value[1])
  return low !== null && high !== null ? [Math.min(low, high), Math.max(low, high)] : null
}

function yearRange(value: unknown): [number | null, number | null] | null {
  if (!Array.isArray(value)) return null
  const from = year(value[0])
  const to = year(value[1])
  return from !== null && to !== null && from > to ? [to, from] : [from, to]
}

/**
 * The page a set of filters shows (30 Nov): the Films or Series page while
 * nothing narrows it, else one genre page with the picked genres (a title has
 * all of them), the rating range and the year range. Unused filters are left out.
 */
export function discoverRoute(media: Media, genres: readonly Genre[], rating: readonly [number, number] | null | undefined, years: readonly [number | null, number | null] | null | undefined): Route {
  const usedRating = rating && (rating[0] > RATING_MIN || rating[1] < RATING_MAX) ? [rating[0], rating[1]] as [number, number] : null
  const usedYears = years && (years[0] !== null || years[1] !== null) ? [years[0], years[1]] as [number | null, number | null] : null
  if (!genres.length && !usedRating && !usedYears) return { page: 'browse', media }
  return { page: 'genre', media, genres: [...genres], ...(usedRating ? { rating: usedRating } : {}), ...(usedYears ? { years: usedYears } : {}) }
}

export function normalizeRoute(value: unknown): Route | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  switch (raw.page) {
    case 'home': return { page: 'home' }
    case 'myList': return { page: 'myList' }
    case 'downloads': return { page: 'downloads' }
    case 'browse': return isMedia(raw.media) ? { page: 'browse', media: raw.media } : null
    case 'genre': {
      if (!isMedia(raw.media)) return null
      // Before 30 Nov a genre route held one genre as `genre` and `name`.
      const list = Array.isArray(raw.genres) ? raw.genres : [{ id: raw.genre, name: raw.name }]
      const genres = list.flatMap((item: unknown) => {
        const genre = item && typeof item === 'object' ? item as Record<string, unknown> : {}
        return positiveId(genre.id) && text(genre.name, 100) ? [{ id: genre.id, name: genre.name }] : []
      }).slice(0, 20)
      const rating = ratingRange(raw.rating)
      const years = yearRange(raw.years)
      return discoverRoute(raw.media, genres, rating, years)
    }
    case 'shelf': return text(raw.shelf, 60) ? { page: 'shelf', shelf: raw.shelf } : null
    case 'search': return text(raw.query, 200) ? { page: 'search', query: raw.query } : null
    case 'title': return isMedia(raw.media) && positiveId(raw.id) ? { page: 'title', media: raw.media, id: raw.id } : null
    case 'person': return positiveId(raw.id) ? { page: 'person', id: raw.id } : null
    case 'episode': return positiveId(raw.id) && typeof raw.season === 'number' && Number.isInteger(raw.season) && raw.season >= 0 && positiveId(raw.episode) ? { page: 'episode', id: raw.id, season: raw.season, episode: raw.episode } : null
    case 'library': return raw.filter === 'all' || raw.filter === 'movie' || raw.filter === 'tv' || raw.filter === 'unmatched' ? { page: 'library', filter: raw.filter } : null
    case 'local': return text(raw.key, 400) && /^(?:movie|tv):/.test(raw.key) ? { page: 'local', key: raw.key } : null
    default: return null
  }
}

export const TAB_ROUTES_MAX = 50

/** The saved page of each tab, as kept in the hidden `tabRoutes` setting. */
export function normalizeTabRoutes(value: unknown): Record<string, Route> {
  const routes: Record<string, Route> = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return routes
  for (const [instanceId, raw] of Object.entries(value as Record<string, unknown>).slice(0, TAB_ROUTES_MAX)) {
    const route = normalizeRoute(raw)
    if (route && /^(?:main|tab-[a-z0-9]{1,16})$/.test(instanceId)) routes[instanceId] = route
  }
  return routes
}

/** Back/forward history of each Cinema tab, the stops the host's arrows walk. */
export class Navigator {
  private tabs = new Map<string, History>()
  private listeners = new Set<() => void>()
  lastFocused: string | null = null

  /** `saved` is each tab's last page from an earlier session; a tab opens there with no history behind it. */
  constructor(private readonly saved: Record<string, Route> = {}) {}

  /** Every tab's current page, for saving. */
  routes(): Record<string, Route> {
    const routes: Record<string, Route> = { ...this.saved }
    for (const [instanceId, history] of this.tabs) routes[instanceId] = history.stack[history.index]
    return routes
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit(): void { for (const listener of [...this.listeners]) listener() }

  private history(instanceId: string): History {
    let history = this.tabs.get(instanceId)
    if (!history) { history = { stack: [this.saved[instanceId] ?? { page: 'home' }], index: 0 }; this.tabs.set(instanceId, history) }
    return history
  }

  route(instanceId: string): Route { const history = this.history(instanceId); return history.stack[history.index] }
  canGoBack(instanceId: string): boolean { return this.history(instanceId).index > 0 }
  canGoForward(instanceId: string): boolean { const history = this.history(instanceId); return history.index < history.stack.length - 1 }

  push(instanceId: string, route: Route): void {
    const history = this.history(instanceId)
    if (sameRoute(history.stack[history.index], route)) return
    history.stack = [...history.stack.slice(0, history.index + 1), route].slice(-HISTORY_MAX)
    history.index = history.stack.length - 1
    this.emit()
  }

  /** Replaces the current stop, for typing in search without one stop per letter. */
  replace(instanceId: string, route: Route): void {
    const history = this.history(instanceId)
    history.stack = [...history.stack.slice(0, history.index), route]
    this.emit()
  }

  reset(instanceId: string, route: Route): void {
    this.tabs.set(instanceId, { stack: [route], index: 0 })
    this.emit()
  }

  back(instanceId: string): boolean {
    const history = this.history(instanceId)
    if (history.index === 0) return false
    history.index--
    this.emit()
    return true
  }

  forward(instanceId: string): boolean {
    const history = this.history(instanceId)
    if (history.index >= history.stack.length - 1) return false
    history.index++
    this.emit()
    return true
  }

  focus(instanceId: string): void { this.lastFocused = instanceId }
}
