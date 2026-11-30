import { React, api } from '../runtime'

const memory = new Map<string, Promise<string | null>>()
const resolved = new Map<string, string | null>()
const MEMORY_MAX = 600

function remember(key: string, load: () => Promise<{ base64: string; mime: string } | null>): Promise<string | null> {
  let pending = memory.get(key)
  if (!pending) {
    pending = load().then((image) => (image ? `data:${image.mime};base64,${image.base64}` : null)).catch(() => null)
    pending.then((url) => {
      resolved.set(key, url)
      if (resolved.size > MEMORY_MAX) {
        const oldest = resolved.keys().next().value!
        resolved.delete(oldest)
        memory.delete(oldest)
      }
      if (url === null) memory.delete(key)
    })
    memory.set(key, pending)
  }
  return pending
}

export type ImageSize = 'w92' | 'w185' | 'w300' | 'w342' | 'w500' | 'w780' | 'w1280'

type ImageSource = { tmdb: string | null; size: ImageSize } | { local: string | null } | null

/**
 * A TMDB image (`/abc.jpg`) or a realm image beside the library's files, as a
 * data URL once loaded. `pending` is true while it loads (30 Nov), so views draw
 * a quiet surface then and keep initials and icons for titles without an image.
 */
export function useImageState(source: ImageSource): { url: string | null; pending: boolean } {
  const key = !source ? null : 'tmdb' in source ? (source.tmdb ? `${source.size}${source.tmdb}` : null) : source.local ? `local:${source.local}` : null
  const [state, setState] = React.useState<{ key: string | null; url: string | null }>(() => (key && resolved.has(key) ? { key, url: resolved.get(key) ?? null } : { key: null, url: null }))
  React.useEffect(() => {
    if (!key || !source) return
    if (resolved.has(key)) { setState({ key, url: resolved.get(key) ?? null }); return }
    let live = true
    const load = 'tmdb' in source
      ? () => api.backend.call<{ base64: string; mime: string }>('tmdb.image', { path: source.tmdb, size: source.size })
      : () => api.backend.call<{ base64: string; mime: string } | null>('local.image', { path: source.local })
    void remember(key, load).then((value) => { if (live) setState({ key, url: value }) })
    return () => { live = false }
  }, [key])
  if (!key) return { url: null, pending: false }
  const known = resolved.get(key)
  if (known !== undefined) return { url: known, pending: false }
  return state.key === key ? { url: state.url, pending: false } : { url: null, pending: true }
}

export function useImage(source: ImageSource): string | null {
  return useImageState(source).url
}
