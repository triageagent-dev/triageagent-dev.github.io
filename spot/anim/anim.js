// The lime spot on the landing page: the app's splash (ui mobile/components/Splash.js) ends in the spot itself,
// which then plays as in the app's game (SpotPlay.js): the cursor or a finger is the power centre, a click or a
// tap throws the bubbles, the eyes follow. bubbles.js and splash.js are copies of ui mobile/model/; the drawing
// is copied from Splash.js and SpotBubbles.js. It runs only while on screen; reduced motion gets a still spot.
import { makeSplash, frame, tint } from "./splash.js"
import { step, burst } from "./bubbles.js"

const LIME = "#bef264"

// Two eyes in the middle, in the ring's colour: they blink, glance aside when working, close when asleep.
function eyes(g, mood, t, k, look = null) {
  g.lineWidth = 3.2 * k; g.lineCap = "round"
  if (mood === "asleep") {
    g.beginPath(); g.moveTo(32 * k, 53 * k); g.quadraticCurveTo(38 * k, 61 * k, 44 * k, 53 * k)
    g.moveTo(56 * k, 53 * k); g.quadraticCurveTo(62 * k, 61 * k, 68 * k, 53 * k); g.stroke(); return
  }
  if (mood === "resolved") {
    g.beginPath(); g.moveTo(32 * k, 56 * k); g.quadraticCurveTo(38 * k, 49 * k, 44 * k, 56 * k)
    g.moveTo(56 * k, 56 * k); g.quadraticCurveTo(62 * k, 49 * k, 68 * k, 56 * k); g.stroke(); return
  }
  const wide = mood === "anomaly" ? 1.25 : 1
  const blink = mood === "nominal" ? Math.max(0.08, 1 - 0.92 * Math.max(0, 1 - Math.abs(((t % 5.5) - 5.2) / 0.25))) : 1
  // they look at a finger on the ring, else glance aside when working
  const dx = look ? look.x : mood === "working" ? 4 + 2 * Math.sin(t * 0.9) : 0, dy = look ? look.y : mood === "working" ? 2 : 0
  for (const [x, y] of [[38, 54], [59, 50]]) {
    g.beginPath()
    g.ellipse((x + dx) * k, (y + dy) * k, 6.4 * k, 10 * wide * blink * k, -0.28, 0, 2 * Math.PI)
    g.fill()
  }
}

// One frame of the splash on a canvas g: k canvas pixels to a box unit, (ox, oy) where the box starts.
function drawFrame(g, s, f, k, ox, oy, look = "plain", ink = "#e8e8e0") {
  g.save()
  g.translate(ox, oy)
  for (const d of f.discs) { g.fillStyle = tint(look, d, ink); g.globalAlpha = d.a; g.beginPath(); g.arc(d.x * k, d.y * k, Math.max(0.01, d.r) * k, 0, 2 * Math.PI); g.fill() }
  g.globalAlpha = 1
  if (f.eyes.a > 0) {
    // the eyes open from a line and blink once (model/splash.js eyesAt)
    g.save()
    g.fillStyle = g.strokeStyle = ink
    g.globalAlpha = f.eyes.a
    if (f.eyes.open < 1) { g.translate(50 * k, 54 * k); g.scale(1, 0.12 + 0.88 * f.eyes.open); g.translate(-50 * k, -54 * k) }
    eyes(g, f.eyes.mood, s.w.t, k, f.eyes.look)
    g.restore()
  }
  g.restore()
}

// The bubbles and the eyes of a ring on a canvas g, k canvas pixels to a box unit; small: smaller eyes.
function drawSpot(g, w, ink, k, { small = false, look = null } = {}) {
  g.globalAlpha = ink.alpha
  g.fillStyle = g.strokeStyle = ink.hex
  for (const b of w.nodes) { g.beginPath(); g.arc(b.x * k, b.y * k, b.r * k, 0, 2 * Math.PI); g.fill() }
  // the eyes are drawn for a box of 100, in the middle of the box the ring is in
  g.save()
  g.translate((w.W / 2 - 50) * k, (w.H / 2 - 50) * k)
  if (small) { g.translate(50 * k, 52 * k); g.scale(0.7, 0.7); g.translate(-50 * k, -52 * k) }
  eyes(g, w.mood, w.t, k, look)
  g.restore()
  g.globalAlpha = 1
}

const cv = document.getElementById("spot-anim")
if (cv) {
  const g = cv.getContext("2d")
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  let s, k, raf = 0, t = 0, last = 0, seen = false, width = 0, playing = false
  let finger = null, down = null, eye = { x: 0, y: 0 }
  const reset = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    width = cv.clientWidth
    cv.width = Math.round(width * dpr); cv.height = Math.round(cv.clientHeight * dpr)
    k = Math.min(cv.width, cv.height) / 130
    s = makeSplash({ seed: 7, side: "right", viewW: cv.width / k, viewH: cv.height / k })
    t = 0; playing = false
  }
  // the ring's box becomes the whole canvas, with no edges, as in the game
  const play = () => {
    const w = s.w, W = cv.width / k, H = cv.height / k
    for (const b of w.nodes) { b.x += (W - w.W) / 2; b.y += (H - w.H) / 2 }
    w.W = W; w.H = H; w.free = true
    playing = true
  }
  // a pointer's place in the ring's box
  const at = e => { const r = cv.getBoundingClientRect(), u = r.width / (cv.width / k); return { x: (e.clientX - r.left) / u, y: (e.clientY - r.top) / u } }
  const paint = dt => {
    g.clearRect(0, 0, cv.width, cv.height)
    if (!playing) {
      const f = frame(s, t)
      if (!f.done) { drawFrame(g, s, f, k, cv.width / 2 - 50 * k, cv.height / 2 - 50 * k, "rainbow", LIME); return }
      play()
    }
    const w = s.w
    w.touches = finger ? [finger] : []
    const want = finger ? { x: Math.max(-5, Math.min(5, (finger.x - w.W / 2) / 8)), y: Math.max(-4, Math.min(4, (finger.y - w.H / 2 - 2) / 10)) } : { x: 0, y: 0 }
    eye = { x: eye.x + (want.x - eye.x) * 0.2, y: eye.y + (want.y - eye.y) * 0.2 }
    if (!still) step(w, dt)
    drawSpot(g, w, { hex: LIME, alpha: 1 }, k, { look: finger ? eye : null })
  }
  const draw = ms => {
    raf = 0
    const dt = last ? (ms - last) / 1000 : 0
    last = ms
    t += dt
    paint(Math.min(0.05, dt))
    go()
  }
  const go = () => { if (!raf && seen && !still && !document.hidden) raf = requestAnimationFrame(draw) }
  const wake = () => { last = 0; go() }
  const start = () => { reset(); if (still) t = s.T.end; paint(0); wake() }
  start()
  new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (seen) wake() }, { threshold: 0.35 }).observe(cv)
  document.addEventListener("visibilitychange", wake)
  cv.addEventListener("pointerdown", e => { finger = at(e); down = { ...finger, t: Date.now() } })
  cv.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || down) finger = at(e) })
  cv.addEventListener("pointerup", e => {
    const p = at(e)
    if (playing && down && Date.now() - down.t < 260 && Math.hypot(p.x - down.x, p.y - down.y) < 6) burst(s.w, p.x, p.y)
    down = null
    if (e.pointerType !== "mouse") finger = null
  })
  for (const n of ["pointerleave", "pointercancel"]) cv.addEventListener(n, () => { finger = null; down = null })
  addEventListener("resize", () => { if (cv.clientWidth !== width) start() })
}
