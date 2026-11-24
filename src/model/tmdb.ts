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

export interface CrewMember {
  id: number
  name: string
  job: string
  department: string
  profile: string | null
}

export interface Provider {
  id: number
  name: string
  logo: string | null
  kind: 'stream' | 'rent' | 'buy'
}

export interface Review {
  id: string
  author: string
  rating: number | null
  date: string
  content: string
  url: string
}

export interface TitleDetail extends TitleCard {
  originalTitle: string
  originalLanguage: string
  releaseDate: string
  lastAirDate: string
  voteCount: number
  budget: number | null
  revenue: number | null
  episodeCount: number | null
  homepage: string
  imdbId: string
  countries: string[]
  languages: string[]
  companies: string[]
  networks: string[]
  keywords: string[]
  crew: CrewMember[]
  providers: Provider[]
  providersLink: string
  tagline: string
  runtime: number | null
  genres: Array<{ id: number; name: string }>
  certification: string
  status: string
  cast: Person[]
  creators: string[]
  /** Creators of a series with their TMDB ids, for links. */
  creatorPeople: Array<{ id: number; name: string }>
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
const httpUrl = (value: unknown): string => (typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value) ? value : '')
const names = (value: unknown, key = 'name'): string[] => arr(value).map((item) => str(obj(item)[key])).filter(Boolean)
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

