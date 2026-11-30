/**
 * Build options for `valley-plugin build` (30 Nov): the stylesheet in
 * `src/styles.ts` is a plain template string, which the bundler does not
 * minify, so it is minified here as CSS before bundling. Rules and their
 * order are unchanged; only spaces, comments and long spellings go.
 */
const minifyStyles = {
  name: 'cinema-minify-styles',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/]styles\.ts$/ }, async (args) => {
      const { readFile } = await import('node:fs/promises')
      const source = await readFile(args.path, 'utf8')
      const match = /export const CSS = `([\s\S]*?)`\n/.exec(source)
      if (!match || match[1].includes('${')) return undefined
      const { code } = await build.esbuild.transform(match[1], { loader: 'css', minify: true })
      const minified = code.trim().replace(/\\/g, '\\\\').replace(/`/g, '\\`')
      return { contents: source.replace(match[0], `export const CSS = \`${minified}\`\n`), loader: 'ts' }
    })
  }
}

export default { plugins: [minifyStyles] }
