import { defineConfig } from 'vite'
import { sitePlugin } from './tools/site.js'

export default defineConfig({
  build: { target: 'es2022', rollupOptions: { input: ['index.html', 'trabajos.html', 'privacidad.html', 'terminos.html', '404.html'] } },
  plugins: [sitePlugin],
})
