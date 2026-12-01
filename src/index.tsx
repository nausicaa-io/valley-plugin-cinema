/**
 * Cinema: films and series from TMDB in shelves and title pages, a watchlist,
 * and the films and episodes of the user's own library folder.
 *
 * Views: `cinema.panel` (left_sidebar), `cinema.page` (main_workspace) and
 * `cinema.settings`, plus the ```cinema``` code block. The library comes from one scoped index observation of
 * the library folder; TMDB requests, images and library posters come from the
 * backend.
 */
import type { ValleyPluginApi, ValleyPluginModule } from '@valley/plugin-sdk'
import { initRuntime } from './runtime'
import { initLocalization } from './localization'
import { injectStyles } from './styles'
import { disposeStore, getStore } from './data/store'
import { registerCommands } from './commands'
import { Panel } from './ui/Panel'
import { Page } from './ui/Page'
import { Settings } from './ui/Settings'
import { registerProperties } from './ui/Properties'
import { registerFooter } from './ui/footer'
import { registerCinemaFence } from './ui/Fence'
import { registerSurfaces } from './ui/surfaces'

export function register(api: ValleyPluginApi): () => Promise<void> {
  initRuntime(api)
  initLocalization(api)
  const disposeStyles = injectStyles()
  const store = getStore(api)
  api.registerView('cinema.panel', Panel)
  api.registerView('cinema.page', Page)
  api.registerView('cinema.settings', Settings)
  const offCommands = registerCommands(api)
  const offProperties = registerProperties(api)
  const offFooter = registerFooter(api)
  const offFence = registerCinemaFence()
  const offSurfaces = registerSurfaces(api, store)
  const offUnload = api.runtime.onBeforeUnload(() => store.persistence.flush())
  let disposal: Promise<void> | undefined
  return () => {
    if (disposal) return disposal
    offCommands()
    offProperties()
    offFooter()
    offFence()
    offSurfaces()
    offUnload()
    disposeStyles()
    disposal = disposeStore()
    return disposal
  }
}

const plugin: ValleyPluginModule = { register }
export default plugin
