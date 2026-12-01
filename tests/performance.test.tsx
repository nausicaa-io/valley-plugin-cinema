import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockPluginBackendApi, createMockValleyApi } from '@valley/plugin-testkit'
import type { PluginBackendApi } from '@valley/plugin-sdk'
import { initRuntime } from '../src/runtime'
import { initLocalization } from '../src/localization'
import { disposeStore, getStore } from '../src/data/store'
import { MEMORY_MAX_BYTES, createTmdbClient } from '../src/data/tmdbClient'
import { UNUSED_BYTES_MAX, clearImages, imageStats, prefetchImage, useImageState } from '../src/data/images'
import { DWELL_MS } from '../src/data/prefetch'
import { buildLibrary, createLibraryBuilder } from '../src/model/library'
import { register } from '../src/backend/index'
import { footerSnapshot, registerFooter } from '../src/ui/footer'
import { Page } from '../src/ui/Page'
import { Panel } from '../src/ui/Panel'
import { GRID_WINDOW, Grid, IDLE_STEP, PosterCard, SHELF_WINDOW, Shelf } from '../src/ui/parts'
import { WORKSPACE_DETAILS_V1, type WorkspaceDetailsProvider } from '@valley/plugin-sdk'

const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64')
const card = (id: number) => ({ id, media_type: 'movie', title: `Film ${id}`, release_date: '2010-09-30', poster_path: `/p${id}.jpg`, backdrop_path: `/b${id}.jpg`, overview: `o${id}`, vote_average: 7.1 })
const ROOT = 'lib'
const LIBRARY = [
  { relPath: `${ROOT}/Movies/Sintel (2010)/Sintel (2010).mkv`, kind: 'file', mtimeMs: 2, size: 10 },
  { relPath: `${ROOT}/Movies/Sintel (2010)/poster.jpg`, kind: 'file', mtimeMs: 1, size: 1 },
  { relPath: `${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, kind: 'file', mtimeMs: 3, size: 20 }
]

/** Lets image loads and background matching finish inside act. */
const settle = (ms = 30): Promise<void> => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) })

afterEach(async () => {
  cleanup()
  clearImages()
  await disposeStore()
  vi.useRealTimers()
})

function setup(options: { delay?: number } = {}) {
  const calls: Array<{ method: string; payload: { path?: string; query?: Record<string, unknown>; size?: string } }> = []
  const mock = createMockValleyApi({
    manifest: { id: 'cinema', indexState: 'scoped' },
    indexEntries: LIBRARY as never,
    settings: { libraryPath: ROOT },
    overrides: { backend: { call: vi.fn(async (method: string, payload: { path: string; query: Record<string, unknown> }) => {
      calls.push({ method, payload })
      if (options.delay) await new Promise((resolve) => setTimeout(resolve, options.delay))
      if (method === 'tmdb.state') return { state: 'ok' }
      if (method === 'tmdb.get') {
        if (payload.path.startsWith('genre/')) return { genres: [{ id: 16, name: 'Animation' }, { id: 35, name: 'Comedy' }] }
        if (payload.path.startsWith('search/')) return { results: payload.query.query === 'Sintel' ? [card(45745)] : [] }
        if (/^movie\/\d+$/.test(payload.path)) return { ...card(Number(payload.path.slice(6))), genres: [], credits: { cast: [], crew: [] } }
        if (payload.query.with_genres === '99') return { page: 1, total_pages: 1, results: [] }
        const page = Number(payload.query.page ?? 1)
        // Answers arrive as the backend sends them since 30 Nov: the body as a binary string.
        return atob(b64({ page, total_pages: 3, results: Array.from({ length: 20 }, (_, index) => card(page * 100 + index)) }))
      }
      if (method === 'tmdb.image') return { base64: 'AAAA', mime: 'image/jpeg' }
      return null
    }) } } as never
  })
  initRuntime(mock.api)
  initLocalization(mock.api)
  return { mock, store: getStore(mock.api), calls }
}

describe('TMDB client in the page', () => {
  function client(answer: (path: string) => unknown = () => atob(b64({ ok: true }))) {
    const call = vi.fn(async (method: string, payload: { path: string }) => (method === 'tmdb.get' ? answer(payload.path) : null))
    return { call, tmdb: createTmdbClient({ backend: { call } as never, ui: { language: () => 'en' } as never }) }
  }

  it('shares equal requests, parses binary answers once and serves them synchronously afterwards', async () => {
    const { call, tmdb } = client(() => atob(b64({ title: 'Kinó 影院' })))
    expect(tmdb.peek('movie/1')).toBeUndefined()
    const [a, b] = await Promise.all([tmdb.get('movie/1', { page: 1 }), tmdb.get('movie/1', { page: 1 })])
    expect(a).toEqual({ title: 'Kinó 影院' })
    expect(b).toBe(a)
    expect(call).toHaveBeenCalledTimes(1)
    expect(tmdb.peek('movie/1', { page: 1 })).toBe(a)
    // The key ignores parameter order.
    expect(await tmdb.get('movie/1', { page: 1, language: 'en-US' })).toBe(a)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('lets the oldest answers go past its byte budget', async () => {
    const big = 'x'.repeat(Math.ceil(MEMORY_MAX_BYTES / 3))
    const { call, tmdb } = client(() => JSON.stringify({ big }))
    for (const id of [1, 2, 3, 4]) await tmdb.get(`movie/${id}`)
    expect(tmdb.stats.bytes).toBeLessThanOrEqual(MEMORY_MAX_BYTES)
    expect(tmdb.peek('movie/1')).toBeUndefined()
    expect(tmdb.peek('movie/4')).toBeDefined()
    await tmdb.get('movie/1')
    expect(call).toHaveBeenCalledTimes(5)
  })

  it('drops an unreadable cached answer in the backend and does not keep the failure', async () => {
    const { call, tmdb } = client(() => '{"broken"')
    await expect(tmdb.get('movie/9')).rejects.toMatchObject({ code: 'TMDB_ERROR' })
    expect(call).toHaveBeenCalledWith('tmdb.drop', { path: 'movie/9', query: { language: 'en-US' } })
    expect(tmdb.stats.entries).toBe(0)
  })
})

describe('backend', () => {
  function backend(options: { slowCache?: boolean } = {}) {
    const fetched: string[] = []
    const releases: Array<() => void> = []
    let hold = false
    const network: Partial<PluginBackendApi['network']> = {
      fetch: async (request) => {
        fetched.push(request.url)
        if (hold) await new Promise<void>((resolve) => releases.push(resolve))
        return { status: 200, headers: {}, bodyBase64: request.url.includes('image.tmdb.org') ? 'SU1H' : b64({ url: request.url }) }
      }
    }
    const cache = new Map<string, unknown>()
    const cacheApi: Partial<PluginBackendApi['cache']> = {
      get: async (namespace, key) => cache.get(`${namespace}|${key}`) as never,
      set: async (namespace, key, value) => {
        if (options.slowCache) await new Promise((resolve) => setTimeout(resolve, 5000))
        cache.set(`${namespace}|${key}`, value)
      },
      delete: async (namespace, key) => cache.delete(`${namespace}|${key}`)
    }
    const credentials: Partial<PluginBackendApi['credentials']> = { state: async (name) => (name === 'tmdb.key' ? 'ok' : 'absent'), handle: async (name) => `handle:${name}` }
    const mock = createMockPluginBackendApi({ manifest: { id: 'cinema' }, overrides: { network, cache: cacheApi, credentials } as never })
    register(mock.api)
    return { mock, fetched, cache, hold: (value: boolean) => { hold = value }, release: () => { for (const resolve of releases.splice(0)) resolve() } }
  }

  it('answers with the body untouched and asks TMDB once for equal requests in flight', async () => {
    const { mock, fetched } = backend()
    const [a, b] = await Promise.all([
      mock.invoke('tmdb.get', { path: 'movie/popular', query: { page: 1 } }),
      mock.invoke('tmdb.get', { path: 'movie/popular', query: { page: 1 } })
    ])
    expect(a).toBe(b)
    expect(typeof a).toBe('string')
    expect(JSON.parse(a as string)).toEqual({ url: 'https://api.themoviedb.org/3/movie/popular?page=1' })
    expect(fetched).toHaveLength(1)
  })

  it('hands the answer back before the cache write finishes', async () => {
    vi.useFakeTimers()
    const { mock } = backend({ slowCache: true })
    let answered = false
    const pending = mock.invoke('tmdb.image', { path: '/a.jpg', size: 'w342' }).then(() => { answered = true })
    await vi.advanceTimersByTimeAsync(10)
    expect(answered).toBe(true)
    await pending
  })

  it('lets catalogue reads pass images waiting for a connection', async () => {
    const { mock, fetched, hold, release } = backend()
    hold(true)
    const images = Array.from({ length: 10 }, (_, index) => mock.invoke('tmdb.image', { path: `/i${index}.jpg`, size: 'w342' }))
    await vi.waitFor(() => expect(fetched).toHaveLength(6))
    const list = mock.invoke('tmdb.get', { path: 'discover/movie', query: { with_genres: 16 } })
    // Let the catalogue read reach the queue behind the running images.
    await new Promise((resolve) => setTimeout(resolve, 20))
    hold(false)
    release()
    await vi.waitFor(() => expect(fetched.length).toBeGreaterThan(6))
    // The first request after the six running ones is the catalogue read, not the seventh image.
    expect(fetched[6]).toContain('api.themoviedb.org/3/discover/movie')
    await Promise.all([list, ...images])
  })

  it('forgets a cached answer the page could not read', async () => {
    const { mock, cache } = backend()
    await mock.invoke('tmdb.get', { path: 'movie/5', query: {} })
    await vi.waitFor(() => expect(cache.has('api|movie/5?')).toBe(true))
    await mock.invoke('tmdb.drop', { path: 'movie/5', query: {} })
    expect(cache.has('api|movie/5?')).toBe(false)
  })
})

describe('images', () => {
  let created = 0
  let revoked: string[] = []
  beforeEach(() => {
    created = 0
    revoked = []
    URL.createObjectURL = vi.fn(() => `blob:cinema/${++created}`)
    URL.revokeObjectURL = vi.fn((url: string) => { revoked.push(url) })
  })
  afterEach(() => {
    delete (URL as { createObjectURL?: unknown }).createObjectURL
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL
  })

  function Probe({ path, lazy = false }: { path: string; lazy?: boolean }): React.ReactElement {
    const { url, pending, ref } = useImageState({ tmdb: path, size: 'w342' }, { lazy })
    return <span ref={ref} data-testid={path}>{url ?? (pending ? 'pending' : 'none')}</span>
  }

  it('keeps pictures as object URLs, shared by every view and loaded once', async () => {
    const { calls } = setup()
    render(<><Probe path="/a.jpg" /><Probe path="/a.jpg" /></>)
    await waitFor(() => expect(screen.getAllByText('blob:cinema/1')).toHaveLength(2))
    expect(calls.filter((call) => call.method === 'tmdb.image')).toHaveLength(1)
    expect(imageStats()).toMatchObject({ entries: 1, inUse: 1 })
  })

  it('never revokes a picture on screen, and lets unused ones go past the budget', async () => {
    setup()
    const { unmount } = render(<Probe path="/shown.jpg" />)
    await waitFor(() => expect(screen.getByTestId('/shown.jpg').textContent).toBe('blob:cinema/1'))
    // Fill the budget with pictures nobody shows: each 'AAAA' is 3 bytes, so lower the bar by loading many.
    const count = Math.ceil(UNUSED_BYTES_MAX / 3) > 5000 ? 2100 : Math.ceil(UNUSED_BYTES_MAX / 3) + 10
    for (let index = 0; index < count; index++) await prefetchImage({ tmdb: `/u${index}.jpg`, size: 'w92' })
    expect(revoked).not.toContain('blob:cinema/1')
    expect(imageStats().entries).toBeLessThanOrEqual(2001)
    unmount()
    for (let index = 0; index < 5; index++) await prefetchImage({ tmdb: `/v${index}.jpg`, size: 'w92' })
    expect(revoked).toContain('blob:cinema/1')
  })

  it('loads a lazy picture only when it nears the viewport', async () => {
    const observed: Array<{ callback: IntersectionObserverCallback; targets: Element[] }> = []
    class Observer {
      targets: Element[] = []
      constructor(public callback: IntersectionObserverCallback) { observed.push(this) }
      observe(target: Element) { this.targets.push(target) }
      unobserve(target: Element) { this.targets = this.targets.filter((item) => item !== target) }
      disconnect() { this.targets = [] }
    }
    vi.stubGlobal('IntersectionObserver', Observer)
    try {
      const { calls } = setup()
      render(<Probe path="/far.jpg" lazy />)
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
      expect(screen.getByTestId('/far.jpg').textContent).toBe('pending')
      expect(calls.filter((call) => call.method === 'tmdb.image')).toHaveLength(0)
      const observer = observed[0]
      act(() => { observer.callback([{ isIntersecting: true, target: observer.targets[0] } as IntersectionObserverEntry], observer as never) })
      await waitFor(() => expect(screen.getByTestId('/far.jpg').textContent).toBe('blob:cinema/1'))
      expect(calls.filter((call) => call.method === 'tmdb.image')).toHaveLength(1)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('lazy images on a shared element', () => {
  it('loads the image of each hook watching one element, as a library card’s TMDB and folder posters do', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:cinema/shared')
    URL.revokeObjectURL = vi.fn()
    const observed: Array<{ callback: IntersectionObserverCallback; targets: Element[] }> = []
    class Observer {
      targets: Element[] = []
      constructor(public callback: IntersectionObserverCallback) { observed.push(this) }
      observe(target: Element) { this.targets.push(target) }
      unobserve(target: Element) { this.targets = this.targets.filter((item) => item !== target) }
      disconnect() { this.targets = [] }
    }
    vi.stubGlobal('IntersectionObserver', Observer)
    function Card(): React.ReactElement {
      const remote = useImageState({ tmdb: '/poster.jpg', size: 'w342' }, { lazy: true })
      const own = useImageState(null, { lazy: true })
      const remoteRef = remote.ref
      const ownRef = own.ref
      const ref = React.useCallback((element: Element | null) => { remoteRef(element); ownRef(element) }, [remoteRef, ownRef])
      return <span ref={ref} data-testid="card">{remote.url ?? (remote.pending ? 'pending' : 'none')}</span>
    }
    try {
      setup()
      render(<Card />)
      await settle()
      expect(screen.getByTestId('card').textContent).toBe('pending')
      const observer = observed[0]
      expect(observer.targets).toHaveLength(1)
      act(() => { observer.callback([{ isIntersecting: true, target: observer.targets[0] } as IntersectionObserverEntry], observer as never) })
      await waitFor(() => expect(screen.getByTestId('card').textContent).toBe('blob:cinema/shared'))
    } finally {
      vi.unstubAllGlobals()
      delete (URL as { createObjectURL?: unknown }).createObjectURL
      delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL
    }
  })
})

describe('store subscriptions', () => {
  it('redraws nothing on the page for changes it does not show', async () => {
    const { store } = setup()
    store.go({ page: 'genre', media: 'movie', genres: [{ id: 16, name: 'Animation' }] })
    let commits = 0
    render(<React.Profiler id="page" onRender={() => { commits++ }}><Page navigation={{ setController: vi.fn() }} /></React.Profiler>)
    expect(await screen.findByText('Film 119')).toBeInTheDocument()
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    commits = 0
    for (let index = 0; index < 20; index++) act(() => { store.remember(`person:${index}`, { id: index } as never) })
    act(() => { store.playTrailer('abcdefgh', 'Trailer', 'tab-other') ; store.closeTrailer() })
    expect(commits).toBe(0)
  })

  it('redraws a card when its own list mark changes', async () => {
    const { store } = setup()
    const title = { media: 'movie' as const, id: 7, title: 'Seven', year: '2001', poster: null, backdrop: null }
    render(<PosterCard title={title} />)
    await settle()
    expect(screen.getByTitle('Seven').querySelector('.cn-mark')).toBeNull()
    act(() => { store.toggleListed(title) })
    expect(screen.getByTitle('Seven').querySelector('.cn-mark')).not.toBeNull()
  })

  it('finds library titles and list entries through indexes, first library item first', async () => {
    const { store } = setup()
    await waitFor(() => expect(store.library.items.length).toBe(2))
    const [first, second] = store.library.items
    store.identify(first, { ...card(1), media: 'movie' } as never)
    store.identify(second, { ...card(1), media: 'movie' } as never)
    expect(store.localFor('movie', 1)).toBe(first)
    expect(store.localFor('movie', 2)).toBeUndefined()
    store.toggleListed({ media: 'tv', id: 3, title: 'Three', year: '', poster: null, backdrop: null })
    expect(store.isListed({ media: 'tv', id: 3 })).toBe(true)
    expect(store.isListed({ media: 'movie', id: 3 })).toBe(false)
  })
})

describe('lists', () => {
  it('asks for the next page while idle, so Load more answers at once', async () => {
    const { store, calls } = setup()
    store.go({ page: 'genre', media: 'movie', genres: [{ id: 16, name: 'Animation' }] })
    render(<Page navigation={{ setController: vi.fn() }} />)
    expect(await screen.findByText('Film 119')).toBeInTheDocument()
    await settle(400)
    expect(calls.some((call) => call.method === 'tmdb.get' && call.payload.path === 'discover/movie' && call.payload.query?.page === 2)).toBe(true)
    const before = calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(screen.getByText('Film 219')).toBeInTheDocument()
    await settle()
    expect(calls.slice(before).filter((call) => call.method === 'tmdb.get' && call.payload.query?.page === 2)).toHaveLength(0)
  })

  it('draws a list seen before in its first frame, without a loading frame', async () => {
    const { store } = setup()
    const route = { page: 'genre' as const, media: 'movie' as const, genres: [{ id: 16, name: 'Animation' }] }
    store.go(route)
    const first = render(<Page navigation={{ setController: vi.fn() }} />)
    expect(await screen.findByText('Film 119')).toBeInTheDocument()
    await settle()
    first.unmount()
    render(<Page navigation={{ setController: vi.fn() }} />)
    expect(screen.getByText('Film 119')).toBeInTheDocument()
    expect(document.querySelector('.cn-card-loading')).toBeNull()
    await settle()
  })

  it('fetches a filter’s list ahead once the pointer rests on its chip, not when it passes over', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { store, calls, mock } = setup()
    render(<Panel />)
    act(() => { mock.emitState({ activePluginTab: { pluginId: 'cinema', instanceId: 'main' } } as never) })
    act(() => { store.go({ page: 'browse', media: 'movie' }) })
    const chip = await screen.findByRole('button', { name: 'Comedy', pressed: false })
    const comedy = () => calls.filter((call) => call.method === 'tmdb.get' && call.payload.query?.with_genres === '35')
    fireEvent.pointerEnter(chip, { pointerType: 'mouse' })
    fireEvent.pointerLeave(chip)
    await vi.advanceTimersByTimeAsync(DWELL_MS * 2)
    expect(comedy()).toHaveLength(0)
    fireEvent.pointerEnter(chip, { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(DWELL_MS + 10)
    expect(comedy()).toHaveLength(1)
    fireEvent.click(chip)
    expect(comedy()).toHaveLength(1)
  })
})

describe('empty lists', () => {
  it('says in the middle of the page that nothing was found, instead of loading cards forever', async () => {
    const { store } = setup()
    store.go({ page: 'genre', media: 'movie', genres: [{ id: 99, name: 'Documentary' }] })
    render(<Page navigation={{ setController: vi.fn() }} />)
    expect(await screen.findByRole('heading', { name: 'Nothing found' })).toBeInTheDocument()
    expect(screen.getByText('No film or series matches these filters.')).toBeInTheDocument()
    expect(document.querySelector('.cn-card-loading')).toBeNull()
    expect(document.querySelector('.cn-empty')).not.toBeNull()
  })
})

describe('library', () => {
  it('builds the same library incrementally, reading only new names', async () => {
    const entries = [...LIBRARY, { relPath: `${ROOT}/.hidden/x.mkv`, mtimeMs: 1 }, { relPath: `${ROOT}/notes.md`, mtimeMs: 1 }]
    const build = createLibraryBuilder()
    expect(build(entries, ROOT)).toEqual(buildLibrary(entries, ROOT))
    const more = [...entries, { relPath: `${ROOT}/Movies/Tears.of.Steel.2012.720p.mp4`, mtimeMs: 9, size: 5 }]
    expect(build(more, ROOT)).toEqual(buildLibrary(more, ROOT))
    expect(build(entries, ROOT)).toEqual(buildLibrary(entries, ROOT))
  })
})

describe('library matches', () => {
  it('saves automatic matches in batches, keeping a title identified by hand meanwhile', async () => {
    const films = Array.from({ length: 300 }, (_, index) => ({ relPath: `${ROOT}/Movies/Film ${index} (2010)/Film ${index} (2010).mkv`, kind: 'file', mtimeMs: index, size: 1 }))
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const mock = createMockValleyApi({
      manifest: { id: 'cinema', indexState: 'scoped' },
      indexEntries: films as never,
      settings: { libraryPath: ROOT },
      overrides: { backend: { call: vi.fn(async (method: string, payload: { query: Record<string, unknown> }) => {
        if (method === 'tmdb.state') return { state: 'ok' }
        await gate
        const id = Number(String(payload.query.query).slice(5)) + 1
        return atob(b64({ page: 1, total_pages: 1, results: [card(id)] }))
      }) } } as never
    })
    initRuntime(mock.api)
    initLocalization(mock.api)
    const store = getStore(mock.api)
    let changes = 0
    store.persistence.subscribe(() => { changes++ })
    await waitFor(() => expect(store.library.items).toHaveLength(300))
    await settle()
    const first = store.library.byKey.get('movie:film 0:2010')!
    store.identify(first, { ...card(9999), media: 'movie', year: '2010', poster: null, backdrop: null, overview: '', rating: 0, title: 'Picked' } as never)
    changes = 0
    release()
    await waitFor(() => expect(Object.keys(store.state.matches)).toHaveLength(300), { timeout: 3000 })
    expect(changes).toBeLessThan(30)
    expect(store.state.matches['movie:film 0:2010']).toMatchObject({ id: 9999, manual: true })
    expect(store.state.matches['movie:film 7:2010']).toMatchObject({ id: 8 })
  })
})

describe('long lists', () => {
  const box = (element: Element, size: Partial<DOMRect>) => vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top: 0, left: 0, width: 0, height: 0, ...size } as DOMRect)
  const cardsOf = (count: number) => Array.from({ length: count }, (_, index) => <button key={index} type="button" className="cn-card">{`Card ${index}`}</button>)

  it('draws a long shelf as far as it is scrolled, keeping its full width in one spacer', async () => {
    setup()
    const view = render(<Shelf title="Films">{cardsOf(300)}</Shelf>)
    const track = view.container.querySelector('.cn-shelf-track') as HTMLElement
    expect(track.querySelectorAll('.cn-card')).toHaveLength(SHELF_WINDOW)
    expect((track.querySelector('.cn-shelf-rest') as HTMLElement).style.width).toBe(`${(300 - SHELF_WINDOW) * 154 - 12}px`)
    box(track.firstElementChild!, { width: 142 })
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 1000 })
    track.scrollLeft = 154 * 60
    fireEvent.scroll(track)
    const drawn = Math.ceil((154 * 60 + 2000) / 154) + 1
    expect(track.querySelectorAll('.cn-card')).toHaveLength(drawn)
    expect((track.querySelector('.cn-shelf-rest') as HTMLElement).style.width).toBe(`${(300 - drawn) * 154 - 12}px`)
    view.rerender(<Shelf title="Films">{cardsOf(20)}</Shelf>)
    expect(track.querySelectorAll('.cn-card')).toHaveLength(20)
    expect(track.querySelector('.cn-shelf-rest')).toBeNull()
  })

  it('draws the rest of a long shelf while the frame is idle, until every card is drawn', async () => {
    setup()
    const idle: Array<() => void> = []
    Object.assign(window, { requestIdleCallback: (callback: () => void) => idle.push(callback), cancelIdleCallback: () => {} })
    try {
      const view = render(<Shelf title="Films">{cardsOf(100)}</Shelf>)
      const count = () => view.container.querySelectorAll('.cn-card').length
      expect(count()).toBe(SHELF_WINDOW)
      act(() => { idle.shift()!() })
      expect(count()).toBe(SHELF_WINDOW + IDLE_STEP)
      while (idle.length) act(() => { idle.shift()!() })
      expect(count()).toBe(100)
      expect(view.container.querySelector('.cn-shelf-rest')).toBeNull()
    } finally {
      Reflect.deleteProperty(window, 'requestIdleCallback')
      Reflect.deleteProperty(window, 'cancelIdleCallback')
    }
  })

  it('draws a long grid row by row as the page scrolls, keeping its full height in one spacer', async () => {
    setup()
    const style = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => (element instanceof HTMLElement && element.classList.contains('cn-grid') ? { gridTemplateColumns: '150px 150px 150px 150px', rowGap: '18px' } as CSSStyleDeclaration : style(element)))
    const rect = Element.prototype.getBoundingClientRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this.classList.contains('cn-card') ? { top: 0, left: 0, width: 150, height: 250 } as DOMRect : rect.call(this) })
    const view = render(<div className="cn-scroll"><Grid>{cardsOf(500)}</Grid></div>)
    const scroller = view.container.querySelector('.cn-scroll') as HTMLElement
    const grid = view.container.querySelector('.cn-grid') as HTMLElement
    expect(grid.querySelectorAll('.cn-card')).toHaveLength(GRID_WINDOW)
    expect((grid.querySelector('.cn-grid-rest') as HTMLElement).style.height).toBe(`${(125 - GRID_WINDOW / 4) * 268 - 18}px`)
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 800 })
    box(grid, { top: -268 * 40 })
    fireEvent.scroll(scroller)
    const rows = Math.ceil((1600 + 268 * 40) / 268) + 1
    expect(grid.querySelectorAll('.cn-card')).toHaveLength(rows * 4)
    expect((grid.querySelector('.cn-grid-rest') as HTMLElement).style.height).toBe(`${(125 - rows) * 268 - 18}px`)
    view.rerender(<div className="cn-scroll"><Grid>{cardsOf(rows * 4 + 2)}</Grid></div>)
    box(grid, { top: -268 * 200 })
    fireEvent.scroll(scroller)
    expect(grid.querySelectorAll('.cn-card')).toHaveLength(rows * 4 + 2)
    expect(grid.querySelector('.cn-grid-rest')).toBeNull()
    vi.restoreAllMocks()
  })
})

describe('footer', () => {
  it('keeps its revision while nothing it shows changes', async () => {
    const { store, mock } = setup()
    let provider: WorkspaceDetailsProvider | null = null
    const provide = mock.api.interop.extensions.provide
    mock.api.interop.extensions.provide = ((contract: unknown, value: unknown) => {
      if (contract === WORKSPACE_DETAILS_V1) provider = value as WorkspaceDetailsProvider
      return provide(contract as never, value as never)
    }) as typeof provide
    const off = registerFooter(mock.api)
    await waitFor(() => expect(store.library.items.length).toBe(2))
    const first = provider!.getSnapshot({ instanceId: 'main' } as never)
    store.remember('person:1', { id: 1 } as never)
    const second = provider!.getSnapshot({ instanceId: 'main' } as never)
    expect(second.revision).toBe(first.revision)
    expect(second.items).toBe(first.items)
    store.toggleListed({ media: 'movie', id: 1, title: 'One', year: '', poster: null, backdrop: null })
    const third = provider!.getSnapshot({ instanceId: 'main' } as never)
    expect(third.revision).not.toBe(first.revision)
    expect(third.items).toEqual(footerSnapshot(store, store.navigation.route('main')))
    off()
  })
})
