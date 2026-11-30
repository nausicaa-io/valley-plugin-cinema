import type { PluginBackendApi } from '@valley/plugin-sdk'
import type { PluginCredentialStore, PluginFetchRequest, PluginSocketEndpoint } from '@valley/plugin-sdk/pluginNetwork'

export const API_HOST = 'api.themoviedb.org'
export const IMAGE_HOST = 'image.tmdb.org'
export const CREDENTIAL_STORE: PluginCredentialStore = { file: 'credentials.json', valueField: 'value' }
export const ENDPOINTS: PluginSocketEndpoint[] = [{ host: API_HOST, port: 443, security: 'tls' }]
/** A v4 API read access token is sent as a bearer header, a v3 API key as the `api_key` query parameter. */
export const TOKEN = 'tmdb.token'
export const KEY = 'tmdb.key'
const PENDING = 'tmdb.pending'

const API_CACHE_MS = 6 * 60 * 60 * 1000
const DETAIL_CACHE_MS = 24 * 60 * 60 * 1000
const IMAGE_CACHE_MS = 30 * 24 * 60 * 60 * 1000
const JSON_MAX_BYTES = 4 * 1024 * 1024
const IMAGE_MAX_BYTES = 3 * 1024 * 1024
const PARALLEL = 6

/** Every TMDB path Cinema reads; anything else is refused before a request leaves. */
const PATHS = [
  /^trending\/(?:all|movie|tv)\/(?:day|week)$/,
  /^movie\/(?:popular|top_rated|now_playing|upcoming)$/,
  /^tv\/(?:popular|top_rated|on_the_air|airing_today)$/,
  /^discover\/(?:movie|tv)$/,
  /^genre\/(?:movie|tv)\/list$/,
  /^(?:movie|tv)\/\d{1,9}$/,
  /^(?:movie|tv)\/\d{1,9}\/(?:recommendations|similar|reviews)$/,
  /^tv\/\d{1,9}\/season\/\d{1,3}$/,
  /^tv\/\d{1,9}\/season\/\d{1,3}\/episode\/\d{1,4}$/,
  /^person\/\d{1,9}$/,
  /^search\/(?:multi|movie|tv)$/
]
const PARAMS = new Set(['page', 'query', 'year', 'primary_release_year', 'first_air_date_year', 'with_genres', 'sort_by', 'region', 'include_adult', 'append_to_response', 'language', 'vote_count.gte', 'watch_region', 'vote_average.gte', 'vote_average.lte', 'primary_release_date.gte', 'primary_release_date.lte', 'first_air_date.gte', 'first_air_date.lte'])
export const IMAGE_SIZES = new Set(['w92', 'w185', 'w300', 'w342', 'w500', 'w780', 'w1280', 'original'])

const refused = (code: string, message: string): Error => Object.assign(new Error(message), { code, outcome: 'not-applied' as const, retryable: false })

/**
 * A TMDB answer as it travels to the page (30 Nov): the response body's bytes
 * as a binary string (one character per byte), never parsed here. The
 * backend runs in a small interpreter where a base64 loop and JSON.parse of a
 * 100 KB title answer took over a second; `atob` is native, and the page's
 * engine reads UTF-8 and parses JSON in well under a millisecond.
 */
export function bodyText(base64: string): string {
  return atob(base64)
}

/** The request query, checked against the allowed parameters and sorted so equal requests share one cache entry. */
export function tmdbQuery(path: unknown, query: unknown): { path: string; search: string } {
  if (typeof path !== 'string' || !PATHS.some((pattern) => pattern.test(path))) throw refused('INVALID_PATH', 'Not a TMDB path Cinema reads')
  const params: Array<[string, string]> = []
  if (query && typeof query === 'object' && !Array.isArray(query)) {
    for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
      if (!PARAMS.has(key)) throw refused('INVALID_INPUT', `Unknown TMDB parameter ${key}`)
      if (value === undefined || value === null || value === '') continue
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') throw refused('INVALID_INPUT', `Invalid TMDB parameter ${key}`)
      const text = String(value)
      if (text.length > 200) throw refused('INVALID_INPUT', `TMDB parameter ${key} is too long`)
      params.push([key, text])
    }
  }
  params.sort(([a], [b]) => a.localeCompare(b))
  return { path, search: new URLSearchParams(params).toString() }
}

