import { describe, expect, it, vi } from 'vitest'
import { createMockPluginBackendApi } from '@valley/plugin-testkit'
import type { PluginBackendApi } from '@valley/plugin-sdk'
import type { PluginFetchRequest } from '@valley/plugin-sdk/pluginNetwork'
import { GRANT_IDLE_MS, localImagePath, register } from '../src/backend/index'
import { bodyText, tmdbQuery } from '../src/backend/tmdb'
import { parseBody } from '../src/data/tmdbClient'

const V3 = '0123456789abcdef0123456789abcdef'
const b64 = (value: unknown): string => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64')

function backend(options: { accepted?: string; files?: Record<string, string> } = {}) {
  const secrets = new Map<string, string>()
  const requests: Array<PluginFetchRequest & { secret?: string }> = []
  const cache = new Map<string, unknown>()
  const credentials: Partial<PluginBackendApi['credentials']> = {
    state: async (name) => (secrets.has(name) ? 'ok' : 'absent'),
    presence: async (name) => (secrets.has(name) ? 'stored' : 'absent'),
    set: async (name, value) => { secrets.set(name, value) },
    delete: async (name) => { secrets.delete(name) },
    handle: async (name) => `handle:${name}`
  }
  const network: Partial<PluginBackendApi['network']> = {
    fetch: async (request) => {
      const secret = request.credential ? secrets.get(request.credential.handle.slice('handle:'.length)) : undefined
      requests.push({ ...request, secret })
      if (request.url.startsWith('https://image.tmdb.org/')) return { status: 200, headers: {}, bodyBase64: b64('JPEG') }
      if (secret !== (options.accepted ?? V3)) return { status: 401, headers: {}, bodyBase64: b64({ status_message: 'Invalid API key' }) }
      return { status: 200, headers: {}, bodyBase64: b64({ results: [{ id: 1, title: 'Ünïcode' }], url: request.url }) }
    }
  }
  const cacheApi: Partial<PluginBackendApi['cache']> = {
    get: async (namespace, key) => cache.get(`${namespace}|${key}`) as never,
    set: async (namespace, key, value) => { cache.set(`${namespace}|${key}`, value) }
  }
  const files = options.files ?? {}
  const storage: Partial<PluginBackendApi['storage']> = {
    open: async (input) => ({ handle: 'grant', path: '/realm', kind: 'directory', mode: input.mode }),
    close: async () => {},
    stat: async ({ path }) => (path in files ? { name: path, kind: 'file', size: files[path].length, mtimeMs: 1 } : null),
    readBytes: (async ({ path }: { path: string }) => ({ base64: b64(files[path]), nextOffset: files[path].length, done: true })) as never
  }
  const mock = createMockPluginBackendApi({ manifest: { id: 'cinema' }, overrides: { credentials, network, cache: cacheApi, storage } as never })
  const dispose = register(mock.api)
  return { mock, secrets, requests, cache, dispose }
}