/** The people among `search/multi` results, best known first as TMDB orders them. */
export function toPersonResults(value: unknown): Array<{ id: number; name: string; profile: string | null }> {
  return arr(obj(value).results).flatMap((item) => {
    const raw = obj(item)
    const id = num(raw.id)
    const name = str(raw.name)
    return raw.media_type === 'person' && id !== null && name ? [{ id, name, profile: image(raw.profile_path) }] : []
  })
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
  const cast = arr(credits.cast).slice(0, 80).flatMap((item) => {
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
  const crew = arr(credits.crew).slice(0, 200).flatMap((item) => {
    const person = obj(item)
    const id = num(person.id)
    const name = str(person.name)
    return id !== null && name ? [{ id, name, job: str(person.job), department: str(person.department), profile: image(person.profile_path) }] : []
  })
  const watch = obj(obj(obj(raw['watch/providers']).results)[region])
  const providers: Provider[] = []
  for (const [field, kind] of [['flatrate', 'stream'], ['rent', 'rent'], ['buy', 'buy']] as const) {
    for (const item of arr(watch[field])) {
      const entry = obj(item)
      const id = num(entry.provider_id)
      const name = str(entry.provider_name)
      if (id !== null && name && !providers.some((known) => known.id === id && known.kind === kind)) providers.push({ id, name, logo: image(entry.logo_path), kind })
    }
  }
  const keywordSource = obj(raw.keywords)
  const money = (value: unknown): number | null => { const amount = num(value); return amount && amount > 0 ? amount : null }
  return {
    ...card,
    originalLanguage: str(raw.original_language),
    releaseDate: str(media === 'movie' ? raw.release_date : raw.first_air_date),
    lastAirDate: media === 'tv' ? str(raw.last_air_date) : '',
    voteCount: num(raw.vote_count) ?? 0,
    budget: media === 'movie' ? money(raw.budget) : null,
    revenue: media === 'movie' ? money(raw.revenue) : null,
    episodeCount: media === 'tv' ? num(raw.number_of_episodes) : null,
    homepage: httpUrl(raw.homepage),
    imdbId: /^tt\d{5,10}$/.test(str(raw.imdb_id) || str(obj(raw.external_ids).imdb_id)) ? (str(raw.imdb_id) || str(obj(raw.external_ids).imdb_id)) : '',
    countries: names(raw.production_countries),
    languages: names(raw.spoken_languages, 'english_name'),
    companies: names(raw.production_companies).slice(0, 6),
    networks: names(raw.networks).slice(0, 6),
    keywords: names(media === 'movie' ? keywordSource.keywords : keywordSource.results).slice(0, 24),
    crew,
    providers,
    providersLink: httpUrl(watch.link),
    genreIds: arr(raw.genres).map((genre) => num(obj(genre).id)).filter((id): id is number => id !== null),
    originalTitle: str(media === 'movie' ? raw.original_title : raw.original_name),
    tagline: str(raw.tagline),
    runtime: runtime && runtime > 0 ? runtime : null,
    genres: toGenres(raw),
    certification: certification(raw, media, region),
    status: str(raw.status),
    cast,
    creators: [...new Set(creators)].slice(0, 4),
    creatorPeople: media === 'tv' ? arr(raw.created_by).map(obj).flatMap((person) => { const id = num(person.id); const name = str(person.name); return id !== null && name ? [{ id, name }] : [] }) : [],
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

/** The one title request both the page and the sidebar make, so they share one answer. */
export function detailQuery(media: Media): { append_to_response: string } {
  return { append_to_response: `credits,recommendations,similar,videos,keywords,external_ids,watch/providers,${media === 'movie' ? 'release_dates' : 'content_ratings'}` }
}

export function toReviews(value: unknown): Page<Review> {
  const raw = obj(value)
  const results = arr(raw.results).map(obj).flatMap((review) => {
    const id = str(review.id)
    const content = str(review.content).trim()
    if (!id || !content) return []
    const details = obj(review.author_details)
    const rating = num(details.rating)
    return [{ id, author: str(review.author) || str(details.username), rating: rating !== null && rating >= 0 && rating <= 10 ? rating : null, date: str(review.created_at).slice(0, 10), content: content.slice(0, 20000), url: httpUrl(review.url) }]
  })
  return { page: num(raw.page) ?? 1, totalPages: num(raw.total_pages) ?? 1, results }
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

/** One title a person worked on, with every role they had in it. */
export interface PersonCredit extends TitleCard {
  roles: string[]
  department: 'Acting' | string
  date: string
  votes: number
}

export interface PersonDetail {
  id: number
  name: string
  biography: string
  birthday: string
  deathday: string
  placeOfBirth: string
  knownFor: string
  profile: string | null
  alsoKnownAs: string[]
  homepage: string
  imdbId: string
  acting: PersonCredit[]
  crew: PersonCredit[]
}

export function personQuery(): { append_to_response: string } {
  return { append_to_response: 'combined_credits,external_ids' }
}

function personCredits(items: unknown[], role: 'character' | 'job'): PersonCredit[] {
  const byTitle = new Map<string, PersonCredit>()
  for (const item of items) {
    const raw = obj(item)
    const card = toCard(raw)
    if (!card) continue
    const key = `${card.media}:${card.id}`
    const label = str(raw[role]).trim()
    const known = byTitle.get(key)
    if (known) {
      if (label && !known.roles.includes(label)) known.roles.push(label)
      continue
    }
    byTitle.set(key, {
      ...card,
      roles: label ? [label] : [],
      department: role === 'character' ? 'Acting' : str(raw.department) || 'Crew',
      date: str(card.media === 'movie' ? raw.release_date : raw.first_air_date),
      votes: num(raw.vote_count) ?? 0
    })
  }
  // Newest first; titles without a date (announced) lead.
  return [...byTitle.values()].sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'))
}

export function toPerson(value: unknown): PersonDetail | null {
  const raw = obj(value)
  const id = num(raw.id)
  const name = str(raw.name)
  if (id === null || !name) return null
  const credits = obj(raw.combined_credits)
  const imdb = str(raw.imdb_id) || str(obj(raw.external_ids).imdb_id)
  return {
    id,
    name,
    biography: str(raw.biography).trim().slice(0, 20000),
    birthday: /^\d{4}-\d{2}-\d{2}$/.test(str(raw.birthday)) ? str(raw.birthday) : '',
    deathday: /^\d{4}-\d{2}-\d{2}$/.test(str(raw.deathday)) ? str(raw.deathday) : '',
    placeOfBirth: str(raw.place_of_birth),
    knownFor: str(raw.known_for_department),
    profile: image(raw.profile_path),
    alsoKnownAs: arr(raw.also_known_as).map(str).filter(Boolean).slice(0, 6),
    homepage: httpUrl(raw.homepage),
    imdbId: /^nm\d{5,10}$/.test(imdb) ? imdb : '',
    acting: personCredits(arr(credits.cast).slice(0, 600), 'character'),
    crew: personCredits(arr(credits.crew).slice(0, 600), 'job')
  }
}

/** The titles a person is best known for: their most-voted work in their own department, without talk shows and award broadcasts. */
export function knownForCredits(person: PersonDetail, count = 16): PersonCredit[] {
  const own = person.knownFor && person.knownFor !== 'Acting' ? person.crew.filter((credit) => credit.department === person.knownFor) : person.acting
  const pool = own.length ? own : [...person.acting, ...person.crew]
  const seen = new Set<string>()
  return [...pool]
    .filter((credit) => !(credit.media === 'tv' && credit.genreIds.some((genre) => genre === 10767 || genre === 10763)))
    .sort((a, b) => b.votes - a.votes)
    .filter((credit) => { const key = `${credit.media}:${credit.id}`; if (seen.has(key)) return false; seen.add(key); return true })
    .slice(0, count)
}

/** Age in whole years at `until` (today when the person is alive). */
export function ageOn(birthday: string, until: string): number | null {
  if (!birthday || !until) return null
  const [by, bm, bd] = birthday.split('-').map(Number)
  const [uy, um, ud] = until.split('-').map(Number)
  const age = uy - by - (um < bm || (um === bm && ud < bd) ? 1 : 0)
  return age >= 0 && age < 130 ? age : null
}

export interface EpisodeDetail extends Episode {
  showId: number
  rating: number
  voteCount: number
  guestStars: Person[]
  crew: CrewMember[]
  stills: string[]
  trailer: string | null
}

export function episodeQuery(): { append_to_response: string } {
  return { append_to_response: 'credits,images,videos' }
}

export function toEpisodeDetail(value: unknown, showId: number): EpisodeDetail | null {
  const raw = obj(value)
  const [base] = toEpisodes({ season_number: raw.season_number, episodes: [raw] })
  if (!base) return null
  const credits = obj(raw.credits)
  const people = (list: unknown[], role: 'character' | 'job'): Array<Person & { department: string }> => list.slice(0, 60).flatMap((item) => {
    const person = obj(item)
    const id = num(person.id)
    const name = str(person.name)
    return id !== null && name ? [{ id, name, role: str(person[role]), profile: image(person.profile_path), department: str(person.department) }] : []
  })
  const guests = people(arr(raw.guest_stars).length ? arr(raw.guest_stars) : arr(credits.guest_stars), 'character')
  const crewSource = arr(raw.crew).length ? arr(raw.crew) : arr(credits.crew)
  return {
    ...base,
    showId,
    rating: Math.round((num(raw.vote_average) ?? 0) * 10) / 10,
    voteCount: num(raw.vote_count) ?? 0,
    guestStars: guests.map(({ id, name, role, profile }) => ({ id, name, role, profile })),
    crew: people(crewSource, 'job').map(({ id, name, role, profile, department }) => ({ id, name, job: role, department, profile })),
    stills: arr(obj(raw.images).stills).map((still) => image(obj(still).file_path)).filter((path): path is string => path !== null).slice(0, 12),
    trailer: trailer(raw)
  }
}
