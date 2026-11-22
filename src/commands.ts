import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { getStore } from './data/store'

const shown = { type: 'object', additionalProperties: false, required: ['shown'], properties: { shown: { type: 'boolean' } } }

/** Cinema's commands; none has a default hotkey, Settings → Hotkeys can bind any of them. */
export function registerCommands(api: ValleyPluginApi): () => void {
  const store = getStore(api)
  const mode = (next: 'catalogue' | 'library') => () => {
    const previous = store.settings.libraryMode
    store.setMode(next)
    store.go({ page: 'home' })
    return { value: { shown: true }, revert: { label: 'Switch Cinema library', run: async () => store.setMode(previous), reapply: async () => store.setMode(next) } }
  }
  const offs = [
    api.commands.register<void, { shown: boolean }>({
      id: 'show', label: 'Show Cinema', labelKey: 'command.show', sideEffect: 'read', outputSchema: shown,
      run: () => { api.workspace.revealOwnPanel('left_sidebar'); return { shown: true } }
    }),
    api.commands.register<void, { shown: boolean }>({
      id: 'open', label: 'Open Cinema', labelKey: 'command.open', sideEffect: 'read', outputSchema: shown,
      run: () => { store.go({ page: 'home' }); return { shown: true } }
    }),
    api.commands.register<void, { shown: boolean }, 'write'>({
      id: 'show-catalogue', label: 'Show the Cinema catalogue', labelKey: 'command.showCatalogue', sideEffect: 'write', outputSchema: shown,
      run: mode('catalogue')
    }),
    api.commands.register<void, { shown: boolean }, 'write'>({
      id: 'show-library', label: 'Show your Cinema library', labelKey: 'command.showLibrary', sideEffect: 'write', outputSchema: shown,
      run: mode('library')
    })
  ]
  return () => { for (const off of offs) off() }
}
