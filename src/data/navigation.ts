import type { Media } from '../model/tmdb'

export const MAIN_INSTANCE = 'main'

export type Route =
  | { page: 'home' }
  | { page: 'browse'; media: Media }
  | { page: 'genre'; media: Media; genre: number; name: string }
  | { page: 'shelf'; shelf: string }
  | { page: 'search'; query: string }
  | { page: 'title'; media: Media; id: number }
  | { page: 'myList' }
  | { page: 'library'; filter: 'all' | 'movie' | 'tv' | 'unmatched' }
  | { page: 'local'; key: string }

interface History {
  stack: Route[]
  index: number
}

const HISTORY_MAX = 60

export const sameRoute = (a: Route, b: Route): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Back/forward history of each Cinema tab, the stops the host's arrows walk. */
export class Navigator {
  private tabs = new Map<string, History>()
  private listeners = new Set<() => void>()
  lastFocused: string | null = null

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit(): void { for (const listener of [...this.listeners]) listener() }

  private history(instanceId: string): History {
    let history = this.tabs.get(instanceId)
    if (!history) { history = { stack: [{ page: 'home' }], index: 0 }; this.tabs.set(instanceId, history) }
    return history
  }

  route(instanceId: string): Route { const history = this.history(instanceId); return history.stack[history.index] }
  canGoBack(instanceId: string): boolean { return this.history(instanceId).index > 0 }
  canGoForward(instanceId: string): boolean { const history = this.history(instanceId); return history.index < history.stack.length - 1 }

  push(instanceId: string, route: Route): void {
    const history = this.history(instanceId)
    if (sameRoute(history.stack[history.index], route)) return
    history.stack = [...history.stack.slice(0, history.index + 1), route].slice(-HISTORY_MAX)
    history.index = history.stack.length - 1
    this.emit()
  }

  /** Replaces the current stop, for typing in search without one stop per letter. */
  replace(instanceId: string, route: Route): void {
    const history = this.history(instanceId)
    history.stack = [...history.stack.slice(0, history.index), route]
    this.emit()
  }

  reset(instanceId: string, route: Route): void {
    this.tabs.set(instanceId, { stack: [route], index: 0 })
    this.emit()
  }

  back(instanceId: string): boolean {
    const history = this.history(instanceId)
    if (history.index === 0) return false
    history.index--
    this.emit()
    return true
  }

  forward(instanceId: string): boolean {
    const history = this.history(instanceId)
    if (history.index >= history.stack.length - 1) return false
    history.index++
    this.emit()
    return true
  }

  focus(instanceId: string): void { this.lastFocused = instanceId }
}
