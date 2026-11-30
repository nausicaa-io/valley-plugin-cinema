import type { Media } from '../model/tmdb'
import type { PageSource } from './hooks'
import type { TmdbQuery } from '../data/tmdbClient'
import { RATING_MAX, RATING_MIN, type Route } from '../data/navigation'

export interface ShelfDefinition {
  id: string
  /** Catalogue key of the shelf title. */
  label: string
  source: (region: string) => PageSource
}

const list = (id: string, path: string, media?: Media, regional = false): ShelfDefinition => ({
  id,
  label: `shelf.${id}`,
  source: (region) => ({ path, media, query: regional ? { region } : {} })
})

/** The catalogue's home page, top to bottom. */
export const HOME_SHELVES: readonly ShelfDefinition[] = [
  list('trending', 'trending/all/week'),
  list('popularMovies', 'movie/popular', 'movie', true),
  list('popularSeries', 'tv/popular', 'tv'),
  list('nowPlaying', 'movie/now_playing', 'movie', true),
  list('topMovies', 'movie/top_rated', 'movie', true),
  list('topSeries', 'tv/top_rated', 'tv'),
  list('upcoming', 'movie/upcoming', 'movie', true),
  list('onAir', 'tv/on_the_air', 'tv')
]

/** Films and Series pages: these shelves, then one per genre. */
export const BROWSE_SHELVES: Record<Media, readonly ShelfDefinition[]> = {
  movie: [
    list('trendingMovies', 'trending/movie/week', 'movie'),
    list('popularMovies', 'movie/popular', 'movie', true),
    list('nowPlaying', 'movie/now_playing', 'movie', true),
    list('topMovies', 'movie/top_rated', 'movie', true),
    list('upcoming', 'movie/upcoming', 'movie', true)
  ],
  tv: [
    list('trendingSeries', 'trending/tv/week', 'tv'),
    list('popularSeries', 'tv/popular', 'tv'),
    list('onAir', 'tv/on_the_air', 'tv'),
    list('topSeries', 'tv/top_rated', 'tv'),
    list('airingToday', 'tv/airing_today', 'tv')
  ]
}

const ALL = [...HOME_SHELVES, ...BROWSE_SHELVES.movie, ...BROWSE_SHELVES.tv]
export const shelfById = (id: string): ShelfDefinition | undefined => ALL.find((shelf) => shelf.id === id)

/** A genre route's list (30 Nov): every picked genre, the rating range and the year range narrow it. */
export function discoverSource(route: Extract<Route, { page: 'genre' }>, region: string): PageSource {
  const date = route.media === 'movie' ? 'primary_release_date' : 'first_air_date'
  const source = genreSource(route.media, route.genres.map((genre) => genre.id), region)
  const query: TmdbQuery = { ...source.query }
  if (!route.genres.length) delete query.with_genres
  if (route.rating && route.rating[0] > RATING_MIN) query['vote_average.gte'] = route.rating[0]
  if (route.rating && route.rating[1] < RATING_MAX) query['vote_average.lte'] = route.rating[1]
  if (route.years?.[0]) query[`${date}.gte`] = `${route.years[0]}-01-01`
  if (route.years?.[1]) query[`${date}.lte`] = `${route.years[1]}-12-31`
  return { ...source, query }
}

/** Several genres narrow the list: a title must have every one of them. */
export function genreSource(media: Media, genre: number | readonly number[], region: string): PageSource {
  return {
    path: `discover/${media}`,
    media,
    query: { with_genres: typeof genre === 'number' ? genre : genre.join(','), sort_by: 'popularity.desc', 'vote_count.gte': 50, ...(media === 'movie' ? { region } : {}) }
  }
}