type Credential = { handle: string; kind: 'token' | 'key' }
type Lane = 'data' | 'image'
type Image = { base64: string; mime: string }

const DETAIL_PATH = /^(?:(?:movie|tv)\/\d+(?:\/season\/\d+(?:\/episode\/\d+)?)?|person\/\d+)$/

export class Tmdb {
  private credential: Promise<Credential | null> | null = null
  private active = 0
  /** Catalogue answers go before images (30 Nov): a filter click never waits behind the last grid's posters. */
  private waiting: Record<Lane, Array<() => void>> = { data: [], image: [] }
  /** Equal requests in flight share one answer, so two views asking at once cost one read. */
  private inFlight = new Map<string, Promise<unknown>>()

  constructor(private readonly api: PluginBackendApi) {}

  forget(): void { this.credential = null; this.inFlight.clear() }

  async state(): Promise<'absent' | 'ok' | 'unreadable'> {
    for (const name of [TOKEN, KEY]) {
      const state = await this.api.credentials.state(name, CREDENTIAL_STORE)
      if (state !== 'absent') return state
    }
    return 'absent'
  }

  private resolve(): Promise<Credential | null> {
    this.credential ??= (async () => {
      for (const [name, kind] of [[TOKEN, 'token'], [KEY, 'key']] as const) {
        if (await this.api.credentials.state(name, CREDENTIAL_STORE) !== 'ok') continue
        return { handle: await this.api.credentials.handle(name, { store: CREDENTIAL_STORE, endpoints: ENDPOINTS }), kind }
      }
      return null
    })().catch((error: unknown) => { this.credential = null; throw error })
    return this.credential
  }

  private async slot<T>(lane: Lane, work: () => Promise<T>): Promise<T> {
    if (this.active >= PARALLEL) await new Promise<void>((resolve) => this.waiting[lane].push(resolve))
    else this.active++
    try { return await work() } finally {
      const next = this.waiting.data.shift() ?? this.waiting.image.shift()
      // The finished request's place passes straight to the next one waiting.
      if (next) next()
      else this.active--
    }
  }

