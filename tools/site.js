// Build step: everything search engines and AI assistants read is generated here from
// index.html and src/works.js, so editing those two files keeps it up to date.
import { readFileSync } from 'node:fs'
import { works } from '../src/works.js'

// the one place to change if the site gets its own domain
export const SITE = 'https://candelagonzalez.vercel.app'
const NAME = 'Candela Gonzalez'
const ROLE = 'Creadora UGC y estratega de contenido'
const ABOUT = 'Licenciada en Letras, creadora UGC y estratega de contenido en Rosario, Argentina.'
const EMAIL = 'gonzalezcandela944@gmail.com'
const LINKS = { WhatsApp: 'https://wa.me/5493412266041', Formulario: 'https://forms.gle/uqkftxHwb97DbEkZA', Instagram: 'https://www.instagram.com/bycandeg', TikTok: 'https://www.tiktok.com/@bycandeg' }
const PAGES = { '/index.html': '/', '/trabajos.html': '/trabajos', '/privacidad.html': '/privacidad', '/terminos.html': '/terminos' }

const esc = (s) => s.replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const plain = (s) => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const between = (html, from, to) => html.split(from)[1]?.split(to)[0] ?? ''

// facts already written on the home page; a missing block is skipped, never a failed build
function facts() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const cards = between(html, 'id="servicios"', '</section>')
  const brands = [...between(html, 'id="resultados"', 'class="quotes"').matchAll(/alt="([^"]+)"/g)].map((m) => plain(m[1]))
  return {
    description: plain(between(html, '<meta name="description" content="', '"')),
    bio: [...between(html, 'class="bio"', '</section>').matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => plain(m[1])),
    services: [...cards.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => ({ name: plain(m[1]), text: plain(m[2]) })),
    brands: [...new Set(brands)],
  }
}

const gridHtml = () => works.map((w) => `<button class="work" data-open="${w.id}" style="--x:${w.x}%;--y:${w.y}vw;--w:${w.w}%;--r:${1 / w.r}"><img class="gl-img" loading="lazy" src="./${w.cover}" alt="" data-depth="${(w.x % 3) * 0.5}"><span><b>${w.title}</b> <i>${w.kind}</i></span></button>`).join('')

const listHtml = () => works.map((w, i) => `<section id="${w.id}"><div><h2>${w.title}</h2><p class="kind">${w.kind}</p></div><div>${w.text.map((t) => `<p>${t}</p>`).join('')}<img src="./${w.cover}" alt="${esc(`${w.title}: ${w.kind.toLowerCase()}`)}" style="aspect-ratio:${1 / w.r}"${i ? ' loading="lazy"' : ''}></div></section>`).join('\n')

function jsonLd(path) {
  const { services } = facts(), me = { '@id': `${SITE}/#candela` }, url = SITE + path
  const person = {
    '@type': 'Person', ...me, name: NAME, alternateName: 'bycandeg', jobTitle: ROLE, description: ABOUT, url: `${SITE}/`, image: `${SITE}/img/og.jpg`, email: EMAIL,
    address: { '@type': 'PostalAddress', addressLocality: 'Rosario', addressRegion: 'Santa Fe', addressCountry: 'AR' },
    knowsLanguage: 'es', knowsAbout: services.map((s) => s.name), sameAs: [LINKS.Instagram, LINKS.TikTok],
    makesOffer: services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, description: s.text, provider: me } })),
  }
  const site = { '@type': 'WebSite', '@id': `${SITE}/#sitio`, url: `${SITE}/`, name: NAME, inLanguage: 'es-AR', publisher: me }
  const crumbs = (name) => ({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Inicio', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name, item: url }] })
  if (path === '/') return [person, site, { '@type': 'ProfilePage', '@id': `${url}#pagina`, url, name: `${NAME}, ${ROLE.toLowerCase()}`, inLanguage: 'es-AR', isPartOf: { '@id': site['@id'] }, mainEntity: me }]
  if (path === '/trabajos') {
    const items = works.map((w, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'CreativeWork', name: w.title, genre: w.kind, description: w.text.join(' '), url: `${url}#${w.id}`, image: `${SITE}/${w.cover}`, creator: me } }))
    return [person, { '@type': 'CollectionPage', url, name: `Trabajos de ${NAME}`, inLanguage: 'es-AR', about: me, mainEntity: { '@type': 'ItemList', itemListElement: items } }, crumbs('Trabajos')]
  }
  return [crumbs(path === '/terminos' ? 'Términos y condiciones' : 'Política de privacidad')]
}

function llms() {
  const { description, bio, services, brands } = facts()
  const block = (title, lines) => (lines.length ? `## ${title}\n\n${lines.join('\n')}\n` : '')
  return [
    `# ${NAME}\n\n> ${description}\n`, bio.length ? `${bio.join('\n\n')}\n` : '',
    block('Servicios', services.map((s) => `- ${s.name}: ${s.text}`)),
    block('Trabajos', works.map((w) => `- [${w.title}](${SITE}/trabajos#${w.id}), ${w.kind}. ${w.text.join(' ')}`)),
    block('Marcas del portfolio', brands.length ? [`${brands.join(', ')}.`] : []),
    block('Contacto', [`- Correo: ${EMAIL}`, ...Object.entries(LINKS).map(([k, v]) => `- ${k}: ${v}`), '- Ubicación: Rosario, Santa Fe, Argentina']),
    block('Páginas', [`- [Inicio](${SITE}/)`, `- [Trabajos en detalle](${SITE}/trabajos)`, `- [Política de privacidad](${SITE}/privacidad)`, `- [Términos y condiciones](${SITE}/terminos)`]),
  ].filter(Boolean).join('\n')
}

const BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot']
const robots = () => `# Todos los buscadores y asistentes con IA pueden leer el sitio.\nUser-agent: *\nAllow: /\n\n${BOTS.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`
const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.values(PAGES).map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`

function head(html, path) {
  const meta = (property, content) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' })
  const link = (attrs) => ({ tag: 'link', attrs, injectTo: 'head' })
  const icons = [link({ rel: 'icon', href: '/favicon.ico', sizes: '32x32' }), link({ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }), link({ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }), link({ rel: 'manifest', href: '/site.webmanifest' })]
  if (!path) return icons
  const title = plain(between(html, '<title>', '</title>')), description = plain(between(html, '<meta name="description" content="', '"'))
  return [
    ...icons, link({ rel: 'canonical', href: SITE + path }),
    meta('og:type', path === '/' ? 'profile' : 'website'), meta('og:site_name', NAME), meta('og:locale', 'es_AR'), meta('og:url', SITE + path), meta('og:title', title), meta('og:description', description),
    meta('og:image', `${SITE}/img/og.jpg`), meta('og:image:width', '1200'), meta('og:image:height', '630'), meta('og:image:alt', `Portfolio de ${NAME}`),
    { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
    { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify({ '@context': 'https://schema.org', '@graph': jsonLd(path) }).replace(/</g, '\\u003c'), injectTo: 'head' },
  ]
}

export const sitePlugin = {
  name: 'candela-site',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, ctx) => ({ html: html.replace('<!--trabajos-grilla-->', gridHtml).replace('<!--trabajos-lista-->', listHtml), tags: head(html, PAGES[ctx.path]) }),
  },
  generateBundle() {
    for (const [fileName, source] of Object.entries({ 'robots.txt': robots(), 'sitemap.xml': sitemap(), 'llms.txt': llms() })) this.emitFile({ type: 'asset', fileName, source })
  },
}
