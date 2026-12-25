// The spot as bubbles that collide and never overlap, made the way d3's "Collide force" example is
// made (our own code, no library). Bubbles are pulled weakly to the middle; one node, the power
// centre, pushes every bubble away (a many-body charge) and bubbles collide with each other and with
// it. Where the pull and the push meet there is a ring, and when the power centre is off the middle
// the ring bunches into a crescent on the far side. The power centre is a finger when one is down,
// else it wanders on its own, the way the mood says. The box is 100 by 100, as the SpotFace; a
// full screen is a wider box (100 on its short side) with no edges: bubbles may fly off the screen.
//
// As in d3, forces work on velocities and are scaled by alpha, the heat of the simulation: it
// settles toward alphaTarget, and a new mood heats it up again.

export const MOODS = ["nominal", "working", "asleep", "resolved", "anomaly", "incident"]

// charge: how hard the power centre pushes (1 is the ring at full size; less is a smaller ring);
// alpha: the heat it settles at (a calm ring moves slowly, a busy one fast); wander: how far the power
// centre strays from the middle; speed: how fast; jitter: how unsteadily.
export const FORM = {
  nominal:  { charge: 1,    alpha: 0.12, wander: 15, speed: 0.22, jitter: 0 },
  working:  { charge: 1,    alpha: 0.30, wander: 24, speed: 0.60, jitter: 0 },
  asleep:   { charge: 0.35, alpha: 0.03, wander: 0,  speed: 0,    jitter: 0 },
  resolved: { charge: 1.1,  alpha: 0.20, wander: 10, speed: 0.15, jitter: 0 },
  anomaly:  { charge: 1.1,  alpha: 0.18, wander: 16, speed: 0.28, jitter: 0.15 }, // amber: uneasy but slow; a fast one is uncomfortable to look at
  incident: { charge: 2.4,  alpha: 0.40, wander: 0,  speed: 0,    jitter: 0 },
}

// d3's numbers for this example, in the box: the pull to the middle, the velocity lost each tick,
// the room between bubbles, the rounds of collision, how fast the heat settles; charge: the push of
// the power centre at full size (sets the ring's radius).
export const TUNE = { pull: 0.01, decay: 0.1, gap: 0.3, rounds: 4, alphaDecay: 0.0228, charge: 15 }
const TICK = 1 / 60

