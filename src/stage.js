import * as THREE from 'three'
import gsap from 'gsap'

const DIST = 1200
const INK = new THREE.Color().setHex(0x0b0a0a, THREE.LinearSRGBColorSpace)
const loader = new THREE.TextureLoader()
const clamp = THREE.MathUtils.clamp
// reuse the image the page already downloads; lazy ones resolve when the reader gets near them
const fromImg = async (img) => {
  if (!img.naturalWidth) await new Promise((ok, no) => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', no, { once: true }) })
  await img.decode()
  const t = new THREE.Texture(img)
  t.colorSpace = THREE.NoColorSpace
  t.needsUpdate = true
  return t
}
const load = (url) => loader.loadAsync(url).then((t) => { t.colorSpace = THREE.NoColorSpace; return t })

/** Fixed WebGL stage. World units are CSS pixels, so meshes line up with DOM rects at z = 0. */
export async function createStage(canvas, { hero, lite, photo }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 6000)
  camera.position.z = DIST
  let W = 1, H = 1
  // stacked two-row name, only on upright phones; must match the portrait media query in style.css
  const tall = () => W < 801 && matchMedia('(orientation:portrait)').matches
  const mouse = new THREE.Vector2(), eased = new THREE.Vector2(), push = new THREE.Vector2()
  const shared = { uTime: { value: 0 }, uVel: { value: 0 }, uMouse: { value: new THREE.Vector2(1e5, 1e5) }, uPush: { value: push } }

  /* ---------- portrait ---------- */
  const [face, depth] = await Promise.all([fromImg(photo), load('./img/portrait-depth.jpg')])
  face.premultiplyAlpha = true
  face.generateMipmaps = true
  face.minFilter = THREE.LinearMipmapLinearFilter
  const portrait = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, premultipliedAlpha: true,
    uniforms: { uFace: { value: face }, uDepth: { value: depth }, uLook: { value: new THREE.Vector2() }, uBlur: { value: 0 }, uIn: { value: 0 }, uEdge: { value: new THREE.Vector2(-2, -1) } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uFace,uDepth;uniform vec2 uLook;uniform float uBlur,uIn;uniform vec2 uEdge;varying vec2 vUv;
      void main(){float d=texture2D(uDepth,vUv).r;vec2 uv=vUv-uLook*(d-.35)*.045;
      d=texture2D(uDepth,uv).r;uv=vUv-uLook*(d-.35)*.045;
      vec4 c=texture2D(uFace,uv);
      // golden-angle disc over the mip chain: a mip on its own shows its texel grid on the outline
      if(uBlur>.02){vec2 r=(exp2(uBlur)-1.)*.8/vec2(textureSize(uFace,0));float lod=max(uBlur-1.6,0.);c=vec4(0.);
        for(int i=0;i<24;i++){float k=float(i)+.5,t=k*2.39996;c+=texture2D(uFace,uv+vec2(cos(t),sin(t))*sqrt(k/24.)*r,lod);}c/=24.;}
      float light=1.+dot(uLook,vec2(vUv.x-.5,vUv.y-.5))*.35;
      gl_FragColor=vec4(c.rgb*light,c.a)*uIn*smoothstep(uEdge.x,uEdge.y,gl_FragCoord.y);}`,
  }))
  portrait.renderOrder = 1
  scene.add(portrait)

  /* ---------- name: one subdivided quad per letter, sampled from a glyph atlas ---------- */
  await document.fonts.load('800 200px "Inter Tight Variable"', 'candelgoz')
  const S = lite ? 1 : 2, CELL = 512 * S, EM = 400 * S, letters = [...'candelagonzalez']
  const atlas = document.createElement('canvas')
  atlas.width = CELL * 4; atlas.height = CELL * 4
  const g = atlas.getContext('2d')
  g.font = `800 ${EM}px "Inter Tight Variable"`
  g.textBaseline = 'alphabetic'
  const widths = letters.map((c) => g.measureText(c).width / EM)
  // draw only the soft shadow: a wide alpha ramp keeps the 50% contour smooth at extreme zoom
  g.shadowColor = '#000'; g.shadowBlur = 2.5 * S; g.shadowOffsetX = 1e4
  letters.forEach((c, i) => g.fillText(c, -1e4 + (i % 4) * CELL + (CELL - widths[i] * EM) / 2, Math.floor(i / 4) * CELL + 390 * S))
  const tex = new THREE.CanvasTexture(atlas)
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const nameGroup = new THREE.Group()
  const intro = { value: 0 }
  // the name turns light wherever it crosses the portrait, so it stays readable on dark clothes
  const flip = { box: { value: new THREE.Vector4(0, 0, 1, 1) }, amount: { value: 0 } }
  const nameMat = (alpha) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false,
    uniforms: { ...shared, uMap: { value: tex }, uIntro: intro, uAlpha: { value: alpha }, uLiquid: { value: 1 }, uColor: { value: INK }, uFace: { value: face }, uDepth: { value: depth }, uLook: portrait.material.uniforms.uLook, uBox: flip.box, uFlip: flip.amount },
    vertexShader: `uniform float uTime,uVel,uLiquid;uniform vec2 uMouse,uPush;attribute float aI;attribute vec2 aCell;varying vec2 vUv,vW;varying float vI;varying vec2 vCell;
      void main(){vUv=uv;vI=aI;vCell=aCell;vec4 w=modelMatrix*vec4(position,1.);
      float m=exp(-dot(w.xy-uMouse,w.xy-uMouse)/26000.);
      w.xy+=(uPush*m*1.5+vec2(sin(w.y*.03+uTime*1.6),cos(w.x*.022+uTime*1.3))*m*7.)*uLiquid;
      w.y+=sin(w.x*.006+uTime*2.)*uVel*26.*uLiquid;vW=w.xy;
      gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D uMap,uFace,uDepth;uniform float uIntro,uAlpha,uFlip;uniform vec2 uLook;uniform vec4 uBox;uniform vec3 uColor;varying vec2 vUv,vCell,vW;varying float vI;
      void main(){float t=clamp(uIntro*2.2-vI*.08,0.,1.);t=1.-pow(1.-t,4.);
      vec2 p=vUv;p.y+=(1.-t)*.95;p.x+=(1.-t)*(p.y-.5)*.12;
      vec2 q=clamp(p,0.,1.);vec2 s=vec2((vCell.x+q.x)/4.,1.-(vCell.y+1.-q.y)/4.);
      float a=texture2D(uMap,s).a;a=clamp((a-.5)/max(fwidth(a),1e-4)+.5,0.,1.);
      if(p.y>.999)a=0.;
      vec2 f=(vW-uBox.xy)/uBox.zw+.5;f-=uLook*(texture2D(uDepth,f).r-.35)*.045;
      vec2 b=step(vec2(0.),f)*step(f,vec2(1.));float body=texture2D(uFace,f).a*b.x*b.y;
      // ink returns as a wipe from the top: fading through grey would vanish against the skin
      float edge=uFlip*1.02;body*=1.-smoothstep(edge-.004,edge+.004,f.y);
      gl_FragColor=vec4(mix(uColor,vec3(.945,.945,.937),body),a*uAlpha);}`,
  })
  let nameGeo, pivot = new THREE.Vector2(), maxZoom = 60
  function layoutName() {
    nameGeo?.dispose()
    const rows = tall() ? [[0, 7], [7, 15]] : [[0, 15]]
    const track = -0.055
    const rowWidth = ([a, b]) => widths.slice(a, b).reduce((s, w) => s + w + track, -track)
    const size = (W * (tall() ? 0.93 : 0.9)) / Math.max(...rows.map(rowWidth))
    const N = 10, pos = [], uv = [], ai = [], cell = [], idx = []
    rows.forEach((row, r) => {
      let x = -rowWidth(row) / 2
      const y = ((rows.length - 1) / 2 - r) * 0.8
      for (let i = row[0]; i < row[1]; i++) {
        const cx = x + widths[i] / 2, half = CELL / EM / 2, base = pos.length / 3
        // baseline sits at 390/512 from the cell top; centre the x-height on the row
        const cy = y + (390 / 512 - 0.5) * (CELL / EM) - 0.27
        if (i === 5) { pivot.set(cx * size, (y + 0.1) * size); maxZoom = Math.max(W / (0.16 * size), H / (0.55 * size)) * 1.5 }
        for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
          pos.push((cx + (k / N - 0.5) * 2 * half) * size, (cy + (j / N - 0.5) * 2 * half) * size, 0)
          uv.push(k / N, j / N); ai.push(i); cell.push(i % 4, Math.floor(i / 4))
          if (j < N && k < N) { const o = base + j * (N + 1) + k; idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1) }
        }
        x += widths[i] + track
      }
    })
    nameGeo = new THREE.BufferGeometry()
    nameGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    nameGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    nameGeo.setAttribute('aI', new THREE.Float32BufferAttribute(ai, 1))
    nameGeo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 2))
    nameGeo.setIndex(idx)
    echoes.forEach((m) => { m.geometry = nameGeo })
  }
  // last mesh is the solid name; the others trail behind it while it moves
  const echoes = (lite ? [0.16, 1] : [0.1, 0.14, 0.2, 1]).map((a, i, all) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), nameMat(a))
    m.frustumCulled = false
    m.renderOrder = 2 + i
    m.userData = { p: 0, lag: i === all.length - 1 ? 1 : 0.1 + i * 0.07, alpha: a, solid: i === all.length - 1 }
    nameGroup.add(m)
    return m
  })
  scene.add(nameGroup)

  /* ---------- DOM-bound photo planes ---------- */
  const planes = []
  const planeGeo = new THREE.PlaneGeometry(1, 1, 24, 24)
  async function addPlane(img, { loop } = {}) {
    const t = await fromImg(img)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false,
      uniforms: { uTime: shared.uTime, uVel: shared.uVel, uMap: { value: t }, uVid: { value: t }, uUseVid: { value: 0 }, uHover: { value: 0 }, uFade: { value: 1 }, uShow: { value: 0 },
        uAt: { value: new THREE.Vector2(0.5, 0.5) }, uBox: { value: 1 }, uTexR: { value: img.naturalWidth / img.naturalHeight }, uVidR: { value: 9 / 16 }, uH: { value: 1 } },
      vertexShader: `uniform float uTime,uVel,uHover,uH;uniform vec2 uAt;varying vec2 vUv;
        void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);float y=w.y/uH;
        w.z-=uVel*(y*y*4.)*420.;w.z+=sin(uv.x*3.1416)*uVel*70.;
        float d=distance(uv,uAt);w.z+=sin(d*13.-uTime*5.)*exp(-d*3.2)*26.*uHover;
        gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uMap,uVid;uniform float uUseVid,uHover,uFade,uShow,uBox,uTexR,uVidR,uTime;uniform vec2 uAt;varying vec2 vUv;
        vec2 cover(vec2 u,float r){vec2 s=r>uBox?vec2(uBox/r,1.):vec2(1.,r/uBox);return (u-.5)*s+.5;}
        void main(){vec2 u=(vUv-.5)*(1.-.06*uHover-.16*(1.-uShow))+.5;float d=distance(vUv,uAt);
        u+=normalize(vUv-uAt+1e-4)*sin(d*13.-uTime*5.)*exp(-d*3.2)*.008*uHover;
        vec3 c=mix(texture2D(uMap,cover(u,uTexR)).rgb,texture2D(uVid,cover(u,uVidR)).rgb,uUseVid);
        vec3 g=vec3(dot(c,vec3(.299,.587,.114)));g=(g-.5)*1.08+.5;
        float wipe=step(1.-uShow,vUv.y+1e-4);
        gl_FragColor=vec4(mix(g,c,uHover),uFade*wipe);}`,
    })
    const mesh = new THREE.Mesh(planeGeo, mat)
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    const plane = { img, mesh, u: mat.uniforms, depth: +(img.dataset.depth || 0), shown: false, tilt: new THREE.Vector2() }
    const host = img.closest('.work') || img
    host.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return
      gsap.to(plane.u.uHover, { value: 1, duration: 0.7, ease: 'expo.out', overwrite: true })
      if (loop) playLoop(plane, loop)
    })
    host.addEventListener('pointermove', (e) => {
      const r = img.getBoundingClientRect()
      plane.u.uAt.value.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height)
    })
    host.addEventListener('pointerleave', () => {
      gsap.to(plane.u.uHover, { value: 0, duration: 0.8, ease: 'expo.out', overwrite: true })
      gsap.to(plane.u.uUseVid, { value: 0, duration: 0.4, overwrite: true })
      plane.video?.pause()
      plane.wants = false
    })
    planes.push(plane)
    img.classList.add('ready')
    return plane
  }
  function playLoop(plane, loop) {
    plane.wants = true
    if (!plane.video) {
      plane.video = Object.assign(document.createElement('video'), { src: `./loop/${loop}.mp4`, muted: true, loop: true, playsInline: true })
      plane.u.uVid.value = new THREE.VideoTexture(plane.video)
      plane.u.uVid.value.colorSpace = THREE.NoColorSpace
    }
    plane.video.play().then(() => plane.wants && gsap.to(plane.u.uUseVid, { value: 1, duration: 0.4, overwrite: true })).catch(() => {})
  }

  /* ---------- frame ---------- */
  const ios = CSS.supports('-webkit-touch-callout', 'none')
  let bar = 0
  function resize() {
    const w = document.documentElement.clientWidth, h = canvas.clientHeight
    // iOS clips fixed layers at its floating bar, so the portrait dissolves there instead of ending in a hard line
    if (ios) {
      bar = w === W ? Math.max(bar, h - innerHeight) : h - innerHeight
      portrait.material.uniforms.uEdge.value.set(bar, bar + 110).multiplyScalar(renderer.getPixelRatio())
    }
    if (w === W && h === H) return
    W = w; H = h
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / DIST))
    camera.updateProjectionMatrix()
    const ph = H * (tall() ? 0.74 : 0.9), pw = (ph * photo.naturalWidth) / photo.naturalHeight
    portrait.userData = { w: pw, h: ph }
    layoutName()
  }
  addEventListener('resize', resize)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    const x = e.clientX - W / 2, y = H / 2 - e.clientY
    if (shared.uMouse.value.x < 9e4) push.add(new THREE.Vector2(x - shared.uMouse.value.x, y - shared.uMouse.value.y).multiplyScalar(0.35)).clampLength(0, 60)
    shared.uMouse.value.set(x, y)
    mouse.set((x / W) * 2, (y / H) * 2)
  }, { passive: true })

  let wasDrawn = true
  function frame(time, dt, velocity) {
    const k = (r) => 1 - Math.pow(1 - r, dt * 60)
    shared.uTime.value = time
    shared.uVel.value += (clamp(velocity / 60, -1, 1) - shared.uVel.value) * k(0.12)
    push.multiplyScalar(1 - k(0.08))
    eased.lerp(mouse, k(0.06))
    const box = hero.getBoundingClientRect()
    const heroOn = box.bottom > -H
    let any = heroOn
    portrait.visible = nameGroup.visible = heroOn
    if (heroOn) {
      const p = clamp(-box.top / Math.max(box.height - H, 1), 0, 1)
      const { w, h } = portrait.userData
      const s = 1 + p * 0.25
      portrait.scale.set(w * s, h * s, 1)
      portrait.position.set(eased.x * -10, -H / 2 + (h * s) / 2 - 12 + (1 - portrait.material.uniforms.uIn.value) * -50, 0)
      portrait.rotation.y = eased.x * 0.05
      portrait.material.uniforms.uLook.value.copy(eased)
      portrait.material.uniforms.uBlur.value = p * 7
      flip.box.value.set(portrait.position.x, portrait.position.y, w * s, h * s)
      flip.amount.value = portrait.material.uniforms.uIn.value * (1 - THREE.MathUtils.smoothstep(p, 0.05, 0.4))
      const baseY = tall() ? -H * 0.18 : -H * 0.11
      for (const m of echoes) {
        const d = m.userData
        d.p += (p - d.p) * (d.solid ? 1 : k(d.lag))
        const z = Math.exp(Math.pow(clamp(d.p / 0.92, 0, 1), 1.25) * Math.log(maxZoom))
        const c = 1 - Math.pow(1 - clamp(d.p / 0.6, 0, 1), 2)
        m.scale.setScalar(z)
        // keep the stem of the "l" as the zoom centre while it drifts to mid-screen
        m.position.set(pivot.x * (1 - c) - pivot.x * z + eased.x * 6 * (1 - c), (baseY + pivot.y) * (1 - c) - pivot.y * z, 0)
        m.material.uniforms.uLiquid.value = Math.max(0, 1 - d.p * 3)
        m.visible = d.solid || Math.abs(p - d.p) > 0.002
        if (!d.solid) m.material.uniforms.uAlpha.value = d.alpha * clamp(Math.abs(p - d.p) * 30, 0, 1)
      }
    }
    for (const pl of planes) {
      const r = pl.img.getBoundingClientRect()
      const on = r.bottom > -200 && r.top < H + 200 && r.width > 0
      pl.mesh.visible = on
      if (!on) continue
      any = true
      if (!pl.shown && r.top < H * 0.92) { pl.shown = true; gsap.to(pl.u.uShow, { value: 1, duration: 1.3, ease: 'expo.out' }) }
      const hv = pl.u.uHover.value
      pl.mesh.scale.set(r.width, r.height, 1)
      pl.mesh.position.set(r.left + r.width / 2 - W / 2 + eased.x * pl.depth * -14, H / 2 - r.top - r.height / 2 + eased.y * pl.depth * -10, hv * 40)
      pl.mesh.rotation.set((pl.u.uAt.value.y - 0.5) * -0.22 * hv, (pl.u.uAt.value.x - 0.5) * 0.28 * hv, 0)
      pl.mesh.renderOrder = hv > 0.01 ? 10 : 5
      pl.u.uBox.value = r.width / r.height
      pl.u.uH.value = H
    }
    if (any || wasDrawn) renderer.render(scene, camera)
    wasDrawn = any
  }
  resize()
  return { frame, addPlane, planes, reveal() { gsap.to(portrait.material.uniforms.uIn, { value: 1, duration: 1.4, ease: 'power3.out' }); gsap.to(intro, { value: 1, duration: 2, delay: 0.25, ease: 'none' }) },
    fade(active) { for (const p of planes) if (p.img.closest('.work')) gsap.to(p.u.uFade, { value: !active || p.img.closest('.work') === active ? 1 : 0.13, duration: 0.5, overwrite: true }) } }
}
