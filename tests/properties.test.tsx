import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import type { MetadataPanelSegment } from '@valley/plugin-sdk'
import { initRuntime } from '../src/runtime'
import { initLocalization } from '../src/localization'
import { disposeStore, getStore } from '../src/data/store'
import { detailQuery, toDetail, toReviews } from '../src/model/tmdb'
import { crewByDepartment, loadReviews, registerProperties } from '../src/ui/Properties'
import { departmentLabel, formatSize } from '../src/ui/format'

const ROOT = '.archive/entertainment'
const SINTEL = {
  id: 45745, title: 'Sintel', release_date: '2010-09-30', runtime: 15, tagline: 'Dragon.', vote_average: 7.1, vote_count: 1234, original_language: 'en', budget: 400000, revenue: 0,
  imdb_id: 'tt1727587', homepage: 'https://durian.blender.org', genres: [{ id: 16, name: 'Animation' }], spoken_languages: [{ english_name: 'English' }], production_countries: [{ name: 'Netherlands' }], production_companies: [{ name: 'Blender Foundation' }],
  credits: { cast: [{ id: 1, name: 'Halina Reijn', character: 'Sintel' }, { id: 3, name: 'Thom Hoffman', character: 'Shaman' }], crew: [{ id: 2, name: 'Colin Levy', job: 'Director', department: 'Directing' }, { id: 4, name: 'Esther Wouda', job: 'Writer', department: 'Writing' }, { id: 4, name: 'Esther Wouda', job: 'Story', department: 'Writing' }, { id: 5, name: 'Jan Morgenstern', job: 'Original Music Composer', department: 'Sound' }] },
  keywords: { keywords: [{ id: 1, name: 'dragon' }, { id: 2, name: 'quest' }] },
  'watch/providers': { results: { CH: { link: 'https://www.themoviedb.org/movie/45745/watch?locale=CH', flatrate: [{ provider_id: 8, provider_name: 'Streamer', logo_path: '/logo.jpg' }], buy: [{ provider_id: 2, provider_name: 'Shop', logo_path: null }] } } },
  videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'eRsGyueVLvQ' }] }
}
const REVIEWS = { page: 1, total_pages: 2, results: [{ id: 'r1', author: 'Kestrel', author_details: { rating: 8 }, created_at: '2021-03-04T10:00:00Z', content: 'A small film with a big heart.', url: 'https://www.themoviedb.org/review/r1' }] }

describe('title extras', () => {
  it('reads crew, keywords, where to watch, money and links', () => {
    const detail = toDetail(SINTEL, 'movie', 'CH')!
    expect(detail).toMatchObject({ voteCount: 1234, budget: 400000, revenue: null, imdbId: 'tt1727587', homepage: 'https://durian.blender.org', keywords: ['dragon', 'quest'], countries: ['Netherlands'], companies: ['Blender Foundation'], languages: ['English'] })
    expect(detail.providers).toEqual([{ id: 8, name: 'Streamer', logo: '/logo.jpg', kind: 'stream' }, { id: 2, name: 'Shop', logo: null, kind: 'buy' }])
    expect(toDetail({ ...SINTEL, homepage: 'javascript:alert(1)', imdb_id: 'nope' }, 'movie', 'CH')).toMatchObject({ homepage: '', imdbId: '' })
    expect(toDetail(SINTEL, 'movie', 'US')!.providers).toEqual([])
    expect(detailQuery('tv').append_to_response).toContain('content_ratings')
  })

  it('groups crew by department, one row per person', () => {
    const groups = crewByDepartment(toDetail(SINTEL, 'movie', 'CH')!.crew)
    expect(groups.map((group) => group.department)).toEqual(['Directing', 'Writing', 'Sound'])
    expect(groups[1].people).toEqual([{ id: 4, name: 'Esther Wouda', jobs: ['Writer', 'Story'], profile: null }])
  })

  it('reads reviews and falls back to English when the interface language has none', async () => {
    expect(toReviews(REVIEWS).results).toEqual([{ id: 'r1', author: 'Kestrel', rating: 8, date: '2021-03-04', content: 'A small film with a big heart.', url: 'https://www.themoviedb.org/review/r1' }])
    const get = vi.fn(async (_path: string, query: Record<string, string | number>) => (query.language === 'en-US' ? REVIEWS : { results: [] }))
    expect(await loadReviews(get, 'movie', 45745, 1, 'de')).toMatchObject({ english: true, totalPages: 2, reviews: [{ id: 'r1' }] })
    expect(get).toHaveBeenLastCalledWith('movie/45745/reviews', { page: 1, language: 'en-US' })
    expect(formatSize(1536)).toBe('1.5 KB')
    expect(departmentLabel('Directing')).toBe('Directing')
    expect(departmentLabel('Weird')).toBe('Weird')
  })
})

