import { WORKSPACE_DETAILS_V1, type ValleyPluginApi, type WorkspaceDetailItem, type WorkspaceDetailValue, type WorkspaceDetailsContext, type WorkspaceDetailsProvider } from '@valley/plugin-sdk'
import { plural, uiText } from '../localization'
import { currentStore, type CinemaStore } from '../data/store'
import { MAIN_INSTANCE, type Route } from '../data/navigation'
import { episodeFile, type LocalItem } from '../model/library'
import type { EpisodeDetail, PersonDetail, TitleDetail } from '../model/tmdb'
import { episodeCode, formatSize } from './format'
import { formatRuntime } from './TitlePage'

/**
 * Cinema's Footer details (22 Nov): about the open page (title, year, rating,
 * runtime, age rating, genres, seasons, in library, a Play button) and about
 * the library (titles, films, series, episodes, not identified, size, My
 * list) and the TMDB connection. Each reads "name · value" in the footer.
 */
export const FOOTER_ITEMS = [
  'title', 'year', 'rating', 'runtime', 'certification', 'genres', 'seasons', 'inLibrary', 'play', 'trailer',
  'libraryTitles', 'libraryFilms', 'librarySeries', 'libraryEpisodes', 'libraryUnmatched', 'librarySize', 'myList', 'tmdb'
] as const
export type FooterItem = (typeof FOOTER_ITEMS)[number]
export const FOOTER_DEFAULTS: FooterItem[] = ['title', 'rating', 'inLibrary', 'libraryTitles']

const KIND: Partial<Record<FooterItem, WorkspaceDetailItem['kind']>> = { inLibrary: 'badge', play: 'button', trailer: 'button' }

const labelled = (item: FooterItem, value: string | number): string => `${uiText(`footer.${item}`)} · ${value}`

interface PageFacts {
  title?: TitleDetail
  person?: PersonDetail
  episode?: EpisodeDetail
  local?: LocalItem
  playPath?: string
  trailer?: { key: string; title: string }
  name: string
}

function factsFor(store: CinemaStore, route: Route): PageFacts {
  switch (route.page) {
    case 'title': {
      const title = store.loaded.get(`${route.media}:${route.id}`) as TitleDetail | undefined
      const local = store.localFor(route.media, route.id)
      return { title, local, playPath: local?.files[0]?.path, trailer: title?.trailer ? { key: title.trailer, title: title.title } : undefined, name: title?.title ?? '' }
    }
    case 'episode': {
      const episode = store.loaded.get(`episode:${route.id}:${route.season}:${route.episode}`) as EpisodeDetail | undefined
      const title = store.loaded.get(`tv:${route.id}`) as TitleDetail | undefined
      const local = store.localFor('tv', route.id)
      const file = episodeFile(local, route.season, route.episode)
      const code = episodeCode(route.season, route.episode)
      return { episode, title, local, playPath: file?.path, trailer: episode?.trailer ? { key: episode.trailer, title: episode.name } : undefined, name: `${title ? `${title.title} · ` : ''}${code}${episode?.name ? ` · ${episode.name}` : ''}` }
    }
    case 'person': {
      const person = store.loaded.get(`person:${route.id}`) as PersonDetail | undefined
      return { person, name: person?.name ?? '' }
    }
    case 'local': {
      const local = store.library.byKey.get(route.key)
      return { local, playPath: local?.files[0]?.path, name: local?.title ?? '' }
    }
    default:
      return { name: '' }
  }
}

interface LibraryCounts { titles: number; films: number; series: number; episodes: number; unmatched: number; size: number }
let countsFor: { library: CinemaStore['library']; matches: CinemaStore['state']['matches']; counts: LibraryCounts } | null = null

/** The library's totals, counted once per library and matches (30 Nov), not on every footer read. */
function libraryCounts(store: CinemaStore): LibraryCounts {
  const { library } = store
  const { matches } = store.state
  if (countsFor?.library === library && countsFor.matches === matches) return countsFor.counts
  const counts: LibraryCounts = { titles: library.items.length, films: 0, series: 0, episodes: 0, unmatched: 0, size: 0 }
  for (const item of library.items) {
    if (item.kind === 'movie') counts.films++
    else { counts.series++; counts.episodes += item.files.length }
    if (!matches[item.key]) counts.unmatched++
    for (const file of item.files) counts.size += file.size ?? 0
  }
  countsFor = { library, matches, counts }
  return counts
}

