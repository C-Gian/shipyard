import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  preload: {
    build: {
      // A sandboxed preload must be a single CommonJS file.
      rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } }
    }
  },
  renderer: {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': resolve('src/renderer/src') } },
    build: {
      // Nothing inlined, so the content security policy never needs `data:`.
      assetsInlineLimit: 0,
      // electron-vite leaves it off; a smaller file opens sooner.
      minify: true,
      modulePreload: false
    }
  }
})
