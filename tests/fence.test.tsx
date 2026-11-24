import * as React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/runtime'
import { initLocalization } from '../src/localization'
import { disposeStore, getStore } from '../src/data/store'
import { parseCinemaFence, parseTitleRef } from '../src/model/fence'
import { CinemaFenceView, registerCinemaFence } from '../src/ui/Fence'
import codeBlockExamples from '../src/codeBlockExamples.json'

const ROOT = '.archive/entertainment'
const LIBRARY = [
  { relPath: `${ROOT}/Movies/Sintel (2010)/Sintel.2010.mkv`, title: 'Sintel.2010', kind: 'file', mtimeMs: 20 },
  { relPath: `${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, title: 'Pioneer One S01E01', kind: 'file', mtimeMs: 10 }
]
const movie = (id: number, title: string, date: string) => ({ id, media_type: 'movie', title, release_date: date, poster_path: `/p${id}.jpg`, overview: `${title} overview`, vote_average: 7.1 })
const series = { id: 37680, media_type: 'tv', name: 'Pioneer One', first_air_date: '2010-06-16', poster_path: '/p37680.jpg', overview: 'A capsule falls.', vote_average: 6.5 }

function tmdb(path: string, query: Record<string, unknown>): unknown {
  if (path === 'search/movie' && query.query === 'Spring') return { results: query.primary_release_year === 2019 ? [movie(586863, 'One Spring Night', '2019-03-01'), movie(599521, 'Spring', '2019-04-04')] : [] }
  if (path === 'search/multi' && query.query === 'Spring') return { results: [movie(586863, 'One Spring Night', '2019-03-01')] }
  if (path === 'search/movie') return { results: query.query === 'Sintel' ? [movie(45745, 'Sintel', '2010-09-30')] : query.query === 'Big Buck Bunny' ? [movie(10378, 'Big Buck Bunny', '2008-05-30')] : [] }
  if (path === 'search/tv') return { results: query.query === 'Pioneer One' ? [series] : [] }
  if (path === 'search/multi') return { results: query.query === 'Colin Levy' ? [{ id: 2, media_type: 'person', name: 'Colin Levy' }] : query.query === 'Sintel' ? [movie(45745, 'Sintel', '2010-09-30')] : query.query === 'Big Buck Bunny' ? [movie(10378, 'Big Buck Bunny', '2008-05-30')] : [] }
  if (path === 'movie/45745') return { ...movie(45745, 'Sintel', '2010-09-30'), runtime: 15, tagline: 'Dragon.', genres: [{ id: 16, name: 'Animation' }], credits: { cast: [{ id: 1, name: 'Halina Reijn', character: 'Sintel' }], crew: [{ id: 2, name: 'Colin Levy', job: 'Director' }] }, videos: { results: [{ site: 'YouTube', key: 'eRsGyueVLvQ', type: 'Trailer', official: true }] } }
  if (path === 'movie/10378') return { ...movie(10378, 'Big Buck Bunny', '2008-05-30'), runtime: 10 }
  if (path === 'tv/37680') return { ...series, created_by: [{ id: 3, name: 'Josh Bernhard' }], seasons: [{ season_number: 1, name: 'Season 1', episode_count: 2 }] }
  if (path === 'tv/37680/season/1/episode/1') return { season_number: 1, episode_number: 1, name: 'Earthfall', overview: 'The capsule lands.', air_date: '2010-06-16', runtime: 34, vote_average: 7 }
  if (path === 'person/2') return { id: 2, name: 'Colin Levy', known_for_department: 'Directing', place_of_birth: 'Amsterdam', combined_credits: { crew: [{ ...movie(45745, 'Sintel', '2010-09-30'), job: 'Director', department: 'Directing', vote_count: 900 }] } }
  return { results: [] }
}

let mock: ReturnType<typeof createMockValleyApi> | null = null
afterEach(async () => {
  cleanup()
  await disposeStore()
  mock = null
})

function setup(credential: 'ok' | 'absent' = 'ok') {
  const calls: Array<{ method: string; payload: { path?: string; query?: Record<string, unknown> } }> = []
  mock = createMockValleyApi({
    manifest: { id: 'cinema', indexState: 'scoped' },
    indexEntries: LIBRARY as never,
    settings: { libraryPath: ROOT },
    overrides: {
      backend: {
        call: vi.fn(async (method: string, payload: { path: string; query: Record<string, unknown> }) => {
          calls.push({ method, payload })
          if (method === 'tmdb.state') return { state: credential }
          if (method === 'tmdb.get') return tmdb(payload.path, payload.query)
          if (method === 'tmdb.image') return { base64: 'AAAA', mime: 'image/jpeg' }
          return null
        })
      }
    } as never
  })
  initRuntime(mock.api)
  initLocalization(mock.api)
  return { store: getStore(mock.api), calls }
}

describe('cinema fence parsing', () => {
  it('reads titles, ids, years, episodes, people, lists, styles and details', () => {
    expect(parseCinemaFence('Sintel').target).toEqual({ kind: 'title', ref: { media: null, id: null, query: 'Sintel', year: null } })
    expect(parseCinemaFence('film: Sintel (2010)').target).toEqual({ kind: 'title', ref: { media: 'movie', id: null, query: 'Sintel', year: 2010 } })
    expect(parseCinemaFence('title: Sintel\nyear: 2010\ntype: film').target).toEqual({ kind: 'title', ref: { media: 'movie', id: null, query: 'Sintel', year: 2010 } })
    expect(parseCinemaFence('id: 37680\ntype: series').target).toEqual({ kind: 'title', ref: { media: 'tv', id: 37680, query: '', year: null } })
    expect(parseCinemaFence('movie/45745').target).toEqual({ kind: 'title', ref: { media: 'movie', id: 45745, query: '', year: null } })
    expect(parseCinemaFence('series: Pioneer One\nseason: 1\nepisode: 2').target).toEqual({ kind: 'episode', ref: { media: 'tv', id: null, query: 'Pioneer One', year: null }, season: 1, episode: 2 })
    expect(parseCinemaFence('person: Colin Levy').target).toEqual({ kind: 'person', id: null, query: 'Colin Levy' })
    expect(parseCinemaFence('person: 2').target).toEqual({ kind: 'person', id: 2, query: '' })
    expect(parseCinemaFence('list: My list\ntype: series\nlimit: 3')).toMatchObject({ target: { kind: 'myList', media: 'tv' }, style: 'poster', limit: 3 })
    expect(parseCinemaFence('titles:\n  - Sintel (2010)\n  - movie/10378\nstyle: inline')).toMatchObject({ target: { kind: 'titles', refs: [{ query: 'Sintel', year: 2010 }, { media: 'movie', id: 10378 }] }, style: 'inline' })
    expect(parseCinemaFence('film: Sintel\nshow:\n  - where\n  - plot').details).toEqual(['overview', 'where'])
    expect(parseCinemaFence('film: Sintel').details).toEqual(['facts', 'overview', 'genres', 'crew', 'cast'])
    expect(parseCinemaFence('style: poster').target).toBeNull()
    expect(parseCinemaFence('').target).toBeNull()
    expect(parseTitleRef('2001: A Space Odyssey (1968)', null)).toEqual({ media: null, id: null, query: '2001: A Space Odyssey', year: 1968 })
    expect(parseTitleRef('1917', 'movie')).toEqual({ media: 'movie', id: 1917, query: '', year: null })
  })

  it('every example the code block offers is readable', () => {
    for (const example of codeBlockExamples.cinema) expect(parseCinemaFence(example.code).target, example.id).not.toBeNull()
  })
})

describe('cinema fence', () => {
  it('claims the cinema language', () => {
    setup()
    const off = registerCinemaFence()
    expect(mock!.codeBlockRenderers.has('cinema')).toBe(true)
    off()
    expect(mock!.codeBlockRenderers.has('cinema')).toBe(false)
  })

  it('draws a film card from a search, with its facts, crew, cast, play from the library and a trailer', async () => {
    const { store, calls } = setup()
    render(<CinemaFenceView code={'film: Sintel (2010)'} />)
    expect(await screen.findByText('Halina Reijn')).toBeInTheDocument()
    expect(screen.getByText('Colin Levy')).toBeInTheDocument()
    expect(screen.getByText('Animation')).toBeInTheDocument()
    expect(screen.getByText('15 min')).toBeInTheDocument()
    expect(screen.getByText(/uses the TMDB API/)).toBeInTheDocument()
    expect(calls.find((call) => call.payload?.path === 'search/movie')?.payload.query).toMatchObject({ query: 'Sintel', primary_release_year: 2010 })
    await waitFor(() => expect(store.state.matches['movie:sintel:2010']).toBeTruthy())
    fireEvent.click(await screen.findByRole('button', { name: /^Play$/ }))
    expect(mock!.api.workspace.openFile).toHaveBeenCalledWith(`${ROOT}/Movies/Sintel (2010)/Sintel.2010.mkv`, undefined, undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Trailer' }))
    expect(store.trailer).toMatchObject({ key: 'eRsGyueVLvQ', title: 'Sintel' })
    fireEvent.click(screen.getByRole('button', { name: 'My list' }))
    expect(store.isListed({ media: 'movie', id: 45745 })).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Open in Cinema' }))
    expect(store.navigation.route('main')).toEqual({ page: 'title', media: 'movie', id: 45745 })
  })

  it('draws an episode and plays the library file', async () => {
    const { store } = setup()
    await waitFor(() => expect(store.state.matches['tv:pioneer one']).toBeTruthy())
    render(<CinemaFenceView code={'series: Pioneer One\nseason: 1\nepisode: 1'} />)
    expect(await screen.findByText('S01E01 · Earthfall')).toBeInTheDocument()
    expect(screen.getByText('The capsule lands.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Play$/ }))
    expect(mock!.api.workspace.openFile).toHaveBeenCalledWith(`${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, undefined, undefined)
    fireEvent.click(screen.getByText('S01E01 · Earthfall'))
    expect(store.navigation.route('main')).toEqual({ page: 'episode', id: 37680, season: 1, episode: 1 })
  })

  it('draws a person with what they are known for', async () => {
    const { store } = setup()
    render(<CinemaFenceView code={'person: Colin Levy'} />)
    expect(await screen.findByText('Amsterdam')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sintel' }))
    expect(store.navigation.route('main')).toEqual({ page: 'title', media: 'movie', id: 45745 })
  })

  it('draws posters and inline chips for a list of titles and says which one TMDB does not know', async () => {
    setup()
    render(<CinemaFenceView code={'titles:\n  - Big Buck Bunny (2008)\n  - Sintel (2010)\n  - No Such Film\nstyle: poster'} />)
    expect(await screen.findByTitle('Big Buck Bunny')).toBeInTheDocument()
    expect(await screen.findByTitle('Sintel')).toBeInTheDocument()
    expect(await screen.findByText('TMDB has no title or person called “No Such Film”.')).toBeInTheDocument()
    cleanup()
    render(<CinemaFenceView code={'film: Big Buck Bunny\nstyle: inline'} />)
    expect(await screen.findByText('Big Buck Bunny')).toBeInTheDocument()
    expect(screen.getByText('2008')).toBeInTheDocument()
    cleanup()
    render(<CinemaFenceView code={'titles:\n  - Spring (2019)\nstyle: inline'} />)
    expect(await screen.findByText('Spring')).toBeInTheDocument()
    expect(screen.queryByText('One Spring Night')).toBeNull()
  })

  it('shows my list without asking TMDB, and asks for a key where the catalogue is needed', async () => {
    const { store, calls } = setup('absent')
    store.toggleListed({ media: 'movie', id: 10378, title: 'Big Buck Bunny', year: '2008', poster: null, backdrop: null })
    render(<CinemaFenceView code={'list: my list'} />)
    expect(await screen.findByTitle('Big Buck Bunny')).toBeInTheDocument()
    cleanup()
    render(<CinemaFenceView code={'film: Sintel'} />)
    expect(await screen.findByText('Add a TMDB key in Settings → Cinema.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }))
    expect(mock!.api.workspace.openOwnSettings).toHaveBeenCalled()
    expect(calls.some((call) => call.method === 'tmdb.get')).toBe(false)
  })

  it('explains an empty block', async () => {
    const { store } = setup()
    render(<CinemaFenceView code={'style: card'} />)
    expect(screen.getByText(/Name a film, series or person/)).toBeInTheDocument()
    await waitFor(() => expect(store.credential).toBe('ok'))
  })
})