describe('TMDB requests', () => {
  it('allows only Cinema’s paths and parameters, in a stable order', () => {
    expect(tmdbQuery('movie/550', { language: 'de-DE', append_to_response: 'credits' })).toEqual({ path: 'movie/550', search: 'append_to_response=credits&language=de-DE' })
    expect(tmdbQuery('discover/movie', { with_genres: 16, page: 2, region: '' })).toEqual({ path: 'discover/movie', search: 'page=2&with_genres=16' })
    for (const path of ['account/1', 'movie/550/../../x', '/movie/550', 'movie/abc', 'authentication']) expect(() => tmdbQuery(path, {})).toThrow('Not a TMDB path')
    expect(() => tmdbQuery('movie/popular', { api_key: 'x' })).toThrow('Unknown TMDB parameter')
    expect(() => tmdbQuery('movie/popular', { query: { nested: true } })).toThrow('Invalid TMDB parameter')
  })

  it('passes bodies through as bytes and the page reads them as UTF-8 JSON', () => {
    const raw = bodyText(b64({ title: 'Kinó 影院', ascii: 'plain' }))
    expect(raw.length).toBe(Buffer.byteLength(JSON.stringify({ title: 'Kinó 影院', ascii: 'plain' })))
    expect(parseBody(raw)).toEqual({ title: 'Kinó 影院', ascii: 'plain' })
    expect(parseBody(bodyText(b64({ ascii: 'only' })))).toEqual({ ascii: 'only' })
    // Answers cached before 30 Nov are objects and stay as they are.
    expect(parseBody({ cached: true })).toEqual({ cached: true })
  })

  it('keeps a key only after TMDB accepted it, and never replaces the saved one with a rejected one', async () => {
    const { mock, secrets, requests } = backend()
    expect(await mock.invoke('tmdb.setCredential', { value: 'short' })).toEqual({ ok: false, reason: 'invalid' })
    expect(await mock.invoke('tmdb.setCredential', { value: ` ${V3} ` })).toEqual({ ok: true })
    expect([...secrets.entries()]).toEqual([['tmdb.key', V3]])
    expect(requests[0].credential).toMatchObject({ placement: 'query', name: 'api_key' })
    expect(await mock.invoke('tmdb.setCredential', { value: 'f'.repeat(32) })).toEqual({ ok: false, reason: 'rejected' })
    expect([...secrets.entries()]).toEqual([['tmdb.key', V3]])
    expect(await mock.invoke('tmdb.state')).toEqual({ state: 'ok' })
    await mock.invoke('tmdb.clearCredential')
    expect(await mock.invoke('tmdb.state')).toEqual({ state: 'absent' })
  })

  it('sends a read access token as a bearer header and caches answers', async () => {
    const token = `eyJ${'a'.repeat(80)}.b.c`
    const { mock, requests, cache } = backend({ accepted: token })
    expect(await mock.invoke('tmdb.setCredential', { value: token })).toEqual({ ok: true })
    const first = await mock.invoke('tmdb.get', { path: 'movie/popular', query: { page: 1, language: 'en-US' } })
    expect(typeof first).toBe('string')
    expect(parseBody(first)).toMatchObject({ results: [{ id: 1, title: 'Ünïcode' }] })
    const sent = requests[requests.length - 1]
    expect(sent.url).toBe('https://api.themoviedb.org/3/movie/popular?language=en-US&page=1')
    expect(sent.credential).toMatchObject({ placement: 'header', name: 'Authorization', prefix: 'Bearer ' })
    expect(sent.url).not.toContain(token)
    const count = requests.length
    await mock.invoke('tmdb.get', { path: 'movie/popular', query: { language: 'en-US', page: 1 } })
    expect(requests.length).toBe(count)
    expect([...cache.keys()]).toContain('api|movie/popular?language=en-US&page=1')
  })

  it('refuses catalogue reads without a key', async () => {
    const { mock } = backend()
    await expect(mock.invoke('tmdb.get', { path: 'movie/popular', query: {} })).rejects.toMatchObject({ code: 'NO_CREDENTIAL' })
  })

  it('loads TMDB images without the credential, only in known sizes', async () => {
    const { mock, requests } = backend()
    expect(await mock.invoke('tmdb.image', { path: '/abc.jpg', size: 'w342' })).toEqual({ base64: b64('JPEG'), mime: 'image/jpeg' })
    expect(requests[0]).toMatchObject({ url: 'https://image.tmdb.org/t/p/w342/abc.jpg' })
    expect(requests[0].credential).toBeUndefined()
    await expect(mock.invoke('tmdb.image', { path: '/../x.jpg', size: 'w342' })).rejects.toThrow('Not a TMDB image')
    await expect(mock.invoke('tmdb.image', { path: '/abc.jpg', size: 'w9999' })).rejects.toThrow('size')
  })

  it('reads posters beside library files, never outside the realm or in .valley', async () => {
    const { mock } = backend({ files: { 'lib/Show/poster.jpg': 'IMG' } })
    expect(await mock.invoke('local.image', { path: 'lib/Show/poster.jpg' })).toEqual({ base64: b64('IMG'), mime: 'image/jpeg' })
    expect(await mock.invoke('local.image', { path: 'lib/missing.png' })).toBeNull()
    for (const bad of ['../x.jpg', '/abs.jpg', '.valley/x.jpg', 'a/b.md']) expect(() => localImagePath(bad)).toThrow()
  })
})

describe('realm grant', () => {
  it('is closed after a quiet spell so the backend can sleep', async () => {
    vi.useFakeTimers()
    try {
      const closed: string[] = []
      const storage: Partial<PluginBackendApi['storage']> = {
        open: async (input) => ({ handle: 'grant', path: '/realm', kind: 'directory', mode: input.mode }),
        close: async (handle) => { closed.push(handle) },
        stat: async () => ({ name: 'p.jpg', kind: 'file', size: 3, mtimeMs: 1 }),
        readBytes: (async () => ({ base64: 'SU1H', nextOffset: 3, done: true })) as never
      }
      const mock = createMockPluginBackendApi({ manifest: { id: 'cinema' }, overrides: { storage } as never })
      register(mock.api)
      await mock.invoke('local.image', { path: 'lib/p.jpg' })
      expect(closed).toEqual([])
      await vi.advanceTimersByTimeAsync(GRANT_IDLE_MS + 10)
      expect(closed).toEqual(['grant'])
    } finally {
      vi.useRealTimers()
    }
  })
})