let segments: MetadataPanelSegment[] = []
afterEach(async () => {
  cleanup()
  await disposeStore()
  segments = []
})

function setup() {
  const mock = createMockValleyApi({
    manifest: { id: 'cinema', indexState: 'scoped' },
    indexEntries: [{ relPath: `${ROOT}/Movies/Sintel (2010)/Sintel.2010.mkv`, title: 'Sintel', kind: 'file', mtimeMs: 20, size: 3 * 1024 * 1024 }] as never,
    settings: { libraryPath: ROOT },
    overrides: {
      backend: {
        call: vi.fn(async (method: string, payload: { path: string; query: Record<string, unknown> }) => {
          if (method === 'tmdb.state') return { state: 'ok' }
          if (method === 'tmdb.image') return { base64: 'AAAA', mime: 'image/jpeg' }
          if (method !== 'tmdb.get') return null
          if (payload.path === 'search/movie') return { results: [{ ...SINTEL, credits: undefined }] }
          if (payload.path === 'movie/45745') return SINTEL
          if (payload.path === 'movie/45745/reviews') return REVIEWS
          return { results: [] }
        })
      },
      interop: { extensions: { provide: vi.fn((_contract: unknown, segment: MetadataPanelSegment) => { segments.push(segment); return () => { segments = segments.filter((entry) => entry !== segment) } }) } }
    } as never
  })
  initRuntime(mock.api)
  initLocalization(mock.api)
  const store = getStore(mock.api)
  registerProperties(mock.api)
  return { mock, store }
}

const show = (id: string) => {
  const segment = segments.find((entry) => entry.id === id)!
  return render(<>{segment.render({ relPath: '', kind: 'other' as never, tab: { pluginId: 'cinema' } })}</>)
}

describe('Properties tabs', () => {
  it('provides Details always, and Cast & crew and Reviews only while a title is open', () => {
    const { store } = setup()
    expect(segments.map((segment) => segment.id)).toEqual(['cinema.details'])
    act(() => { store.navigation.reset('main', { page: 'title', media: 'movie', id: 45745 }) })
    expect(segments.map((segment) => [segment.id, segment.label, segment.pluginSurfaces])).toEqual([
      ['cinema.details', 'Details', ['main_workspace']], ['cinema.cast', 'Cast & crew', ['main_workspace']], ['cinema.reviews', 'Reviews', ['main_workspace']]
    ])
    for (const segment of segments) expect(segment.icon).toMatch(/^data:image\/svg\+xml,/)
    act(() => { store.navigation.reset('main', { page: 'home' }) })
    expect(segments.map((segment) => segment.id)).toEqual(['cinema.details'])
  })

  it('summarises the library on a list page and describes the open title', async () => {
    const { store, mock } = setup()
    show('cinema.details')
    expect(await screen.findByText('3.0 MB')).toBeInTheDocument()
    cleanup()
    store.navigation.reset('main', { page: 'title', media: 'movie', id: 45745 })
    await waitFor(() => expect(store.localFor('movie', 45745)).toBeTruthy())
    show('cinema.details')
    expect(await screen.findByText('Dragon.')).toBeInTheDocument()
    expect(screen.getByText('Colin Levy')).toBeInTheDocument()
    expect(screen.getByText('Esther Wouda')).toBeInTheDocument()
    expect(screen.getByText('Streamer')).toBeInTheDocument()
    expect(screen.getByText('dragon')).toBeInTheDocument()
    expect(screen.getByText('Your files')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /IMDb/ }))
    await waitFor(() => expect(mock.externalUrls).toEqual(['https://www.imdb.com/title/tt1727587/']))
  })

  it('lists cast and crew by department, and reviews with their ratings', async () => {
    const { store } = setup()
    store.navigation.reset('main', { page: 'title', media: 'movie', id: 45745 })
    show('cinema.cast')
    expect(await screen.findByText('Halina Reijn')).toBeInTheDocument()
    expect(screen.getByText('Sintel')).toBeInTheDocument()
    expect(screen.getByText('Writer, Story')).toBeInTheDocument()
    cleanup()
    show('cinema.reviews')
    expect(await screen.findByText('Kestrel')).toBeInTheDocument()
    expect(screen.getByText('A small film with a big heart.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })
})
