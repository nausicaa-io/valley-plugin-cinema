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

/** The library item a file was added to with + (1 Dec): its key, title and year, whatever its file name says. */
export interface FileTitle {
  key: string
  title: string
  year: number | null
}

/** What the user said about one downloaded file: audio and subtitle language (ISO codes, '' for unknown or none) and a note. */
export interface FileInfo {
  language: string
  subtitles: string
  note: string
  title?: FileTitle
}

/**
 * `cinema.json` in the plugin data folder: the watchlist, which TMDB title
 * each local film or series is, and what each file is (`files`, by realm
 * path). A `null` match means TMDB found nothing; the user can still identify it by hand.
 */
export interface CinemaState {
  myList: ListEntry[]
  matches: Record<string, Match | null>
  files: Record<string, FileInfo>
}

export const FILES_MAX = 5000
export const NOTE_MAX = 120

export const defaultState = (): CinemaState => ({ myList: [], matches: {}, files: {} })

const languageCode = (value: unknown): string => (typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value) ? value : '')

/** A library item key Cinema itself wrote: `movie:<normalized title>:<year or nothing>`. */
export const movieKey = (title: string, year: number | null, normalize: (value: string) => string): string => `movie:${normalize(title)}:${year ?? ''}`

function fileInfo(value: unknown): FileInfo | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const info: FileInfo = {
    language: languageCode(raw.language),
    subtitles: languageCode(raw.subtitles),
    note: typeof raw.note === 'string' ? raw.note.trim().slice(0, NOTE_MAX) : ''
  }
  const title = raw.title && typeof raw.title === 'object' ? raw.title as Record<string, unknown> : null
  if (title && typeof title.key === 'string' && /^movie:[^:]+:(?:\d{4})?$/.test(title.key) && title.key.length <= 400 && typeof title.title === 'string' && title.title) {
    const year = typeof title.year === 'number' && Number.isInteger(title.year) && title.year >= 1800 && title.year <= 2200 ? title.year : null
    info.title = { key: title.key, title: title.title.slice(0, 300), year }
  }
  return info.language || info.subtitles || info.note || info.title ? info : null
}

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
  const files: Record<string, FileInfo> = {}
  const rawFiles = raw.files && typeof raw.files === 'object' && !Array.isArray(raw.files) ? (raw.files as Record<string, unknown>) : {}
  for (const [path, value] of Object.entries(rawFiles).slice(0, FILES_MAX)) {
    if (!path || path.length > 1000 || path.startsWith('/') || path.split('/').includes('..')) continue
    const info = fileInfo(value)
    if (info) files[path] = info
  }
  return { myList, matches, files }
}

/** Sets (or, when it says nothing, removes) what one file is. */
export function withFileInfo(state: CinemaState, path: string, info: FileInfo): CinemaState {
  const clean = fileInfo(info)
  const files = { ...state.files }
  if (clean) files[path] = clean
  else delete files[path]
  return { ...state, files }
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
export function mergeState(remote: CinemaState, local: CinemaState, changedList: boolean, changedMatches: ReadonlySet<string>, changedFiles: ReadonlySet<string> = new Set()): CinemaState {
  const matches = { ...remote.matches }
  for (const key of changedMatches) {
    if (key in local.matches) matches[key] = local.matches[key]
    else delete matches[key]
  }
  const files = { ...remote.files }
  for (const path of changedFiles) {
    if (path in local.files) files[path] = local.files[path]
    else delete files[path]
  }
  return { myList: changedList ? local.myList : remote.myList, matches, files }
}
