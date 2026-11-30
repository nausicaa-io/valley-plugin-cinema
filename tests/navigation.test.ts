import { describe, expect, it } from 'vitest'
import { Navigator, discoverRoute, normalizeRoute, normalizeTabRoutes } from '../src/data/navigation'
import { discoverSource } from '../src/ui/shelves'

describe('tab history', () => {
  it('walks back and forward, and typing replaces one stop', () => {
    const nav = new Navigator()
    nav.push('main', { page: 'browse', media: 'movie' })
    nav.push('main', { page: 'search', query: 'si' })
    nav.replace('main', { page: 'search', query: 'sintel' })
    expect(nav.route('main')).toEqual({ page: 'search', query: 'sintel' })
    expect(nav.back('main')).toBe(true)
    expect(nav.route('main')).toEqual({ page: 'browse', media: 'movie' })
    expect(nav.canGoForward('main')).toBe(true)
    nav.push('main', { page: 'myList' })
    expect(nav.canGoForward('main')).toBe(false)
  })

  it('reopens a restored tab on its saved page and reports every tab’s page', () => {
    const nav = new Navigator({ 'tab-abc': { page: 'title', media: 'movie', id: 45745 } })
    expect(nav.route('tab-abc')).toEqual({ page: 'title', media: 'movie', id: 45745 })
    expect(nav.canGoBack('tab-abc')).toBe(false)
    nav.push('main', { page: 'myList' })
    expect(nav.routes()).toEqual({ 'tab-abc': { page: 'title', media: 'movie', id: 45745 }, main: { page: 'myList' } })
  })

  it('accepts only well-formed saved routes', () => {
    expect(normalizeRoute({ page: 'title', media: 'tv', id: 37680 })).toEqual({ page: 'title', media: 'tv', id: 37680 })
    expect(normalizeRoute({ page: 'title', media: 'person', id: 1 })).toBeNull()
    expect(normalizeRoute({ page: 'local', key: '../x' })).toBeNull()
    expect(normalizeRoute({ page: 'library', filter: 'all', extra: true })).toEqual({ page: 'library', filter: 'all' })
    expect(normalizeTabRoutes({ main: { page: 'home' }, 'tab-x1': { page: 'nope' }, 'evil id': { page: 'home' } })).toEqual({ main: { page: 'home' } })
  })
})

describe('genre routes', () => {
  it('keeps several genres and reads the older one-genre form', () => {
    expect(normalizeRoute({ page: 'genre', media: 'tv', genres: [{ id: 18, name: 'Drama' }, { id: 37, name: 'Western' }] })).toEqual({ page: 'genre', media: 'tv', genres: [{ id: 18, name: 'Drama' }, { id: 37, name: 'Western' }] })
    expect(normalizeRoute({ page: 'genre', media: 'movie', genre: 16, name: 'Animation' })).toEqual({ page: 'genre', media: 'movie', genres: [{ id: 16, name: 'Animation' }] })
    expect(normalizeRoute({ page: 'genre', media: 'movie', genres: [] })).toEqual({ page: 'browse', media: 'movie' })
    expect(normalizeRoute({ page: 'genre', media: 'film', genres: [] })).toBeNull()
  })
})

describe('filters', () => {
  it('leaves unused filters out and falls back to the Films or Series page', () => {
    expect(discoverRoute('movie', [], [1, 10], [null, null])).toEqual({ page: 'browse', media: 'movie' })
    expect(discoverRoute('tv', [], [7, 10], [1990, null])).toEqual({ page: 'genre', media: 'tv', genres: [], rating: [7, 10], years: [1990, null] })
    expect(normalizeRoute({ page: 'genre', media: 'movie', genres: [], rating: [9.3, 2], years: [2010, 2001] })).toEqual({ page: 'genre', media: 'movie', genres: [], rating: [2, 9.5], years: [2001, 2010] })
  })

  it('asks TMDB for every used filter and nothing else', () => {
    expect(discoverSource({ page: 'genre', media: 'tv', genres: [{ id: 18, name: 'Drama' }, { id: 37, name: 'Western' }], rating: [6.5, 10], years: [1990, 2005] }, 'CH').query).toEqual({
      with_genres: '18,37', sort_by: 'popularity.desc', 'vote_count.gte': 50, 'vote_average.gte': 6.5, 'first_air_date.gte': '1990-01-01', 'first_air_date.lte': '2005-12-31'
    })
    expect(discoverSource({ page: 'genre', media: 'movie', genres: [], years: [null, 1980] }, 'CH').query).toEqual({ sort_by: 'popularity.desc', 'vote_count.gte': 50, region: 'CH', 'primary_release_date.lte': '1980-12-31' })
  })
})
