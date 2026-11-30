import { React, api } from '../runtime'

export type ImageSize = 'w92' | 'w185' | 'w300' | 'w342' | 'w500' | 'w780' | 'w1280'

export type ImageSource = { tmdb: string | null; size: ImageSize } | { local: string | null } | null

type Bytes = { base64: string; mime: string }

interface Entry {
  /** Object URL once loaded; null when there is no image; undefined while it loads. */
  url: string | null | undefined
  pending: Promise<string | null>
  bytes: number
  /** Mounted views showing this image: its URL is never revoked while one does. */
  users: number
}

/** Images nobody shows any more are let go, oldest first, past this many bytes. */
export const UNUSED_BYTES_MAX = 48 * 1024 * 1024
/** Known answers, including titles without an image, are capped at this many. */
export const ENTRIES_MAX = 2000
/** How far outside the visible area a lazy image starts loading. */
export const LAZY_MARGIN = '900px'

const entries = new Map<string, Entry>()
let unusedBytes = 0

export function imageKey(source: ImageSource): string | null {
  if (!source) return null
  if ('tmdb' in source) return source.tmdb ? `${source.size}${source.tmdb}` : null
  return source.local ? `local:${source.local}` : null
}

function decode(base64: string): Uint8Array {
  const native = (Uint8Array as unknown as { fromBase64?: (value: string) => Uint8Array }).fromBase64
  if (native) return native(base64)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

/**
 * Bytes become a Blob behind a short `blob:` URL (30 Nov): the picture lives
 * outside the script heap, `<img>` elements share one copy, and nothing holds
 * a base64 string a third larger than the file. Without object URLs (tests),
 * a data URL stands in.
 */
function toUrl(image: Bytes): { url: string; bytes: number } {
  const create = typeof URL.createObjectURL === 'function' && typeof Blob === 'function'
  if (!create) return { url: `data:${image.mime};base64,${image.base64}`, bytes: image.base64.length }
  const bytes = decode(image.base64)
  return { url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: image.mime })), bytes: bytes.byteLength }
}

