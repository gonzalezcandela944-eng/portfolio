import gsap from 'gsap'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { createStage } from './stage.js'
import { works } from './works.js'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const lite = matchMedia('(max-width: 800px), (pointer: coarse)').matches
const root = document.documentElement
history.scrollRestoration = 'manual'

/* works grid */
const grid = $('#w-grid')
for (const w of works) {
  const b = document.createElement('button')
  b.className = 'work'
  b.dataset.open = w.id
  b.style.cssText = `--x:${w.x}%;--y:${w.y}vw;--w:${w.w}%;--r:${1 / w.r}`
  b.innerHTML = `<img class="gl-img" loading="lazy" src="./${w.cover}" alt="" data-depth="${(w.x % 3) * 0.5}"><span><b>${w.title}</b><i>${w.kind}</i></span>`
  grid.append(b)
}

const lenis = reduced ? null : new Lenis({ lerp: 0.1 })
const goTo = (el) => (lenis ? lenis.scrollTo(el, { immediate: true, force: true }) : el.scrollIntoView())

/* optional interface sound, off by default */
let audio = null
const tick = (freq = 620) => {
  if (!audio) return
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq / 2, t + 0.07)
  g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.1)
}
$('#sound').onclick = (e) => {
  if (audio) { audio.close(); audio = null } else { audio = new AudioContext(); tick(880) }
  e.currentTarget.setAttribute('aria-pressed', !!audio)
}
$$('a,button').forEach((el) => el.addEventListener('pointerenter', () => tick()))

/* menu */
const menu = $('#menu'), menuBtn = $('#menu-btn')
const setPhoto = (id) => $$('.m-photo img').forEach((i) => i.classList.toggle('on', i.dataset.for === id))
let current = 'inicio'
// the menu photos stay out of the first load
const loadMenu = () => $$('.m-photo img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src') })
function toggleMenu(open) {
  loadMenu()
  menu.classList.toggle('open', open)
  menu.inert = !open
  menuBtn.setAttribute('aria-expanded', open)
  $('span', menuBtn).textContent = open ? 'Cerrar' : 'Menú'
  $('main').inert = open
  setPhoto(current)
  if (open) header.classList.remove('away')
  open ? lenis?.stop() : lenis?.start()
}
menuBtn.onclick = () => toggleMenu(!menu.classList.contains('open'))
$$('.m-list li').forEach((li, i) => {
  li.style.setProperty('--i', i)
  const id = $('a', li).hash.slice(1)
  for (const ev of ['pointerenter', 'focusin']) li.addEventListener(ev, () => setPhoto(id))
})
addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('open')) { toggleMenu(false); menuBtn.focus() } })
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault()
  const el = $(a.hash), open = menu.classList.contains('open')
  if (open || reduced) { goTo(el); toggleMenu(false) } else lenis.scrollTo(el, { duration: 1.6 })
  history.replaceState(null, '', a.hash)
}))

/* project dialog */
const dialog = $('#project')
function openProject(id) {
  const w = works.find((x) => x.id === id)
  $('.p-body').innerHTML = `<h2 id="p-title">${w.title}</h2><p class="p-kind">${w.kind}</p><div class="p-text">${w.text.map((t) => `<p>${t}</p>`).join('')}</div><div class="p-media">${
    w.videos.map((v) => `<video src="./video/${v}.mp4" poster="./video/${v}.webp" controls playsinline preload="none"></video>`).join('')}${
    w.images.map((i) => `<img src="./img/${i}.webp" alt="${w.title}" loading="lazy">`).join('')}</div>`
  dialog.showModal(); dialog.scrollTop = 0
  lenis?.stop()
}
dialog.setAttribute('data-lenis-prevent', '')
$('.close').onclick = () => dialog.close()
// the event arrives late: ignore it when another project is already open
dialog.addEventListener('close', () => { if (dialog.open) return; $('.p-body').innerHTML = ''; lenis?.start() })
dialog.addEventListener('play', (e) => $$('video', dialog).forEach((v) => v !== e.target && v.pause()), true)
$$('[data-open]').forEach((b) => (b.onclick = () => openProject(b.dataset.open)))

/* play inline videos only while visible */
const vio = new IntersectionObserver((es) => es.forEach(({ target, isIntersecting }) => (isIntersecting && !reduced ? target.play().catch(() => {}) : target.pause())))
$$('main video').forEach((v) => vio.observe(v))
const pio = new IntersectionObserver((es) => es.forEach(({ target, isIntersecting }) => {
  if (!isIntersecting) return
  pio.unobserve(target)
  target.poster = target.dataset.poster
}), { rootMargin: '150% 0px' })
$$('main video[data-poster]').forEach((v) => pio.observe(v))