export function footerSnapshot(store: CinemaStore, route: Route): Record<string, WorkspaceDetailValue> {
  const facts = factsFor(store, route)
  const items: Record<string, WorkspaceDetailValue> = {}
  const set = (item: FooterItem, text: string, value?: string | number | boolean): void => { items[item] = text ? { text, ...(value !== undefined ? { value } : {}) } : { available: false } }
  const { title, episode, person, local } = facts
  set('title', facts.name)
  set('year', episode?.airDate.slice(0, 4) || title?.year || (person?.birthday ? person.birthday.slice(0, 4) : '') || (local?.year ? String(local.year) : ''))
  const rating = episode?.rating || title?.rating || 0
  set('rating', rating ? `★ ${rating.toFixed(1)}` : '', rating)
  set('runtime', formatRuntime(episode?.runtime ?? title?.runtime ?? null))
  set('certification', title?.certification ?? '')
  set('genres', title ? title.genres.map((genre) => genre.name).slice(0, 3).join(', ') : person?.knownFor ?? '')
  set('seasons', title && title.media === 'tv' && title.seasons.length ? plural('title.seasons', title.seasons.length) : '')
  items.inLibrary = (facts.playPath || local) ? { text: uiText('title.inLibrary') } : { available: false }
  items.play = facts.playPath ? { text: uiText('title.play') } : { available: false }
  items.trailer = facts.trailer ? { text: uiText('properties.trailer') } : { available: false }
  const { titles, films, series, episodes, unmatched, size } = libraryCounts(store)
  // The footer shows "name · value"; Info shows the bare value beside the name.
  const count = (item: FooterItem, value: string | number): void => set(item, labelled(item, value), value)
  count('libraryTitles', titles)
  count('libraryFilms', films)
  count('librarySeries', series)
  count('libraryEpisodes', episodes)
  count('libraryUnmatched', unmatched)
  // Text items (30 Nov): Info shows `text` as it is, so it holds the bare value and the
  // footer names it with an icon (the item's name stays its tooltip), never "Library size · Library size · 571 KB".
  items.librarySize = size ? { text: formatSize(size), visual: { kind: 'icon', name: 'hard-drive' } } : { available: false }
  count('myList', store.state.myList.length)
  items.tmdb = { text: store.credential === 'ok' ? uiText('settings.key.stateOk').replace(/\.$/, '') : uiText('footer.notConnected'), visual: { kind: 'icon', name: 'globe' } }
  return items
}

export function registerFooter(api: ValleyPluginApi): () => void {
  const listeners = new Set<() => void>()
  const routeOf = (context: WorkspaceDetailsContext): Route => currentStore().navigation.route(context.instanceId ?? MAIN_INSTANCE)
  // One snapshot per tab, kept while nothing it shows changed; its revision moves only when the items do (30 Nov).
  const snapshots = new Map<string, { version: number; json: string; revision: number; items: Record<string, WorkspaceDetailValue> }>()
  let revision = 0
  const provider: WorkspaceDetailsProvider = {
    id: 'cinema.details',
    label: 'Cinema',
    labelKey: 'manifest.name',
    pluginViews: true,
    items: FOOTER_ITEMS.map((id) => ({ id, label: uiText(`footer.${id}`), labelKey: `footer.${id}`, kind: KIND[id] ?? 'text' })),
    defaultItems: [...FOOTER_DEFAULTS],
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    getSnapshot: (context) => {
      const store = currentStore()
      const id = `${context.instanceId ?? MAIN_INSTANCE}|${api.ui.language()}`
      const known = snapshots.get(id)
      if (known?.version === store.version) return { items: known.items, revision: String(known.revision) }
      const items = footerSnapshot(store, routeOf(context))
      const json = JSON.stringify(items)
      if (known && known.json === json) {
        known.version = store.version
        return { items: known.items, revision: String(known.revision) }
      }
      const next = { version: store.version, json, revision: ++revision, items }
      snapshots.set(id, next)
      if (snapshots.size > 60) snapshots.delete(snapshots.keys().next().value!)
      return { items, revision: String(next.revision) }
    },
    invoke: (context, itemId) => {
      const store = currentStore()
      const facts = factsFor(store, routeOf(context))
      if (itemId === 'play' && facts.playPath) api.workspace.openFile(facts.playPath)
      if (itemId === 'trailer' && facts.trailer) store.playTrailer(facts.trailer.key, facts.trailer.title, context.instanceId ?? MAIN_INSTANCE)
    }
  }
  const off = api.interop.extensions.provide(WORKSPACE_DETAILS_V1, provider)
  const offStore = currentStore().subscribe(() => { for (const listener of [...listeners]) listener() })
  return () => { offStore(); off(); listeners.clear() }
}