function revoke(url: string | null | undefined): void {
  if (url && url.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
}

function touch(key: string, entry: Entry): void {
  entries.delete(key)
  entries.set(key, entry)
}

function trim(): void {
  if (unusedBytes <= UNUSED_BYTES_MAX && entries.size <= ENTRIES_MAX) return
  for (const [key, entry] of entries) {
    if (unusedBytes <= UNUSED_BYTES_MAX && entries.size <= ENTRIES_MAX) break
    if (entry.users > 0 || entry.url === undefined) continue
    entries.delete(key)
    unusedBytes -= entry.bytes
    revoke(entry.url)
  }
}

function fetchBytes(source: Exclude<ImageSource, null>): Promise<Bytes | null> {
  return 'tmdb' in source
    ? api.backend.call<Bytes>('tmdb.image', { path: source.tmdb, size: source.size })
    : api.backend.call<Bytes | null>('local.image', { path: source.local })
}

function load(key: string, source: Exclude<ImageSource, null>): Entry {
  const known = entries.get(key)
  if (known) { touch(key, known); return known }
  const entry: Entry = { url: undefined, pending: Promise.resolve(null), bytes: 0, users: 0 }
  entry.pending = fetchBytes(source).then((image) => {
    if (!image) return null
    const made = toUrl(image)
    entry.bytes = made.bytes
    return made.url
  }).catch(() => null).then((url) => {
    if (entries.get(key) !== entry) { revoke(url); return null }
    entry.url = url
    if (entry.users === 0) unusedBytes += entry.bytes
    trim()
    return url
  })
  entries.set(key, entry)
  return entry
}

function retain(key: string): Entry | undefined {
  const entry = entries.get(key)
  if (!entry) return undefined
  if (entry.users++ === 0 && entry.url) unusedBytes -= entry.bytes
  return entry
}

function release(key: string, entry: Entry): void {
  if (entries.get(key) !== entry || entry.users === 0) return
  if (--entry.users === 0 && entry.url) { unusedBytes += entry.bytes; trim() }
}

/** Loads an image ahead of the view that will show it (hover prefetch). */
export function prefetchImage(source: ImageSource): Promise<string | null> {
  const key = imageKey(source)
  return key && source ? load(key, source).pending : Promise.resolve(null)
}

/** Kept images and the bytes of those no view shows, for tests and the performance report. */
export function imageStats(): { entries: number; unusedBytes: number; inUse: number } {
  let inUse = 0
  for (const entry of entries.values()) if (entry.users > 0) inUse++
  return { entries: entries.size, unusedBytes, inUse }
}

export function clearImages(): void {
  for (const entry of entries.values()) revoke(entry.url)
  entries.clear()
  unusedBytes = 0
  observers = new WeakMap()
}

type Observer = { observer: IntersectionObserver; callbacks: Map<Element, Set<() => void>> }
let observers = new WeakMap<object, Observer>()

/**
 * Calls `visible` once the element comes near its own document's viewport.
 * Cinema draws into several surface documents from one script, so each
 * document gets its own observer; nested scrollers (shelves) count too.
 * Several views may watch one element (a library card asks for its TMDB
 * poster and its folder poster on the same art box): each is called.
 */
function whenNear(element: Element, visible: () => void): () => void {
  const view = element.ownerDocument?.defaultView as (Window & typeof globalThis) | null
  if (!view?.IntersectionObserver) { visible(); return () => {} }
  let shared = observers.get(element.ownerDocument)
  if (!shared) {
    const callbacks = new Map<Element, Set<() => void>>()
    // The surface document itself is the root: with the implicit root (Valley's window, another origin)
    // the browser ignores rootMargin, and art would only start loading once on screen.
    const options = { root: element.ownerDocument, rootMargin: LAZY_MARGIN, scrollMargin: LAZY_MARGIN } as IntersectionObserverInit
    const observer = new view.IntersectionObserver((records) => {
      for (const record of records) {
        if (!record.isIntersecting) continue
        const waiting = callbacks.get(record.target)
        callbacks.delete(record.target)
        observer.unobserve(record.target)
        for (const callback of waiting ?? []) callback()
      }
    }, options)
    shared = { observer, callbacks }
    observers.set(element.ownerDocument, shared)
  }
  const { observer, callbacks } = shared
  let waiting = callbacks.get(element)
  if (!waiting) { waiting = new Set(); callbacks.set(element, waiting); observer.observe(element) }
  waiting.add(visible)
  return () => {
    const current = callbacks.get(element)
    if (!current?.delete(visible) || current.size) return
    callbacks.delete(element)
    observer.unobserve(element)
  }
}

export interface ImageState {
  url: string | null
  pending: boolean
  /** With `lazy`, attach to the element that shows the image: loading starts when it nears the viewport. */
  ref: (element: Element | null) => void
}

/**
 * A TMDB image (`/abc.jpg`) or a realm image beside the library's files, as
 * an object URL once loaded. `pending` is true while it loads (30 Nov), so
 * views draw a quiet surface then and keep initials and icons for titles
 * without an image. `lazy` images wait until they come near the viewport.
 */
export function useImageState(source: ImageSource, options: { lazy?: boolean } = {}): ImageState {
  const key = imageKey(source)
  const lazy = options.lazy === true
  const known = key ? entries.get(key) : undefined
  const [, setVersion] = React.useState(0)
  const [element, setElement] = React.useState<Element | null>(null)
  const [near, setNear] = React.useState(!lazy)
  const ref = React.useCallback((next: Element | null) => setElement(next), [])
  React.useEffect(() => {
    if (!lazy || near || !element || !key || entries.get(key)?.url) return
    return whenNear(element, () => setNear(true))
  }, [lazy, near, element, key])
  React.useEffect(() => {
    if (!key || !source || (!near && !entries.get(key)?.url)) return
    let live = true
    const entry = load(key, source)
    retain(key)
    if (entry.url === undefined) void entry.pending.then(() => { if (live) setVersion((value) => value + 1) })
    else if (entry !== known) setVersion((value) => value + 1)
    return () => { live = false; release(key, entry) }
  }, [key, near])
  if (!key) return { url: null, pending: false, ref }
  const entry = entries.get(key)
  if (entry && entry.url !== undefined) return { url: entry.url, pending: false, ref }
  return { url: null, pending: true, ref }
}

export function useImage(source: ImageSource): string | null {
  return useImageState(source).url
}
