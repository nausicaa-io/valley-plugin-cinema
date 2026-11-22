import type { ValleyPluginApi } from '@valley/plugin-sdk'

/**
 * The host's React and this plugin's API, bound once in `register(api)` before
 * any view renders. JSX compiles to `React.createElement` against this binding,
 * so no second React is ever bundled.
 */
export let React!: typeof import('react')
export let api!: ValleyPluginApi

export function initRuntime(a: ValleyPluginApi): void {
  api = a
  React = a.React
}
