import { parseFenceParams, type FenceParams } from '@valley/plugin-sdk/fenceParams'
import type { Media } from './tmdb'

/** A title named in a ```cinema``` block: a TMDB id, or a name with an optional year to search for. */
export interface TitleRef {
  media: Media | null
  id: number | null
  query: string
  year: number | null
}

export type FenceTarget =
  | { kind: 'title'; ref: TitleRef }
  | { kind: 'episode'; ref: TitleRef; season: number; episode: number }
  | { kind: 'person'; id: number | null; query: string }
  | { kind: 'titles'; refs: TitleRef[] }
  | { kind: 'myList'; media: Media | null }

export type FenceStyle = 'card' | 'poster' | 'inline'
export type FenceDetail = 'facts' | 'tagline' | 'overview' | 'genres' | 'crew' | 'cast' | 'where'

export const FENCE_DETAILS: readonly FenceDetail[] = ['facts', 'tagline', 'overview', 'genres', 'crew', 'cast', 'where']
export const DEFAULT_DETAILS: readonly FenceDetail[] = ['facts', 'overview', 'genres', 'crew', 'cast']
export const FENCE_TITLES_MAX = 40

export interface CinemaFence {
  target: FenceTarget | null
  style: FenceStyle
  details: FenceDetail[]
  limit: number | null
}

const DETAIL_ALIASES: Record<string, FenceDetail> = {
  facts: 'facts', info: 'facts',
  tagline: 'tagline',
  overview: 'overview', plot: 'overview', summary: 'overview',
  genres: 'genres', genre: 'genres',
  crew: 'crew', director: 'crew', directors: 'crew', creators: 'crew', creator: 'crew',
  cast: 'cast', actors: 'cast',
  where: 'where', providers: 'where', streaming: 'where', watch: 'where'
}

function mediaOf(value: string | undefined): Media | null {
  const text = value?.trim().toLowerCase()
  if (!text) return null
  if (['movie', 'film', 'films', 'movies'].includes(text)) return 'movie'
  if (['tv', 'series', 'serie', 'show', 'shows'].includes(text)) return 'tv'
  return null
}

const positive = (value: string | undefined, max: number): number | null => {
  if (!value || !/^\d{1,9}$/.test(value.trim())) return null
  const number = Number(value.trim())
  return number >= 0 && number <= max ? number : null
}

/**
 * One title line: `Sintel`, `Sintel (2010)`, `Sintel 2010`, `movie/45745`,
 * `series/37680` or a bare id when the media is known.
 */
export function parseTitleRef(line: string, media: Media | null, year: number | null = null): TitleRef | null {
  const text = line.trim().replace(/^["']|["']$/g, '').trim()
  if (!text) return null
  const path = /^(movie|film|tv|series)\s*[/:]\s*(\d{1,9})$/i.exec(text)
  if (path) return { media: mediaOf(path[1]), id: Number(path[2]), query: '', year: null }
  if (/^\d{1,9}$/.test(text) && media) return { media, id: Number(text), query: '', year: null }
  const dated = /^(.+?)\s*(?:\((\d{4})\)|\s(\d{4}))$/.exec(text)
  if (dated && !/^\d+$/.test(dated[1])) return { media, id: null, query: dated[1].trim(), year: Number(dated[2] ?? dated[3]) }
  return { media, id: null, query: text, year }
}

function value(params: FenceParams, ...keys: string[]): string | undefined {
  for (const key of keys) if (params.values[key]?.trim()) return params.values[key].trim()
  return undefined
}

/** Reads a ```cinema``` block; an unreadable block has a null target and says so where it is drawn. */
export function parseCinemaFence(code: string): CinemaFence {
  const params = parseFenceParams(code)
  const typed = mediaOf(value(params, 'type', 'media', 'kind'))
  const style = (['card', 'poster', 'inline'] as const).find((entry) => entry === value(params, 'style')?.toLowerCase())
  const limitText = value(params, 'limit')
  const limit = limitText && /^\d{1,3}$/.test(limitText) && Number(limitText) > 0 ? Math.min(FENCE_TITLES_MAX, Number(limitText)) : null
  const asked = (params.lists.show ?? value(params, 'show')?.split(',') ?? []).map((entry) => DETAIL_ALIASES[entry.trim().toLowerCase()]).filter((entry): entry is FenceDetail => Boolean(entry))
  const details = asked.length ? FENCE_DETAILS.filter((detail) => asked.includes(detail)) : [...DEFAULT_DETAILS]
  const year = positive(value(params, 'year'), 3000)
  const id = positive(value(params, 'id', 'tmdb'), 999_999_999)
  const result = (target: FenceTarget | null, fallback: FenceStyle): CinemaFence => ({ target, style: style ?? fallback, details, limit })

  const list = value(params, 'list')?.toLowerCase().replace(/[\s_-]/g, '')
  if (list === 'mylist' || list === 'watchlist') return result({ kind: 'myList', media: typed }, 'poster')

  const titles = params.lists.titles ?? params.lists.films ?? params.lists.movies ?? params.lists.series
  if (titles) {
    const media = typed ?? (params.lists.films || params.lists.movies ? 'movie' : params.lists.series ? 'tv' : null)
    const refs = titles.map((line) => parseTitleRef(line, media)).filter((ref): ref is TitleRef => ref !== null).slice(0, FENCE_TITLES_MAX)
    return result(refs.length ? { kind: 'titles', refs } : null, 'poster')
  }

  const person = value(params, 'person', 'actor', 'director')
  if (person !== undefined || value(params, 'type')?.toLowerCase() === 'person') {
    const named = person ?? value(params, 'title', 'name') ?? params.bare?.trim() ?? ''
    const numbered = /^(?:person\s*[/:]\s*)?(\d{1,9})$/i.exec(named)
    const personId = numbered ? Number(numbered[1]) : id
    return result(personId !== null ? { kind: 'person', id: personId, query: '' } : named ? { kind: 'person', id: null, query: named } : null, 'card')
  }

  const series = value(params, 'series')
  const film = value(params, 'film', 'movie')
  const media = series !== undefined ? 'tv' : film !== undefined ? 'movie' : typed
  const line = series ?? film ?? value(params, 'title', 'name') ?? params.bare?.trim()
  const ref = id !== null && !line ? (media ? { media, id, query: '', year: null } : null) : line ? parseTitleRef(line, media, year) : null
  const finalRef = ref && id !== null && ref.id === null && media ? { ...ref, id } : ref
  const season = positive(value(params, 'season'), 999)
  const episode = positive(value(params, 'episode'), 9999)
  if (finalRef && season !== null && episode !== null && episode > 0 && finalRef.media !== 'movie') {
    return result({ kind: 'episode', ref: { ...finalRef, media: 'tv' }, season, episode }, 'card')
  }
  return result(finalRef ? { kind: 'title', ref: finalRef } : null, 'card')
}
