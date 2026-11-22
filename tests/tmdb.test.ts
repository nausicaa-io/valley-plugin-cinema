import { describe, expect, it } from 'vitest'
import { bestMatch, toCard, toDetail, toEpisodes, toPage, tmdbLanguage } from '../src/model/tmdb'

const movie = { id: 10378, title: 'Big Buck Bunny', release_date: '2008-05-30', poster_path: '/poster.jpg', backdrop_path: '/back.jpg', overview: 'A rabbit.', vote_average: 6.43, genre_ids: [16] }

describe('TMDB normalizers', () => {
  it('turns list results into cards, skipping people, broken entries and duplicates', () => {
    const page = toPage({ page: 1, total_pages: 900, results: [{ ...movie, media_type: 'movie' }, { id: 1, media_type: 'person', name: 'Someone' }, { media_type: 'tv', name: 'No id' }, { ...movie, media_type: 'movie' }, { id: 5, media_type: 'tv', name: 'Show', first_air_date: '2010-01-01', poster_path: 'javascript:x' }] })
    expect(page.totalPages).toBe(500)
    expect(page.results).toEqual([
      { media: 'movie', id: 10378, title: 'Big Buck Bunny', year: '2008', poster: '/poster.jpg', backdrop: '/back.jpg', overview: 'A rabbit.', rating: 6.4, genreIds: [16] },
      { media: 'tv', id: 5, title: 'Show', year: '2010', poster: null, backdrop: null, overview: '', rating: 0, genreIds: [] }
    ])
    expect(toCard(movie)).toBeNull()
    expect(toCard(movie, 'movie')?.title).toBe('Big Buck Bunny')
  })

  it('reads a title page with cast, director, certification, seasons and recommendations', () => {
    const detail = toDetail({
      ...movie, runtime: 10, tagline: 'Big.', genres: [{ id: 16, name: 'Animation' }], status: 'Released',
      credits: { cast: [{ id: 1, name: 'Bunny', character: 'Himself', profile_path: null }], crew: [{ id: 2, name: 'Sacha', job: 'Director' }, { id: 3, name: 'X', job: 'Writer' }] },
      release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: '' }, { certification: 'G' }] }] },
      recommendations: { results: [{ id: 45745, title: 'Sintel', release_date: '2010-09-30' }] },
      videos: { results: [{ site: 'YouTube', type: 'Teaser', key: 'abcdefg' }, { site: 'YouTube', type: 'Trailer', key: 'YE7VzlLtp-4' }] }
    }, 'movie', 'CH')!
    expect(detail).toMatchObject({ runtime: 10, certification: 'G', creators: ['Sacha'], trailer: 'YE7VzlLtp-4', genres: [{ id: 16, name: 'Animation' }] })
    expect(detail.cast).toEqual([{ id: 1, name: 'Bunny', role: 'Himself', profile: null }])
    expect(detail.similar.map((card) => card.title)).toEqual(['Sintel'])
    const show = toDetail({ id: 9, name: 'Pioneer One', first_air_date: '2010-06-16', episode_run_time: [], created_by: [{ name: 'Josh' }], seasons: [{ season_number: 0, name: 'Specials' }, { season_number: 1, name: 'Season 1', episode_count: 6 }], content_ratings: { results: [{ iso_3166_1: 'CH', rating: '12' }] } }, 'tv', 'CH')!
    expect(show).toMatchObject({ runtime: null, certification: '12', creators: ['Josh'] })
    expect(show.seasons).toEqual([{ number: 1, name: 'Season 1', episodeCount: 6, poster: null, airDate: '' }])
    expect(toEpisodes({ season_number: 1, episodes: [{ episode_number: 1, name: 'Earthfall', runtime: 34 }] })).toEqual([{ season: 1, episode: 1, name: 'Earthfall', overview: '', still: null, airDate: '', runtime: 34 }])
  })

  it('matches a local title by year first, refusing a far-off year', () => {
    const cards = toPage({ results: [{ id: 1, title: 'Sintel', release_date: '2005-01-01' }, { id: 2, title: 'Sintel', release_date: '2010-09-30' }] }, 'movie').results
    expect(bestMatch(cards, 'Sintel', 2010)?.id).toBe(2)
    expect(bestMatch(cards, 'Sintel', null)?.id).toBe(1)
    expect(bestMatch(toPage({ results: [{ id: 3, title: 'Other', release_date: '1990-01-01' }] }, 'movie').results, 'Sintel', 2010)).toBeNull()
    expect(bestMatch([], 'Sintel', 2010)).toBeNull()
  })

  it('asks TMDB in the interface language', () => {
    expect(tmdbLanguage('de')).toBe('de-DE')
    expect(tmdbLanguage('zh-CN')).toBe('zh-CN')
    expect(tmdbLanguage('it')).toBe('en-US')
  })
})
