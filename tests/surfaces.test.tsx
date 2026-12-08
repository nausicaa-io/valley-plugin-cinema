import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/runtime'
import { initLocalization } from '../src/localization'
import { disposeStore, getStore } from '../src/data/store'
import { Page } from '../src/ui/Page'
import { Panel } from '../src/ui/Panel'
import { Settings } from '../src/ui/Settings'
import { AttachFilesDialog } from '../src/ui/Downloads'
import { IDLE_STEP } from '../src/ui/parts'
import { registerSurfaces } from '../src/ui/surfaces'

const ROOT = '.archive/entertainment'
const LIBRARY = [
  { relPath: `${ROOT}/Movies/Sintel (2010)/Sintel.2010.mkv`, title: 'Sintel.2010', kind: 'file', mtimeMs: 20 },
  { relPath: `${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, title: 'Pioneer One S01E01', kind: 'file', mtimeMs: 10 },
  { relPath: `${ROOT}/Home Video (2023).mp4`, title: 'Home Video (2023)', kind: 'file', mtimeMs: 5 }
]
const card = (id: number, title: string, media: 'movie' | 'tv' = 'movie') => (media === 'movie'
  ? { id, media_type: media, title, release_date: '2010-09-30', poster_path: `/p${id}.jpg`, backdrop_path: `/b${id}.jpg`, overview: `${title} overview`, vote_average: 7.1 }
  : { id, media_type: media, name: title, first_air_date: '2010-06-16', poster_path: `/p${id}.jpg`, backdrop_path: `/b${id}.jpg`, overview: `${title} overview`, vote_average: 6.5 })

function tmdb(path: string, query: Record<string, unknown>): unknown {
  if (path === 'search/movie') return { results: query.query === 'Sintel' ? [card(45745, 'Sintel')] : [] }
  if (path === 'search/tv') return { results: [card(37680, 'Pioneer One', 'tv')] }
  if (path === 'movie/45745') return { ...card(45745, 'Sintel'), runtime: 15, tagline: 'Dragon.', genres: [{ id: 16, name: 'Animation' }], credits: { cast: [{ id: 1, name: 'Halina Reijn', character: 'Sintel' }], crew: [{ id: 2, name: 'Colin Levy', job: 'Director' }] }, recommendations: { results: [card(10378, 'Big Buck Bunny')] } }
  if (path === 'tv/37680') return { ...card(37680, 'Pioneer One', 'tv'), seasons: [{ season_number: 1, name: 'Season 1', episode_count: 2 }] }
  if (path === 'tv/37680/season/1') return { season_number: 1, episodes: [{ episode_number: 1, name: 'Earthfall' }, { episode_number: 2, name: 'The Man From Mars' }] }
  if (path.startsWith('genre/')) return { genres: [{ id: 16, name: 'Animation' }] }
  return { page: 1, total_pages: 1, results: [card(10378, 'Big Buck Bunny'), card(45745, 'Sintel'), card(37680, 'Pioneer One', 'tv')] }
}

let mock: ReturnType<typeof createMockValleyApi> | null = null
afterEach(async () => {
  cleanup()
  await disposeStore()
  mock = null
})

function setup(credential: 'ok' | 'absent' = 'ok', settings: Record<string, unknown> = {}) {
  const calls: Array<{ method: string; payload: unknown }> = []
  mock = createMockValleyApi({
    manifest: { id: 'cinema', indexState: 'scoped' },
    indexEntries: LIBRARY as never,
    settings: { libraryPath: ROOT, ...settings },
    overrides: {
      backend: {
        call: vi.fn(async (method: string, payload: { path: string; query: Record<string, unknown>; value?: string }) => {
          calls.push({ method, payload })
          if (method === 'tmdb.state') return { state: credential }
          if (method === 'tmdb.get') return tmdb(payload.path, payload.query)
          if (method === 'tmdb.image') return { base64: 'AAAA', mime: 'image/jpeg' }
          if (method === 'local.image') return null
          if (method === 'tmdb.setCredential') return payload.value === 'f'.repeat(32) ? { ok: false, reason: 'rejected' } : { ok: true }
          return null
        })
      }
    } as never
  })
  initRuntime(mock.api)
  initLocalization(mock.api)
  const store = getStore(mock.api)
  return { mock, store, calls }
}

const navigation = { setController: vi.fn() }

describe('Cinema page', () => {
  it('gives the host menu a link and a bookmark of the open page, walks Cinema’s history and restores a route', () => {
    const { mock, store } = setup()
    const provide = vi.spyOn(mock.api.interop.extensions, 'provide')
    const off = registerSurfaces(mock.api, store)
    const surface = provide.mock.calls.map((call) => call[1] as { surface?: string }).find((value) => value.surface === 'main_workspace') as unknown as {
      getSnapshot(instanceId?: string): { title: string; view: Record<string, unknown>; bookmark?: { title: string; description: string; state: unknown }; navigation: { canGoBack: boolean; goBack(): void } }
      restore(state: Record<string, unknown>, instanceId?: string): void
    }
    const sintel = { page: 'title', media: 'movie', id: 45745 }
    store.navigation.reset('tab-a', sintel as never)
    store.setTabTitle('tab-a', 'Sintel')
    const snapshot = surface.getSnapshot('tab-a')
    expect(snapshot.view).toEqual({ route: sintel })
    expect(snapshot.bookmark).toMatchObject({ title: 'Sintel', description: 'Cinema · Film', state: { route: sintel } })
    surface.restore({ route: { page: 'person', id: 7 } }, 'tab-a')
    expect(store.navigation.route('tab-a')).toEqual({ page: 'person', id: 7 })
    expect(surface.getSnapshot('tab-a').navigation.canGoBack).toBe(true)
    surface.getSnapshot('tab-a').navigation.goBack()
    expect(store.navigation.route('tab-a')).toEqual(sintel)
    expect(() => surface.restore({ route: { page: 'nowhere' } }, 'tab-a')).toThrow()
    expect(surface.getSnapshot().title).toBe('Cinema')
    surface.restore({ route: sintel }, 'tab-fresh')
    expect(store.navigation.route('tab-fresh')).toEqual(sintel)
    expect(surface.getSnapshot('tab-fresh').navigation.canGoBack).toBe(false)
    off()
  })

  it('shows the catalogue home with a banner and shelves, and opens a title with its files, cast and similar titles', async () => {
    const { store } = setup()
    render(<Page navigation={navigation} />)
    expect(await screen.findByText('Trending this week')).toBeInTheDocument()
    expect((await screen.findAllByText('Big Buck Bunny')).length).toBeGreaterThan(0)
    // The library's files are identified in the background.
    await waitFor(() => expect(store.state.matches['movie:sintel:2010']).toMatchObject({ id: 45745, media: 'movie' }))
    await waitFor(() => expect(store.state.matches['tv:pioneer one']).toMatchObject({ id: 37680, media: 'tv' }))
    expect(store.state.matches['movie:home video:2023']).toBeNull()
    expect(await screen.findByText('From your library')).toBeInTheDocument()
    fireEvent.click(screen.getAllByTitle('Sintel')[0])
    expect(await screen.findByText('Dragon.')).toBeInTheDocument()
    expect(screen.getByText('Halina Reijn')).toBeInTheDocument()
    expect(screen.getByText('Colin Levy')).toBeInTheDocument()
    expect(screen.getByText('More like this')).toBeInTheDocument()
    expect(navigation.setController).toHaveBeenLastCalledWith(expect.objectContaining({ canGoBack: true }))
    fireEvent.click(screen.getAllByRole('button', { name: /^Play$/ })[0])
    expect(mock!.api.workspace.openFile).toHaveBeenCalledWith(`${ROOT}/Movies/Sintel (2010)/Sintel.2010.mkv`, undefined, undefined)
    fireEvent.click(screen.getAllByRole('button', { name: 'My list' })[0])
    expect(store.isListed({ media: 'movie', id: 45745 })).toBe(true)
  })

  it('attaches a file the library folder already holds to the open film, keeps its language and never copies it (8 Dec)', async () => {
    const { mock, store } = setup()
    const importDropped = vi.spyOn(mock.api.files, 'importDropped')
    await waitFor(() => expect(store.state.matches['movie:sintel:2010']).toBeTruthy())
    store.navigation.reset('main', { page: 'title', media: 'movie', id: 45745 })
    render(<Page navigation={navigation} />)
    expect(await screen.findByText('Dragon.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Attach files to a film' }))
    expect(await screen.findByText('Change')).toBeInTheDocument()
    expect(screen.getByText('Attached')).toBeInTheDocument()
    expect(screen.queryByText('Pioneer One S01E01.mkv')).toBeNull()
    expect(screen.queryByRole('button', { name: /Choose files/ })).toBeNull()
    fireEvent.click(screen.getByText('Home Video (2023).mp4'))
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Language' }).at(-1)!, { target: { value: 'de' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach' }))
    const path = `${ROOT}/Home Video (2023).mp4`
    await waitFor(() => expect(store.state.files[path]).toMatchObject({ language: 'de', title: { key: 'movie:sintel:2010', title: 'Sintel', year: 2010 } }))
    expect(store.state.matches['movie:sintel:2010']).toMatchObject({ id: 45745, manual: true })
    expect(importDropped).not.toHaveBeenCalled()
  })

  it('draws a long file list in view first and the rest while idle, at the same height, and keeps picks while filtering (8 Dec)', async () => {
    const films = Array.from({ length: 100 }, (_, index) => ({ relPath: `${ROOT}/Movies/Film ${index} (2001)/Film ${index} (2001).mkv`, title: `Film ${index}`, kind: 'file', mtimeMs: index, size: 1000 }))
    mock = createMockValleyApi({ manifest: { id: 'cinema', indexState: 'scoped' }, indexEntries: films as never, settings: { libraryPath: ROOT }, overrides: { backend: { call: vi.fn(async (method: string) => (method === 'tmdb.state' ? { state: 'absent' } : null)) } } as never })
    initRuntime(mock.api)
    initLocalization(mock.api)
    const store = getStore(mock.api)
    await waitFor(() => expect(store.library.items.length).toBe(100))
    const idle: Array<() => void> = []
    Object.assign(window, { requestIdleCallback: (callback: () => void) => idle.push(callback), cancelIdleCallback: () => {} })
    try {
      const view = render(<AttachFilesDialog instanceId="main" onClose={() => {}} />)
      const rows = () => view.container.querySelectorAll('.cn-attach-row')
      const rest = () => view.container.querySelector<HTMLElement>('.cn-attach-rest')
      expect(rows()).toHaveLength(40)
      expect(rest()?.style.height).toBe(`${60 * 38 - 2}px`)
      expect(rows()[0].textContent).toContain('Film 99 (2001).mkv')
      act(() => { idle.shift()!() })
      expect(rows()).toHaveLength(40 + IDLE_STEP)
      while (idle.length) act(() => { idle.shift()!() })
      expect(rows()).toHaveLength(100)
      expect(rest()).toBeNull()
      fireEvent.click(screen.getByText('Film 42 (2001).mkv'))
      expect(screen.getByText('Film 42 (2001).mkv').closest('.cn-attach-row')).toHaveClass('checked', 'open')
      fireEvent.change(screen.getByRole('textbox', { name: 'Filter files' }), { target: { value: 'film 4' } })
      expect(rows()).toHaveLength(11)
      fireEvent.change(screen.getByRole('textbox', { name: 'Filter files' }), { target: { value: '' } })
      expect(screen.getByText('Film 42 (2001).mkv').closest('.cn-attach-row')).toHaveClass('checked', 'open')
      fireEvent.click(screen.getByText('Film 42 (2001).mkv'))
      expect(screen.getByText('Film 42 (2001).mkv').closest('.cn-attach-row')).not.toHaveClass('checked')
    } finally {
      Reflect.deleteProperty(window, 'requestIdleCallback')
      Reflect.deleteProperty(window, 'cancelIdleCallback')
    }
  })

  it('lists a series’ episodes and plays the ones the library holds', async () => {
    const { store } = setup()
    await waitFor(() => expect(store.state.matches['tv:pioneer one']).toBeTruthy())
    store.navigation.reset('main', { page: 'title', media: 'tv', id: 37680 })
    render(<Page navigation={navigation} />)
    expect(await screen.findByText('1. Earthfall')).toBeInTheDocument()
    expect(screen.getByText('2. The Man From Mars')).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Play S01E01'))
    expect(mock!.api.workspace.openFile).toHaveBeenCalledWith(`${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, undefined, undefined)
  })

  it('works as a library without a TMDB key and explains how to connect one', async () => {
    const { store, calls } = setup('absent')
    render(<Page navigation={navigation} />)
    expect(await screen.findByText('Connect TMDB')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Show my downloads/ }))
    expect((await screen.findAllByText('Recently added')).length).toBe(2)
    expect(screen.getAllByText('Home Video').length).toBeGreaterThan(0)
    expect(store.navigation.route('main')).toEqual({ page: 'downloads' })
    expect(calls.some((call) => call.method === 'tmdb.get')).toBe(false)
  })

  it('identifies a library title by hand', async () => {
    const { store } = setup()
    await waitFor(() => expect(store.state.matches['movie:home video:2023']).toBeNull())
    store.navigation.reset('main', { page: 'local', key: 'movie:home video:2023' })
    render(<Page navigation={navigation} />)
    const input = await screen.findByLabelText('Title to search')
    fireEvent.change(input, { target: { value: 'Sintel' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.click(await screen.findByText('Sintel (2010)'))
    expect(store.state.matches['movie:home video:2023']).toMatchObject({ id: 45745, manual: true })
    expect(store.navigation.route('main')).toEqual({ page: 'title', media: 'movie', id: 45745 })
    expect(await screen.findByText('Dragon.')).toBeInTheDocument()
  })
})

describe('Cinema sidebar', () => {
  it('shows the name, the open-page button and Downloads under My list with its count', async () => {
    const { store } = setup()
    render(<Panel />)
    await screen.findByTitle('Downloads')
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.getByText('Cinema')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open Cinema' }))
    expect(mock!.api.workspace.openMainTab).toHaveBeenCalled()
    const rows = screen.getAllByRole('button').filter((button) => button.classList.contains('cn-nav-row')).map((button) => button.title)
    expect(rows.slice(0, 5)).toEqual(['Home', 'Films', 'Series', 'My list', 'Downloads'])
    const downloads = screen.getByTitle('Downloads')
    await waitFor(() => expect(downloads.querySelector('.cn-nav-count')?.textContent).toBe(String(store.library.items.length)))
    expect(store.library.items.length).toBeGreaterThan(0)
    fireEvent.click(downloads)
    expect(store.navigation.route('main')).toEqual({ page: 'downloads' })
  })

  it('shows the filters only on Films and Series, toggles genres and applies the rating range', async () => {
    const { store } = setup()
    render(<Panel />)
    await screen.findByTitle('Downloads')
    act(() => { mock!.emitState({ activePluginTab: { pluginId: 'cinema', instanceId: 'main' } } as never) })
    expect(screen.queryByRole('group', { name: 'Film genres' })).toBeNull()
    act(() => { store.go({ page: 'browse', media: 'movie' }) })
    const chip = await screen.findByRole('button', { name: 'Animation', pressed: false })
    expect(chip.querySelector('svg')).toBeNull()
    fireEvent.click(chip)
    expect(store.navigation.route('main')).toEqual({ page: 'genre', media: 'movie', genres: [{ id: 16, name: 'Animation' }] })
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Lowest rating' }), { key: 'PageUp' })
    expect(store.navigation.route('main')).toEqual({ page: 'genre', media: 'movie', genres: [{ id: 16, name: 'Animation' }], rating: [2, 10] })
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Highest rating' }), { key: 'ArrowLeft' })
    expect(store.navigation.route('main')).toMatchObject({ rating: [2, 9.5] })
    fireEvent.click(screen.getByRole('button', { name: 'Animation', pressed: true }))
    expect(store.navigation.route('main')).toEqual({ page: 'genre', media: 'movie', genres: [], rating: [2, 9.5] })
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(store.navigation.route('main')).toEqual({ page: 'browse', media: 'movie' })
    act(() => { store.go({ page: 'browse', media: 'tv' }) })
    expect(await screen.findByRole('group', { name: 'Series genres' })).toBeInTheDocument()
  })
})

describe('Cinema settings', () => {
  it('saves a key only through the backend and reports a rejected one', async () => {
    const { calls } = setup('absent')
    render(<Settings />)
    const input = await screen.findByLabelText('TMDB API key')
    fireEvent.change(input, { target: { value: 'f'.repeat(32) } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })) })
    expect(await screen.findByText('TMDB refused this key. Nothing was saved.')).toBeInTheDocument()
    expect(calls.filter((call) => call.method === 'tmdb.setCredential')).toHaveLength(1)
    expect(screen.getByText('3 video files in 3 titles.')).toBeInTheDocument()
  })
})
