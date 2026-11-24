import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { getStore } from './data/store'

const shown = { type: 'object', additionalProperties: false, required: ['shown'], properties: { shown: { type: 'boolean' } } }

/** Cinema's commands; none has a default hotkey, Settings → Hotkeys can bind any of them. */
export function registerCommands(api: ValleyPluginApi): () => void {
  const store = getStore(api)
  const offs = [
    api.commands.register<void, { shown: boolean }>({
      id: 'show', label: 'Show Cinema', labelKey: 'command.show', sideEffect: 'read', outputSchema: shown,
      run: () => { api.workspace.revealOwnPanel('left_sidebar'); return { shown: true } }
    }),
    api.commands.register<void, { shown: boolean }>({
      id: 'open', label: 'Open Cinema', labelKey: 'command.open', sideEffect: 'read', outputSchema: shown,
      run: () => { store.go({ page: 'home' }); return { shown: true } }
    }),
    api.commands.register<void, { shown: boolean }>({
      id: 'show-library', label: 'Show Cinema downloads', labelKey: 'command.showLibrary', sideEffect: 'read', outputSchema: shown,
      run: () => { store.go({ page: 'downloads' }); return { shown: true } }
    })
  ]
  return () => { for (const off of offs) off() }
}
