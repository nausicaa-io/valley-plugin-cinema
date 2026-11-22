import type { Media } from '../model/tmdb'
import type { PageSource } from './hooks'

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

export function genreSource(media: Media, genre: number, region: string): PageSource {
  return {
    path: `discover/${media}`,
    media,
    query: { with_genres: genre, sort_by: 'popularity.desc', 'vote_count.gte': 50, ...(media === 'movie' ? { region } : {}) }
  }
}