export function rng(seed) {
  let s = seed >>> 0 || 1
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

// n bubbles of different sizes (about 130 make a ring two or three bubbles thick), starting in a
// spiral like d3's. Fewer bubbles are drawn bigger, so the ring weighs the same.
export function makeBubbles(n = 130, seed = 7, W = 100, H = 100, free = false) {
  const rand = rng(seed)
  const scale = 2 * Math.sqrt(130 / n)
  const nodes = []
  for (let i = 0; i < n; i++) {
    const r = (0.5 + rand() * 1.5) * scale
    const rad = 1.45 * Math.sqrt(0.5 + i), a = i * Math.PI * (3 - Math.sqrt(5))
    nodes.push({ i, r, x: W / 2 + rad * Math.cos(a), y: H / 2 + rad * Math.sin(a), vx: 0, vy: 0 })
  }
  // the power centre is a node of its own; each wanders its own way, so no two rings are alike
  const centre = { r: 1.6 * scale, x: W / 2, y: H / 2, p: [0, 1, 2, 3].map(() => rand() * 6.28) }
  // W, H: the box (the middle is its middle); free: no edges, so bubbles may fly out of it (the pull to the
  // middle brings them back), as in d3's example; touches: fingers down, {x, y} in the box; voice: 0..1,
  // how loudly the spot is being talked with
  const w = { seed, nodes, centre, W, H, free, t: 0, acc: 0, alpha: 1, mood: "nominal", touches: [], voice: 0 }
  wander(w)
  settle(w, 6)
  return w
}

// Where the power centre is when nobody is touching: strolling round the middle.
function wander(w) {
  const f = FORM[w.mood] || FORM.nominal
  const c = w.centre
  const t = w.t * f.speed * 2 * Math.PI, p = c.p
  const A = f.wander * (1 + 0.6 * w.voice)
  const j = f.jitter * 0.5 * Math.sin(w.t * 9 + p[0])
  c.x = w.W / 2 + A * (0.7 * Math.sin(t + p[0]) + 0.3 * Math.sin(2.3 * t + p[1]) + j)
  c.y = w.H / 2 + A * (0.7 * Math.cos(0.8 * t + p[2]) + 0.3 * Math.sin(1.9 * t + p[3]) - j)
}

// The power centres now: the fingers if any are down, else the one that wanders.
export function powerPoints(w) {
  return w.touches.length ? w.touches.map(t => ({ x: t.x, y: t.y })) : [{ x: w.centre.x, y: w.centre.y }]
}

// Change the mood: the heat comes up again so the bubbles flow into the new form.
export function setMood(w, mood) {
  if (mood === w.mood) return
  w.mood = mood
  w.alpha = Math.max(w.alpha, 0.5)
}

// A tap: the bubbles near (x, y) are thrown outward, the nearest hardest (velocity per tick).
export function burst(w, x, y, force = 2.2) {
  for (const b of w.nodes) {
    const dx = b.x - x, dy = b.y - y
    const d = Math.hypot(dx, dy) || 1e-3
    const k = force * Math.exp(-d / 26) / (0.6 + b.r * 0.4)
    b.vx += (dx / d) * k; b.vy += (dy / d) * k
  }
}

// Whether every bubble is wholly off the screen (the box), for the play game. Needs a full screen box with no edges.
export function allOut(w) {
  return w.nodes.every(b => b.x + b.r < 0 || b.x - b.r > w.W || b.y + b.r < 0 || b.y - b.r > w.H)
}

// What the spot's face does while it is talked with: the voice session's state says the mood and
// how loudly it moves. (A call that is not told its state keeps the calm mood.)
export function callLook(agent, mood) {
  const trouble = mood === "anomaly" || mood === "incident"
  switch (agent) {
    case "speaking": return { mood: trouble ? mood : "resolved", voice: 0.8 }
    case "thinking": return { mood: trouble ? mood : "working", voice: 0.35 }
    case "listening": return { mood: trouble ? mood : "nominal", voice: 0.2 }
    default: return { mood: mood === "working" ? mood : "nominal", voice: 0 }
  }
}

// d3's collide force: each pair is tested at where the bubbles will be next tick (position + velocity),
// and an overlap changes their velocities, the small one giving way more. Fixed nodes (the power
// centres) are in the way too but do not move.
export function collide(nodes, fixed = [], strength = 1, rounds = TUNE.rounds, gap = TUNE.gap) {
  const all = fixed.length ? nodes.concat(fixed) : nodes
  const nFree = nodes.length
  for (let it = 0; it < rounds; it++) {
    for (let a = 0; a < nFree; a++) {
      const p = nodes[a]
      const px = p.x + p.vx, py = p.y + p.vy
      for (let b = a + 1; b < all.length; b++) {
        const q = all[b]
        const qf = b >= nFree
        let x = px - (q.x + (qf ? 0 : q.vx)), y = py - (q.y + (qf ? 0 : q.vy))
        const min = p.r + q.r + 2 * gap
        let l = x * x + y * y
        if (l >= min * min) continue
        if (x === 0) { x = 1e-3 * (a - b || 1); l += x * x }
        if (y === 0) { y = 1e-3; l += y * y }
        l = Math.sqrt(l)
        const k = (min - l) / l * strength
        const share = qf ? 1 : (q.r * q.r) / (p.r * p.r + q.r * q.r)
        p.vx += x * k * share; p.vy += y * k * share
        if (!qf) { q.vx -= x * k * (1 - share); q.vy -= y * k * (1 - share) }
      }
    }
  }
}

// One tick, as d3 does it: the heat settles, the forces change the velocities, then the bubbles move.
function tick(w) {
  const f = FORM[w.mood] || FORM.nominal
  const touching = w.touches.length > 0
  w.alpha += ((touching ? 0.4 : f.alpha) - w.alpha) * TUNE.alphaDecay
  if (!touching) wander(w)
  const sources = touching ? w.touches : [w.centre]
  const charge = TUNE.charge * f.charge * (1 + 0.6 * w.voice * Math.sin(w.t * 7))
  const a = w.alpha
  for (const b of w.nodes) {
    // the pull to the middle
    b.vx += (w.W / 2 - b.x) * TUNE.pull * a
    b.vy += (w.H / 2 - b.y) * TUNE.pull * a
    // the power centres push every bubble away (d3's many-body force: strength / distance)
    for (const s of sources) {
      const dx = b.x - s.x, dy = b.y - s.y
      let l = dx * dx + dy * dy
      if (l < 1) l = Math.sqrt(l)
      if (l === 0) continue
      b.vx += dx * charge * a / l; b.vy += dy * charge * a / l
    }
  }
  const fixed = sources.map(s => ({ x: s.x, y: s.y, r: w.centre.r, vx: 0, vy: 0 }))
  collide(w.nodes, fixed)
  for (const b of w.nodes) {
    b.vx *= 1 - TUNE.decay; b.vy *= 1 - TUNE.decay
    b.x += b.vx; b.y += b.vy
    // the box's edges: a bubble that crossed one is put back, and stops going out
    if (w.free) continue
    if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = 0 } else if (b.x > w.W - b.r) { b.x = w.W - b.r; if (b.vx > 0) b.vx = 0 }
    if (b.y < b.r) { b.y = b.r; if (b.vy < 0) b.vy = 0 } else if (b.y > w.H - b.r) { b.y = w.H - b.r; if (b.vy > 0) b.vy = 0 }
  }
  w.t += TICK
}

