/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * يولّد sw.js مع قائمة كل ملفات النسخة النهائية، فيعمل التطبيق بلا إنترنت
 * من أول زيارة. أي تغيير في الملفات يغيّر الإصدار فيُحذف المخزن القديم.
 */
function serviceWorker(): Plugin {
  return {
    name: 'hidemsg-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const publicFiles = ['favicon.svg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']
      const precache = ['./', ...[...files, ...publicFiles].map((f) => './' + f)]
      const template = readFileSync('pwa/sw.js', 'utf8')
      const hash = createHash('sha256').update(template)
      for (const f of files) {
        const item = bundle[f]
        hash.update(f).update(item.type === 'chunk' ? item.code : item.source)
      }
      const source = template
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// base نسبي حتى يعمل التطبيق من أي مسار (GitHub Pages، مجلد فرعي، ...)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: { environment: 'node' },
})
