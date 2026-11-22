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
  const library = store.library.items
  const episodes = library.filter((item) => item.kind === 'tv').reduce((total, item) => total + item.files.length, 0)
  const size = library.reduce((total, item) => total + item.files.reduce((sum, file) => sum + (file.size ?? 0), 0), 0)
  // The footer shows "name · value"; Info shows the bare value beside the name.
  const count = (item: FooterItem, value: string | number): void => set(item, labelled(item, value), value)
  count('libraryTitles', library.length)
  count('libraryFilms', library.filter((item) => item.kind === 'movie').length)
  count('librarySeries', library.filter((item) => item.kind === 'tv').length)
  count('libraryEpisodes', episodes)
  count('libraryUnmatched', library.filter((item) => !store.match(item)).length)
  if (size) count('librarySize', formatSize(size))
  else set('librarySize', '')
  count('myList', store.state.myList.length)
  count('tmdb', store.credential === 'ok' ? uiText('settings.key.stateOk').replace(/\.$/, '') : uiText('footer.notConnected'))
  return items
}

export function registerFooter(api: ValleyPluginApi): () => void {
  const listeners = new Set<() => void>()
  const routeOf = (context: WorkspaceDetailsContext): Route => currentStore().navigation.route(context.instanceId ?? MAIN_INSTANCE)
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
      return { items: footerSnapshot(store, routeOf(context)), revision: String(store.version) }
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
