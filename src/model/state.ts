import type { Media, TitleCard } from './tmdb'

export const STATE_FILE = 'cinema.json'
export const MY_LIST_MAX = 500

/** A title as Cinema keeps it: enough to draw its card without asking TMDB again. */
export interface SavedTitle {
  media: Media
  id: number
  title: string
  year: string
  poster: string | null
  backdrop: string | null
}

export interface ListEntry extends SavedTitle {
  addedAt: number
}

export interface Match extends SavedTitle {
  /** Picked by the user with Identify; never replaced by an automatic search. */
  manual?: boolean
}

/**
 * `cinema.json` in the plugin data folder: the watchlist and which TMDB title
 * each local film or series is. A `null` match means TMDB found nothing; the
 * user can still identify it by hand.
 */
export interface CinemaState {
  myList: ListEntry[]
  matches: Record<string, Match | null>
}

export const defaultState = (): CinemaState => ({ myList: [], matches: {} })

const isMedia = (value: unknown): value is Media => value === 'movie' || value === 'tv'
const imagePath = (value: unknown): string | null => (typeof value === 'string' && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|svg)$/.test(value) ? value : null)

function savedTitle(value: unknown): SavedTitle | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (!isMedia(raw.media) || typeof raw.id !== 'number' || !Number.isInteger(raw.id) || raw.id <= 0 || typeof raw.title !== 'string' || !raw.title) return null
  return {
    media: raw.media,
    id: raw.id,
    title: raw.title.slice(0, 300),
    year: typeof raw.year === 'string' && /^\d{4}$/.test(raw.year) ? raw.year : '',
    poster: imagePath(raw.poster),
    backdrop: imagePath(raw.backdrop)
  }
}

export function normalizeState(value: unknown): CinemaState {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const seen = new Set<string>()
  const myList: ListEntry[] = []
  for (const item of Array.isArray(raw.myList) ? raw.myList : []) {
    const title = savedTitle(item)
    if (!title || seen.has(titleKey(title))) continue
    seen.add(titleKey(title))
    const addedAt = typeof (item as Record<string, unknown>).addedAt === 'number' ? (item as { addedAt: number }).addedAt : 0
    myList.push({ ...title, addedAt })
    if (myList.length >= MY_LIST_MAX) break
  }
  const matches: Record<string, Match | null> = {}
  const rawMatches = raw.matches && typeof raw.matches === 'object' && !Array.isArray(raw.matches) ? (raw.matches as Record<string, unknown>) : {}
  for (const [key, match] of Object.entries(rawMatches)) {
    if (!/^(?:movie|tv):/.test(key) || key.length > 400) continue
    if (match === null) { matches[key] = null; continue }
    const title = savedTitle(match)
    if (title) matches[key] = (match as Record<string, unknown>).manual === true ? { ...title, manual: true } : title
  }
  return { myList, matches }
}

export const titleKey = (title: { media: Media; id: number }): string => `${title.media}:${title.id}`

export function toSaved(card: TitleCard): SavedTitle {
  return { media: card.media, id: card.id, title: card.title, year: card.year, poster: card.poster, backdrop: card.backdrop }
}

export function toggleListed(state: CinemaState, card: SavedTitle, now = Date.now()): CinemaState {
  const key = titleKey(card)
  if (state.myList.some((entry) => titleKey(entry) === key)) return { ...state, myList: state.myList.filter((entry) => titleKey(entry) !== key) }
  return { ...state, myList: [{ ...card, addedAt: now }, ...state.myList].slice(0, MY_LIST_MAX) }
}

/**
 * Lays this window's unsaved changes over a document another window saved:
 * its own watchlist edits and matches win, the other window's additions stay.
 */
export function mergeState(remote: CinemaState, local: CinemaState, changedList: boolean, changedMatches: ReadonlySet<string>): CinemaState {
  const matches = { ...remote.matches }
  for (const key of changedMatches) {
    if (key in local.matches) matches[key] = local.matches[key]
    else delete matches[key]
  }
  return { myList: changedList ? local.myList : remote.myList, matches }
}