// Advance dt seconds, in ticks of a sixtieth (a long frame is cut short).
export function step(w, dt) {
  w.acc += Math.min(dt, 0.1)
  let n = 0
  while (w.acc >= TICK && n < 6) { tick(w); w.acc -= TICK; n++ }
  if (n === 6) w.acc = 0
}

// Run until still (for the first frame and for tests).
export function settle(w, seconds = 2) {
  for (let t = 0; t < seconds; t += TICK) tick(w)
}

// How good a moment of the moving ring is to keep as its still picture: whole, with some weight of bubbles on every side (the
// thin side is not bare), a little bunched to one side as the live ring is, and its hole round the middle, where the eyes are.
// Higher is better.
function frameScore(w) {
  const n = w.nodes, cx = w.W / 2, cy = w.H / 2, SEC = 16
  const area = new Array(SEC).fill(0)
  const angles = []
  for (const b of n) {
    const a = Math.atan2(b.y - cy, b.x - cx)
    angles.push(a)
    area[Math.floor(((a + Math.PI) / (2 * Math.PI)) * SEC) % SEC] += b.r * b.r
  }
  angles.sort((p, q) => p - q)
  let gap = 0
  for (let i = 0; i < angles.length; i++) gap = Math.max(gap, (angles[(i + 1) % angles.length] - angles[i] + 2 * Math.PI) % (2 * Math.PI))
  const mx = n.reduce((a, b) => a + b.x, 0) / n.length - cx, my = n.reduce((a, b) => a + b.y, 0) / n.length - cy
  // the hole: how near the middle the bubbles' inner edge is, on every side (the eyes sit in it)
  const near = Math.min(...n.map(b => Math.hypot(b.x - cx, b.y - cy) - b.r))
  const evenness = Math.min(...area) / Math.max(...area)
  return 60 * evenness - overlap(n) * 30 - gap * (180 / Math.PI) * 0.5 - Math.abs(Math.hypot(mx, my) - 3) * 3 - Math.max(0, 14 - near) * 2
}

const STILL = new Map() // the frame kept for a ring: bubbles, seed and mood say which

// A ring that stands still, for a spot whose motion is turned off: a frame of the moving ring itself, not a drawn one. The
// ring runs for a few seconds as it would live (its power centre strolling the way the mood says) and the moment that makes
// the best picture is kept: whole, and bunched a little to one side. Fixed ticks make it the same frame every time for the
// same bubbles, and it is kept, so the next avatar of the same spot costs nothing.
export function calm(w, seconds = 6) {
  const key = [w.nodes.length, w.seed, w.W, w.H].join("|")
  let best = STILL.get(key)
  if (!best) {
    w.touches = []
    // One shape for every mood, so a spot is the same avatar wherever it is drawn and in whatever state (its colour and eyes
    // say the state): the shape its ring takes in the unease mood, which is calm and whole. Trouble would press it into the
    // corners of the box.
    const mood = w.mood
    w.mood = "anomaly"
    let top = -Infinity
    for (let i = 1; i <= Math.round(seconds * 60); i++) {
      tick(w)
      if (i % 10 !== 0) continue
      const score = frameScore(w)
      if (score > top) { top = score; best = w.nodes.map(b => [b.x, b.y]) }
    }
    w.mood = mood
    STILL.set(key, best)
    if (STILL.size > 200) STILL.delete(STILL.keys().next().value)
  }
  w.nodes.forEach((b, i) => { b.x = best[i][0]; b.y = best[i][1]; b.vx = b.vy = 0 })
}

// The largest overlap between two bubbles, in box units (0 when none touch).
export function overlap(nodes) {
  let worst = 0
  for (let a = 0; a < nodes.length; a++)
    for (let b = a + 1; b < nodes.length; b++) {
      const p = nodes[a], q = nodes[b]
      worst = Math.max(worst, p.r + q.r - Math.hypot(q.x - p.x, q.y - p.y))
    }
  return Math.max(0, worst)
}
