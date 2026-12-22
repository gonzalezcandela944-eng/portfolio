// The site sets no cookies: this only informs about the terms and the privacy policy.
// Change VERSION when either text changes, so everybody sees the notice again.
const KEY = 'aviso-legal', VERSION = '2026-12-21'
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }

if (read() !== VERSION) {
  const el = document.createElement('aside')
  el.className = 'notice off'
  el.setAttribute('aria-label', 'Aviso de privacidad')
  el.innerHTML = '<p>Este sitio no usa cookies ni rastreadores. Al seguir navegando aceptás los <a href="/terminos">términos</a> y la <a href="/privacidad">política de privacidad</a>.</p><button type="button">Aceptar</button>'
  el.querySelector('button').onclick = () => {
    try { localStorage.setItem(KEY, VERSION) } catch { /* storage blocked: it will show again next time */ }
    el.classList.add('off'); el.inert = true
    setTimeout(() => el.remove(), 700)
  }
  // after the hero has settled, so it never competes with the first load
  setTimeout(() => {
    el.inert = !!document.querySelector('#menu.open')
    document.body.append(el)
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('off')))
  }, 2500)
}