  private async send(request: PluginFetchRequest, lane: Lane): Promise<Awaited<ReturnType<PluginBackendApi['network']['fetch']>>> {
    let response = await this.slot(lane, () => this.api.network.fetch(request))
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1200))
      response = await this.slot(lane, () => this.api.network.fetch(request))
    }
    return response
  }

  private shared<T>(key: string, load: () => Promise<T>): Promise<T> {
    const running = this.inFlight.get(key) as Promise<T> | undefined
    if (running) return running
    const pending = load().finally(() => { if (this.inFlight.get(key) === pending) this.inFlight.delete(key) })
    this.inFlight.set(key, pending)
    return pending
  }

  /**
   * One allowed TMDB read with the stored credential, cached for hours so
   * browsing stays fast and quiet. The answer is the body as a binary string
   * (see `bodyText`); entries cached before 30 Nov are parsed objects, which
   * the page accepts as they are. The cache is written after the answer is
   * handed back, never before.
   */
  async get(path: unknown, query: unknown): Promise<unknown> {
    const checked = tmdbQuery(path, query)
    const cacheKey = `${checked.path}?${checked.search}`
    return this.shared(`api|${cacheKey}`, async () => {
      const cached = await this.api.cache.get('api', cacheKey).catch(() => undefined)
      if (cached !== undefined) return cached
      const credential = await this.resolve()
      if (!credential) throw refused('NO_CREDENTIAL', 'Add a TMDB API key in Settings → Cinema')
      const body = bodyText(await this.request(checked.path, checked.search, credential))
      void this.api.cache.set('api', cacheKey, body, { ttlMs: DETAIL_PATH.test(checked.path) ? DETAIL_CACHE_MS : API_CACHE_MS }).catch(() => {})
      return body
    })
  }

  /** Forgets one cached answer, when the page could not read it. */
  async drop(path: unknown, query: unknown): Promise<void> {
    const checked = tmdbQuery(path, query)
    await this.api.cache.delete('api', `${checked.path}?${checked.search}`).catch(() => false)
  }

  /** The base64 body of one TMDB read; a 401 forgets the credential. */
  private async request(path: string, search: string, credential: Credential): Promise<string> {
    const response = await this.send({
      url: `https://${API_HOST}/3/${path}${search ? `?${search}` : ''}`,
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeoutMs: 12000,
      maxResponseBytes: JSON_MAX_BYTES,
      credential: credential.kind === 'token'
        ? { handle: credential.handle, placement: 'header', name: 'Authorization', prefix: 'Bearer ' }
        : { handle: credential.handle, placement: 'query', name: 'api_key' }
    }, 'data')
    if (response.status === 401) { this.credential = null; throw refused('UNAUTHORIZED', 'TMDB refused the API key') }
    if (response.status === 404) throw refused('NOT_FOUND', 'TMDB has no such title')
    if (response.status < 200 || response.status >= 300) throw Object.assign(new Error(`TMDB answered ${response.status}`), { code: 'TMDB_ERROR', retryable: true })
    return response.bodyBase64
  }

  /** Stores a credential only after TMDB accepted it, tried under a scratch name so a rejected one never replaces the saved one. */
  async setCredential(value: unknown): Promise<{ ok: true } | { ok: false; reason: 'invalid' | 'rejected' | 'network' }> {
    const text = typeof value === 'string' ? value.trim() : ''
    const kind = /^[a-f0-9]{32}$/i.test(text) ? 'key' : /^[A-Za-z0-9._-]{60,2000}$/.test(text) ? 'token' : null
    if (!kind) return { ok: false, reason: 'invalid' }
    await this.api.credentials.set(PENDING, text, ENDPOINTS, CREDENTIAL_STORE)
    try {
      const handle = await this.api.credentials.handle(PENDING, { store: CREDENTIAL_STORE, endpoints: ENDPOINTS })
      await this.request('genre/movie/list', '', { handle, kind })
    } catch (error) {
      return { ok: false, reason: (error as { code?: unknown }).code === 'UNAUTHORIZED' ? 'rejected' : 'network' }
    } finally {
      await this.api.credentials.delete(PENDING, CREDENTIAL_STORE).catch(() => {})
    }
    await this.api.credentials.set(kind === 'token' ? TOKEN : KEY, text, ENDPOINTS, CREDENTIAL_STORE)
    await this.api.credentials.delete(kind === 'token' ? KEY : TOKEN, CREDENTIAL_STORE).catch(() => {})
    this.credential = null
    return { ok: true }
  }

  async clearCredential(): Promise<void> {
    await this.api.credentials.delete(TOKEN, CREDENTIAL_STORE)
    await this.api.credentials.delete(KEY, CREDENTIAL_STORE)
    this.credential = null
  }

  /** A poster, backdrop, still or portrait as base64 bytes; images need no credential. */
  async image(path: unknown, size: unknown): Promise<Image> {
    if (typeof path !== 'string' || !/^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|svg)$/.test(path)) throw refused('INVALID_PATH', 'Not a TMDB image')
    if (typeof size !== 'string' || !IMAGE_SIZES.has(size)) throw refused('INVALID_INPUT', 'Not a TMDB image size')
    const cacheKey = `${size}${path}`
    return this.shared(`images|${cacheKey}`, async () => {
      const cached = await this.api.cache.get<Image>('images', cacheKey).catch(() => undefined)
      if (cached) return cached
      const response = await this.send({ url: `https://${IMAGE_HOST}/t/p/${size}${path}`, method: 'GET', timeoutMs: 15000, maxResponseBytes: IMAGE_MAX_BYTES }, 'image')
      if (response.status !== 200) throw Object.assign(new Error(`TMDB image answered ${response.status}`), { code: 'TMDB_ERROR', retryable: response.status >= 500 })
      const mime = path.endsWith('.png') ? 'image/png' : path.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg'
      const result = { base64: response.bodyBase64, mime }
      void this.api.cache.set('images', cacheKey, result, { ttlMs: IMAGE_CACHE_MS }).catch(() => {})
      return result
    })
  }
}
