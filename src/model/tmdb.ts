/** TMDB response shapes reduced to what Cinema draws. Raw responses never leave these normalizers. */
export type Media = 'movie' | 'tv'

export interface TitleCard {
  media: Media
  id: number
  title: string
  year: string
  poster: string | null
  backdrop: string | null
  overview: string
  rating: number
  genreIds: number[]
}

export interface Person {
  id: number
  name: string
  role: string
  profile: string | null
}

export interface SeasonInfo {
  number: number
  name: string
  episodeCount: number
  poster: string | null
  airDate: string
}

export interface TitleDetail extends TitleCard {
  originalTitle: string
  tagline: string
  runtime: number | null
  genres: Array<{ id: number; name: string }>
  certification: string
  status: string
  cast: Person[]
  creators: string[]
  similar: TitleCard[]
  seasons: SeasonInfo[]
  trailer: string | null
}

export interface Episode {
  season: number
  episode: number
  name: string
  overview: string
  still: string | null
  airDate: string
  runtime: number | null
}

export interface Genre {
  id: number
  name: string
}

export interface Page<T> {
  page: number
  totalPages: number
  results: T[]
}

type Raw = Record<string, unknown>
const obj = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const image = (value: unknown): string | null => (typeof value === 'string' && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|svg)$/.test(value) ? value : null)

export function toCard(value: unknown, media?: Media): TitleCard | null {
  const raw = obj(value)
  const kind = media ?? (raw.media_type === 'movie' || raw.media_type === 'tv' ? raw.media_type : null)
  const id = num(raw.id)
  if (!kind || id === null) return null
  const title = str(kind === 'movie' ? raw.title : raw.name) || str(raw.original_title) || str(raw.original_name)
  if (!title) return null
  const date = str(kind === 'movie' ? raw.release_date : raw.first_air_date)
  return {
    media: kind,
    id,
    title,
    year: /^\d{4}/.test(date) ? date.slice(0, 4) : '',
    poster: image(raw.poster_path),
    backdrop: image(raw.backdrop_path),
    overview: str(raw.overview),
    rating: Math.round((num(raw.vote_average) ?? 0) * 10) / 10,
    genreIds: arr(raw.genre_ids).filter((genre): genre is number => typeof genre === 'number')
  }
}

export function toPage(value: unknown, media?: Media): Page<TitleCard> {
  const raw = obj(value)
  const seen = new Set<string>()
  const results: TitleCard[] = []
  for (const item of arr(raw.results)) {
    const card = toCard(item, media)
    if (!card || seen.has(`${card.media}:${card.id}`)) continue
    seen.add(`${card.media}:${card.id}`)
    results.push(card)
  }
  return { page: num(raw.page) ?? 1, totalPages: Math.min(500, num(raw.total_pages) ?? 1), results }
}

export function toGenres(value: unknown): Genre[] {
  return arr(obj(value).genres).flatMap((item) => {
    const raw = obj(item)
    const id = num(raw.id)
    const name = str(raw.name)
    return id !== null && name ? [{ id, name }] : []
  })
}

function certification(raw: Raw, media: Media, region: string): string {
  if (media === 'movie') {
    const releases = arr(obj(raw.release_dates).results).map(obj)
    for (const country of [region, 'US']) {
      const entry = releases.find((release) => release.iso_3166_1 === country)
      const found = arr(entry?.release_dates).map(obj).map((date) => str(date.certification)).find(Boolean)
      if (found) return found
    }
    return ''
  }
  const ratings = arr(obj(raw.content_ratings).results).map(obj)
  for (const country of [region, 'US']) {
    const found = str(ratings.find((rating) => rating.iso_3166_1 === country)?.rating)
    if (found) return found
  }
  return ''
}

function trailer(raw: Raw): string | null {
  const videos = arr(obj(raw.videos).results).map(obj).filter((video) => video.site === 'YouTube' && /^[A-Za-z0-9_-]{6,20}$/.test(str(video.key)))
  const pick = videos.find((video) => video.type === 'Trailer' && video.official === true) ?? videos.find((video) => video.type === 'Trailer') ?? videos.find((video) => video.type === 'Teaser')
  return pick ? str(pick.key) : null
}

export function toDetail(value: unknown, media: Media, region: string): TitleDetail | null {
  const raw = obj(value)
  const card = toCard(raw, media)
  if (!card) return null
  const credits = obj(raw.credits)
  const cast = arr(credits.cast).slice(0, 20).flatMap((item) => {
    const person = obj(item)
    const id = num(person.id)
    const name = str(person.name)
    return id !== null && name ? [{ id, name, role: str(person.character), profile: image(person.profile_path) }] : []
  })
  const creators = media === 'tv'
    ? arr(raw.created_by).map((item) => str(obj(item).name)).filter(Boolean)
    : arr(credits.crew).map(obj).filter((person) => person.job === 'Director').map((person) => str(person.name)).filter(Boolean)
  const runtime = media === 'movie' ? num(raw.runtime) : num(arr(raw.episode_run_time)[0])
  const similarSource = arr(obj(raw.recommendations).results).length ? raw.recommendations : raw.similar
  return {
    ...card,
    genreIds: arr(raw.genres).map((genre) => num(obj(genre).id)).filter((id): id is number => id !== null),
    originalTitle: str(media === 'movie' ? raw.original_title : raw.original_name),
    tagline: str(raw.tagline),
    runtime: runtime && runtime > 0 ? runtime : null,
    genres: toGenres(raw),
    certification: certification(raw, media, region),
    status: str(raw.status),
    cast,
    creators: [...new Set(creators)].slice(0, 4),
    similar: toPage(similarSource, media).results.slice(0, 20),
    seasons: media === 'tv'
      ? arr(raw.seasons).map(obj).flatMap((season) => {
        const number = num(season.season_number)
        return number !== null && number > 0
          ? [{ number, name: str(season.name), episodeCount: num(season.episode_count) ?? 0, poster: image(season.poster_path), airDate: str(season.air_date) }]
          : []
      })
      : [],
    trailer: trailer(raw)
  }
}

export function toEpisodes(value: unknown): Episode[] {
  const raw = obj(value)
  const season = num(raw.season_number) ?? 0
  return arr(raw.episodes).map(obj).flatMap((episode) => {
    const number = num(episode.episode_number)
    return number === null ? [] : [{
      season: num(episode.season_number) ?? season,
      episode: number,
      name: str(episode.name),
      overview: str(episode.overview),
      still: image(episode.still_path),
      airDate: str(episode.air_date),
      runtime: num(episode.runtime)
    }]
  })
}

/** TMDB's language tag for a Valley interface language. */
export function tmdbLanguage(language: string): string {
  switch (language) {
    case 'de': return 'de-DE'
    case 'es': return 'es-ES'
    case 'fr': return 'fr-FR'
    case 'zh-CN': return 'zh-CN'
    default: return 'en-US'
  }
}

/** Best search result for a local title: same kind, same year when the file names one, else the most popular. */
export function bestMatch(results: readonly TitleCard[], title: string, year: number | null): TitleCard | null {
  if (!results.length) return null
  const wanted = title.toLowerCase()
  const score = (card: TitleCard): number => {
    let value = 0
    if (year !== null && card.year === String(year)) value += 4
    else if (year !== null && card.year && Math.abs(Number(card.year) - year) === 1) value += 2
    if (card.title.toLowerCase() === wanted) value += 3
    return value
  }
  let best = results[0]
  for (const card of results) if (score(card) > score(best)) best = card
  return year !== null && best.year && Math.abs(Number(best.year) - year) > 1 && score(best) < 3 ? null : best
}
