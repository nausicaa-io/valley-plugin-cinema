import type { PluginBackendApi } from '@valley/plugin-sdk'
import { Tmdb } from './tmdb'

export const LOCAL_IMAGE_MAX_BYTES = 4 * 1024 * 1024
/** The realm grant is closed after this long without a poster read, so the backend can sleep (22 Nov). */
export const GRANT_IDLE_MS = 30_000

const refused = (code: string, message: string): Error => Object.assign(new Error(message), { code, outcome: 'not-applied' as const, retryable: false })

function object(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw refused('INVALID_INPUT', 'Invalid request')
  return payload as Record<string, unknown>
}

/** A realm-relative image path outside `.valley`. */
export function localImagePath(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4096 || !/\.(?:jpe?g|png|webp)$/i.test(value)) throw refused('INVALID_PATH', 'Not a library image')
  const parts = value.split('/')
  if (value.startsWith('/') || value.includes('\\') || value.includes('\0') || parts.some((part) => !part || part === '.' || part === '..') || parts[0].toLowerCase() === '.valley') {
    throw refused('INVALID_PATH', 'Invalid realm path')
  }
  return value
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

/**
 * Cinema's background half: every TMDB request (the credential never reaches
 * the page), TMDB images, and posters that sit beside the library's files,
 * read through the realm storage grant.
 */
export function register(api: PluginBackendApi): () => void {
  const tmdb = new Tmdb(api)
  let grant: Promise<string> | null = null
  let idle: ReturnType<typeof setTimeout> | null = null
  const release = (): void => {
    if (idle) { clearTimeout(idle); idle = null }
    const pending = grant
    grant = null
    void pending?.then((handle) => api.storage.close(handle)).catch(() => {})
  }
  const touch = (): void => {
    if (idle) clearTimeout(idle)
    idle = setTimeout(release, GRANT_IDLE_MS)
  }
  const root = (): Promise<string> => {
    touch()
    grant ??= api.storage.open({ area: 'realm', path: '', kind: 'directory', mode: 'read' }).then((opened) => opened.handle)
      .catch((error: unknown) => { grant = null; throw error })
    return grant
  }
  const readImage = async (path: string): Promise<{ base64: string; mime: string } | null> => {
    const location = { handle: await root(), path }
    const stat = await api.storage.stat(location)
    if (!stat || stat.kind !== 'file') return null
    const chunk = await api.storage.readBytes(location, { offset: 0, maxBytes: LOCAL_IMAGE_MAX_BYTES })
    if (!chunk.done) return null
    return { base64: chunk.base64, mime: MIME[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'image/jpeg' }
  }

  const offs = [
    api.rpc.handle('tmdb.state', async () => ({ state: await tmdb.state() })),
    api.rpc.handle('tmdb.setCredential', (payload) => tmdb.setCredential(object(payload).value)),
    api.rpc.handle('tmdb.clearCredential', async () => { await tmdb.clearCredential(); return { ok: true } }),
    api.rpc.handle('tmdb.get', (payload) => {
      const input = object(payload)
      return tmdb.get(input.path, input.query)
    }),
    api.rpc.handle('tmdb.drop', async (payload) => {
      const input = object(payload)
      await tmdb.drop(input.path, input.query)
      return { ok: true }
    }),
    api.rpc.handle('tmdb.image', (payload) => {
      const input = object(payload)
      return tmdb.image(input.path, input.size)
    }),
    api.rpc.handle('local.image', async (payload) => {
      const path = localImagePath(object(payload).path)
      try { return await readImage(path) } catch (error) {
        // A grant ends with its realm session; open a fresh one once before giving up.
        if (!(error instanceof Error) || !/grant/i.test(error.message)) throw error
        grant = null
        return readImage(path)
      }
    })
  ]
  return () => {
    for (const off of offs) off()
    tmdb.forget()
    release()
  }
}
