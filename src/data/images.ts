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

/** A TMDB image (`/abc.jpg`) or a realm image beside the library's files, as a data URL once loaded. */
export function useImage(source: { tmdb: string | null; size: ImageSize } | { local: string | null } | null): string | null {
  const key = !source ? null : 'tmdb' in source ? (source.tmdb ? `${source.size}${source.tmdb}` : null) : source.local ? `local:${source.local}` : null
  const [url, setUrl] = React.useState<string | null>(() => (key ? resolved.get(key) ?? null : null))
  React.useEffect(() => {
    if (!key || !source) { setUrl(null); return }
    const known = resolved.get(key)
    if (known !== undefined) { setUrl(known); return }
    setUrl(null)
    let live = true
    const load = 'tmdb' in source
      ? () => api.backend.call<{ base64: string; mime: string }>('tmdb.image', { path: source.tmdb, size: source.size })
      : () => api.backend.call<{ base64: string; mime: string } | null>('local.image', { path: source.local })
    void remember(key, load).then((value) => { if (live) setUrl(value) })
    return () => { live = false }
  }, [key])
  return url
}
