import { describe, expect, it } from 'vitest'
import { Navigator, normalizeRoute, normalizeTabRoutes } from '../src/data/navigation'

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
