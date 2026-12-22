import { defineConfig } from 'vite'

// link previews need a full address; Vercel provides the public one at build time
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
const absolutePreview = {
  name: 'absolute-preview-image',
  transformIndexHtml: (html) => (host ? html.replace('content="./img/og.jpg"', `content="https://${host}/img/og.jpg"`) : html),
}

export default defineConfig({ base: './', build: { target: 'es2022' }, plugins: [absolutePreview] })
