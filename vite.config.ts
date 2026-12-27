import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Every file under a folder, as paths relative to that folder with forward slashes. */
function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full).map((f) => `${name}/${f}`) : [name]
  })
}

/**
 * Writes sw.js with the list of built files to cache, so the installed app
 * (PWA) opens and plays offline. The version changes whenever any file does,
 * which lets the app notice an update.
 */
function serviceWorker(): Plugin {
  return {
    name: 'cota-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      // Online play and Firebase are no use without a connection: they are cached when first
      // used, not downloaded by everybody up front. Follow the imports from the start page,
      // stopping at scripts loaded on demand that contain them.
      const needed = new Set<string>()
      const visit = (f: string) => {
        const c = bundle[f]
        if (needed.has(f) || c?.type !== 'chunk') return
        needed.add(f)
        c.imports.forEach(visit)
        for (const d of c.dynamicImports) {
          const target = bundle[d]
          const online = target?.type === 'chunk' && target.moduleIds.some((m) => /[\\/]@firebase[\\/]|[\\/]online[\\/]Online\.tsx$|[\\/]firebase[\\/]client\.ts$/.test(m))
          if (!online) visit(d)
        }
      }
      for (const f of built) {
        const c = bundle[f]
        if (c.type === 'chunk' && c.isEntry) visit(f)
      }
      const offline = built.filter((f) => bundle[f].type === 'asset' || needed.has(f))
      // share.jpg is only for link previews in other apps.
      const pub = listFiles('public').filter((f) => !relative('.', f).startsWith('.') && f !== 'share.jpg')
      const files = [...new Set(['./', 'index.html', ...offline, ...pub])].sort()
      const hash = createHash('sha256')
      for (const f of built) {
        const item = bundle[f]
        hash.update(f).update(item.type === 'chunk' ? item.code : item.source)
      }
      for (const f of pub) hash.update(f).update(readFileSync(join('public', f)))
      const template = readFileSync('scripts/sw-template.js', 'utf8')
      hash.update(template)
      const source = template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/** The start page asks for the fonts of its first words at once, instead of after the style sheet: no jump from another font. */
function preloadFonts(): Plugin {
  const wanted = /(phudu-latin-(500|800)|be-vietnam-pro-latin-(400|700))-normal.*\.woff2$/
  return {
    name: 'cota-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, ctx) =>
        Object.keys(ctx.bundle ?? {})
          .filter((f) => wanted.test(f))
          .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `./${f}` }, injectTo: 'head' as const })),
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), preloadFonts(), serviceWorker()],
})
