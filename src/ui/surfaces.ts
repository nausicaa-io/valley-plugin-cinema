import { provideBookmarkSurface, type InteropValueSchema, type PluginSurfaceSnapshot, type ValleyPluginApi } from '@valley/plugin-sdk'
import { uiText } from '../localization'
import { MAIN_INSTANCE, normalizeRoute, type Route } from '../data/navigation'
import type { CinemaStore } from '../data/store'

const stateSchema = {
  type: 'object',
  properties: { route: { type: 'unknown' } },
  required: ['route'],
  additionalProperties: false
} satisfies InteropValueSchema

function kindLabel(route: Route): string {
  switch (route.page) {
    case 'title': return uiText(route.media === 'tv' ? 'media.tv' : 'media.movie')
    case 'episode': return uiText('media.tv')
    case 'person': return uiText('surface.person')
    case 'downloads': case 'library': case 'local': return uiText('nav.downloads')
    case 'myList': return uiText('nav.myList')
    default: return uiText('plugin.name')
  }
}

/**
 * The Cinema page as a host surface (1 Dec): the ⋯ menu's Copy link and
 * Bookmark capture the tab's route, and the host's arrows walk Cinema's own history.
 */
export function registerSurfaces(api: ValleyPluginApi, store: CinemaStore): () => void {
  return provideBookmarkSurface(api, {
    id: 'cinema.main_workspace',
    surface: 'main_workspace',
    subscribe: (listener) => store.subscribe(listener),
    getSnapshot: (instanceId?: string): PluginSurfaceSnapshot => {
      const instance = instanceId ?? MAIN_INSTANCE
      const route = store.navigation.route(instance)
      return {
        title: store.tabTitles.get(instance) || uiText('plugin.name'),
        view: { route },
        navigation: {
          canGoBack: store.navigation.canGoBack(instance),
          canGoForward: store.navigation.canGoForward(instance),
          goBack: () => { store.navigation.back(instance) },
          goForward: () => { store.navigation.forward(instance) }
        }
      }
    },
    restore: (state, instanceId) => {
      const route = normalizeRoute(state.route)
      if (!route) throw new Error(uiText('surface.invalid'))
      const instance = instanceId ?? MAIN_INSTANCE
      const navigation = store.navigation
      // A tab that only shows Home (just opened for a link or bookmark) takes the route in place, so Back does not lead to Home.
      if (!navigation.canGoBack(instance) && !navigation.canGoForward(instance) && navigation.route(instance).page === 'home') navigation.replace(instance, route)
      else navigation.push(instance, route)
    }
  }, {
    stateSchema,
    validate: (state) => normalizeRoute(state.route) !== null,
    description: (snapshot) => {
      const route = normalizeRoute(snapshot.view.route)
      return route ? `${uiText('plugin.name')} · ${kindLabel(route)}` : uiText('plugin.name')
    }
  })
}
