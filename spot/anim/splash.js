// The splash: the spot arrives. The bubbles start on one side of the screen, large as if close, and zoom out
// toward the middle in a spiral of a round and a half, one after another. They settle into the ring, and
// the eyes open while the last of them arrive and blink once.
//
// Everything here is a pure function of the time, so the splash can be replayed, scrubbed and tested.
// At `end` the world is the ordinary ring (model/bubbles.js) and carries on with its own physics.

import { makeBubbles } from "./bubbles.js"

// The colours of the arrival. plain: the ring's own colour all the way; glow: the bubbles start cyan and
// warm into it; rainbow: each starts in a colour of its own and all fade into it as they land.
export const LOOKS = ["plain", "glow", "rainbow"]
const PALETTE = ["#22d3ee", "#60a5fa", "#a78bfa", "#f472b6", "#34d399", "#bef264"]
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export function mixHex(a, b, t) {
  const x = rgb(a), y = rgb(b)
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * clamp(t)).toString(16).padStart(2, "0")).join("")
}
// The colour of a disc (d.i its bubble, d.p how far along its way, 0..1) when the ring's colour is ink.
export function tint(look, d, ink) {
  const e = Math.pow(clamp(d.p), 2.2)
  if (look === "glow") return mixHex("#22d3ee", ink, e)
  if (look === "rainbow") return mixHex(PALETTE[d.i % PALETTE.length], ink, e)
  return ink
}

export const SIDES = ["left", "bottom", "right"]   // the screen edge the bubbles come in from; the app uses "right"
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const outCubic = x => 1 - Math.pow(1 - clamp(x), 3)

// The times, in seconds. The eyes wake while the last bubbles are still settling, and the ring's own motion takes over at the
// very moment the last look ends: no still moment between the eyes, the motion and the screen after.
export const EYES = 1
// After `end` the ring slides to the o of the word spot (morph), and the word holds a moment (hold).
export const TIMES = { fly: 3.8, stagger: 1.4, eyes: 4.2, end: 5.2, morph: 1, hold: 1.4 }

// The eyes, from the moment they open (t seconds in): they open from a line, rest, blink once, and are then the
// ordinary eyes the ring keeps. open: 0..1 how far they are open.
export function eyesAt(t) {
  if (t < 0) return { a: 0, mood: "nominal", open: 0, look: null }
  if (t < 0.3) return { a: t / 0.3, mood: "nominal", open: t / 0.3, look: null }
  if (t < 0.65 || t >= 0.85) return { a: 1, mood: "nominal", open: 1, look: null }
  return { a: 1, mood: "nominal", open: 1 - 0.9 * Math.sin(Math.PI * (t - 0.65) / 0.2), look: null }   // the one blink
}

// A starting point just off one side of the screen (vw, vh: the screen in box units), spread along that side.
function origin(side, cx, cy, vw, vh, u) {
  const spread = (u - 0.5) * 0.7, off = 12 + u * 14
  if (side === "bottom") return { x: cx + spread * vw, y: cy + vh / 2 + off }
  if (side === "right") return { x: cx + vw / 2 + off, y: cy + spread * vh }
  return { x: cx - vw / 2 - off, y: cy + spread * vh }
}

// One traveller on its spiral: from `from` to `to` as p goes 0 to 1, turning `rounds` times about (cx, cy).
function spiral(from, to, p, cx, cy, rounds) {
  const e = outCubic(p)
  const x = from.x + (to.x - from.x) * e - cx, y = from.y + (to.y - from.y) * e - cy
  const a = rounds * 2 * Math.PI * (1 - e)
  const c = Math.cos(a), s = Math.sin(a)
  return { x: cx + x * c - y * s, y: cy + x * s + y * c }
}

// The splash for a ring of n bubbles; side: where the bubbles come from.
// viewW, viewH: the screen in box units (the box is 100 by 100 in the middle of it).
export function makeSplash({ n = 130, seed = 7, side = "left", W = 100, H = 100, rounds = 1.5, viewW = 176, viewH = 176 } = {}) {
  const w = makeBubbles(n, seed, W, H)
  const cx = W / 2, cy = H / 2
  const target = w.nodes.map(b => ({ x: b.x, y: b.y }))
  const rand = (() => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } })()
  const T = TIMES
  // the ring's outer radius (all but its few loose bubbles), which says how big the o of spot is
  const reach = target.map((t, i) => Math.hypot(t.x - cx, t.y - cy) + w.nodes[i].r).sort((a, b) => a - b)
  const outer = reach[Math.floor(reach.length * 0.95)]
  const s = { w, W, H, cx, cy, rounds, side, T, target, outer }
  s.bubbles = w.nodes.map((b, i) => ({ i, r: b.r, from: origin(side, cx, cy, viewW, viewH, rand()), delay: rand() * T.stagger }))
  return s
}

// What is on the screen at time t: discs (the bubbles) and the eyes (eyesAt).
// done is true once the ring is the world's own and the caller should step its physics.
export function frame(s, t) {
  const T = s.T, out = { discs: [], eyes: t >= T.end ? { a: 1, mood: "nominal", open: 1, look: null } : eyesAt(t - T.eyes), done: t >= T.end, word: clamp((t - T.end) / T.morph), over: t >= T.end + T.morph + T.hold }
  if (out.done) { out.discs = s.w.nodes.map((b, i) => ({ x: b.x, y: b.y, r: b.r, a: 1, i, p: 1 })); return out }
  for (const b of s.bubbles) {
    if (t < b.delay) continue
    const p = clamp((t - b.delay) / T.fly)
    const q = spiral(b.from, s.target[b.i], p, s.cx, s.cy, s.rounds)
    out.discs.push({ x: q.x, y: q.y, r: b.r * (1 + 2.2 * (1 - outCubic(p))), a: clamp(p * 6), i: b.i, p })
  }
  return out
}