/* rolling counters */
const nio = new IntersectionObserver((es) => es.forEach(({ target, isIntersecting }) => {
  if (!isIntersecting) return
  nio.unobserve(target)
  $$('.d', target).forEach((d, i) => { const b = $('b', d); b.style.transitionDelay = `${i * 0.12}s`; b.style.transform = `translateY(${-(10 + +d.dataset.d)}em)` })
}), { threshold: 0.6 })
$$('.n').forEach((n) => nio.observe(n))

/* scroll-linked state */
const hero = $('.hero'), statement = $('.statement'), words = $$('.statement span'), sections = $$('section[id]'), header = $('header'), contact = $('.contact')
let lastY = 0
function onScroll() {
  const H = innerHeight, y = scrollY
  if (Math.abs(y - lastY) > 6) { header.classList.toggle('away', y > lastY && y > H * 0.5); lastY = y }
  hero.classList.toggle('moving', y > 40)
  const s = statement.getBoundingClientRect(), c = contact.getBoundingClientRect()
  const heroEnd = !reduced && root.classList.contains('gl') && -hero.getBoundingClientRect().top > (hero.offsetHeight - H) * 0.8
  header.classList.toggle('on-dark', !menu.classList.contains('open') && ((s.top < 30 || heroEnd) && s.bottom > 30 || c.top < 30))
  statement.classList.toggle('in', s.top < 4)
  // the page background is all that shows behind the iPhone's floating bar
  root.classList.toggle('dark', heroEnd && s.bottom > H + 90 || c.top < 30)
  if (!reduced && s.top < H && s.bottom > 0) {
    const p = (-s.top / (s.height - H)) * 1.25
    words.forEach((w, i) => (w.style.opacity = 0.2 + 0.8 * Math.min(1, Math.max(0, p * words.length - i))))
  }
  let n = 0
  sections.forEach((el, i) => { if (el.getBoundingClientRect().top < H * 0.5) n = i })
  current = sections[n].id
  $('#count').textContent = `0${n + 1} / 0${sections.length}`
}
addEventListener('scroll', onScroll, { passive: true })
menuBtn.addEventListener('click', onScroll)
onScroll()

/* stage */
let stage = null
if (!reduced) {
  try {
    stage = await createStage($('#gl'), { hero, lite, photo: $('.portrait') })
    const before = statement.offsetTop
    root.classList.add('gl')
    // late WebGL shortens the page above the statement: keep a reader who is already past it in place
    if (scrollY > before - innerHeight) scrollBy(0, statement.offsetTop - before)
    stage.reveal()
    for (const img of $$('.gl-img')) {
      const w = works.find((x) => x.id === img.closest('.work')?.dataset.open)
      stage.addPlane(img, { loop: w?.loop }).catch(() => {})
    }
  } catch (err) { console.warn('WebGL unavailable, using static layout', err); root.classList.remove('gl') }
}

root.classList.remove('wait')
setTimeout(loadMenu, 4000)

/* hovered project: giant title in, everything else fades */
const worksEl = $('.works'), title = $('#w-title')
let leaving
$$('.work').forEach((el) => {
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return
    clearTimeout(leaving)
    worksEl.classList.add('hov')
    $$('.work').forEach((x) => x.classList.toggle('on', x === el))
    title.innerHTML = [...$('b', el).textContent].map((c) => (c === ' ' ? ' ' : `<span><b>${c}</b></span>`)).join('')
    title.style.fontSize = ''
    const range = document.createRange(); range.selectNodeContents(title)
    const tw = range.getBoundingClientRect().width
    if (tw > innerWidth * 0.94) title.style.fontSize = `${(parseFloat(getComputedStyle(title).fontSize) * innerWidth * 0.94) / tw}px`
    if (!reduced) gsap.fromTo($$('b', title), { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: 'expo.out', stagger: 0.018 })
    stage?.fade(el)
  })
  el.addEventListener('pointerleave', () => { leaving = setTimeout(() => { worksEl.classList.remove('hov'); title.innerHTML = ''; stage?.fade(null) }, 60) })
})

gsap.ticker.lagSmoothing(0)
gsap.ticker.add((t, dt) => {
  lenis?.raf(t * 1000)
  stage?.frame(t, Math.min(dt / 1000, 0.05), lenis?.velocity || 0)
})
if (location.hash && $(location.hash)) goTo($(location.hash))
