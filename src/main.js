import { ocean } from './ocean.js'
import { loadBrain } from './brain.js'
const $ = (id) => document.getElementById(id)
const { cos, sin, hypot, min, max, PI } = Math
const water = $('water'),
  chart = $('map'),
  ctx = chart.getContext('2d')
const feeds = ['left', 'right'].map((id) => $(id).getContext('2d'))
const img = feeds[0].createImageData(256, 256)
function feedsFrom(bytes) {
  feeds.forEach((context, k) => {
    for (let i = 0; i < 65536; i++) {
      const n = i * 4
      img.data[n] = img.data[n + 1] = img.data[n + 2] = bytes[i + k * 65536]
      img.data[n + 3] = 255
    }
    context.putImageData(img, 0, 0)
    if ($('stereo').open)
      $('zoom' + k)
        .getContext('2d')
        .putImageData(img, 0, 0)
  })
}
const presets = { follow: [-2.36, 0.17, 0.53], side: [-1.56, 0.07, 0.46], top: [PI, 1.46, 2.5] }
let view,
  side = false,
  paused = false,
  pose,
  frame,
  trail,
  t = 0,
  distance = 0,
  contacts = 0,
  lastHit = -10
let seed = 42,
  scene,
  brain,
  revision = 0,
  busy = false,
  dirty = true,
  one = false,
  initial = true
function selectView(name) {
  const [angle, tilt, dist] = presets[name]
  view = { angle, tilt, dist }
  for (const b of document.querySelectorAll('[data-view]'))
    b.setAttribute('aria-pressed', name === b.dataset.view)
  dirty = true
}
function drawMap() {
  const w = chart.clientWidth,
    h = chart.clientHeight
  if (!w || !h) return
  if (chart.width !== w * 2 || chart.height !== h * 2) {
    chart.width = w * 2
    chart.height = h * 2
  }
  ctx.setTransform(2, 0, 0, 2, w, h)
  ctx.clearRect(-w / 2, -h / 2, w, h)
  const scale = min(w / 10, h / (side ? 5 : 9))
  ctx.strokeStyle = '#163242'
  ctx.lineWidth = 0.75
  ctx.beginPath()
  for (let i = -12; i <= 12; i++) {
    const x = scale * (i - (side ? 0 : pose.x % 1)),
      y = scale * (i + ((side ? pose.y : pose.z) % 1))
    ctx.moveTo(x, -h / 2)
    ctx.lineTo(x, h / 2)
    ctx.moveTo(-w / 2, y)
    ctx.lineTo(w / 2, y)
  }
  ctx.stroke()
  const heading = side ? PI / 2 - pose.pitch : pose.yaw
  ctx.save()
  ctx.rotate(heading)
  const cone = ctx.createLinearGradient(0, 0, 0, -scale * 4)
  cone.addColorStop(0, '#55ebcf38')
  cone.addColorStop(1, '#55ebcf00')
  ctx.fillStyle = cone
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, 4.6 * scale, -2.31, -0.83)
  ctx.fill()
  ctx.restore()
  if (frame) {
    const { map } = frame,
      base = side ? 16384 : 0
    const ox = side ? 0 : pose.x / 0.125 - Math.floor(pose.x / 0.125)
    const height = (side ? pose.y : pose.z) / 0.125,
      oy = height - Math.floor(height)
    for (let i = 0; i < 16384; i++) {
      const val = map[base + i]
      if (!val) continue
      const x = ((i & 127) - 63.5 - ox) * 0.125 * scale
      const y = -((i >> 7) - 63.5 - oy) * 0.125 * scale
      if (Math.abs(x) > w / 2 || Math.abs(y) > h / 2) continue
      ctx.fillStyle = val > 0 ? (val > 1.65 ? '#ffdc9b' : val > 0.6 ? '#ffad61' : '#955c38') : '#287590'
      const r = val > 0 ? max(1.7, scale * 0.074) : max(0.95, scale * 0.04)
      ctx.fillRect(x - r / 2, y - r / 2, r, r)
    }
  }
  ctx.beginPath()
  for (const p of trail) {
    const x =
      (side ? (p.x - pose.x) * sin(pose.yaw) + (p.z - pose.z) * cos(pose.yaw) : p.x - pose.x) * scale
    ctx.lineTo(x, -(side ? p.y - pose.y : p.z - pose.z) * scale)
  }
  ctx.strokeStyle = '#80b7ff'
  ctx.lineWidth = 1.8
  ctx.stroke()
  ctx.rotate(side ? PI / 2 - pose.pitch : pose.yaw)
  ctx.fillStyle = '#6de6c6'
  ctx.strokeStyle = '#091521'
  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.lineTo(7, 7)
  ctx.lineTo(0, 4)
  ctx.lineTo(-7, 7)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  $('cells').value = (frame?.n || 0).toLocaleString() + ' cells'
}
function pause(value) {
  paused = value
  document.body.classList.toggle('paused', value)
  $('toggle').setAttribute('aria-label', value ? 'Play' : 'Pause')
  $('toggle')
    .querySelector('use')
    .setAttribute('href', value ? '#play' : '#pause')
  $('state').textContent = value ? 'Paused' : 'Live'
}
function reset(newSeed) {
  revision++
  if (newSeed) seed = (seed % 999) + 1
  scene.generate(seed)
  $('seed').value = String(seed).padStart(3, '0')
  t = distance = contacts = 0
  lastHit = -10
  pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, yawRate: 0 }
  trail = []
  frame = null
  initial = dirty = true
  one = false
  pause(paused)
}
function integrate(f) {
  const p = pose
  p.yawRate = f.yawRate
  p.yaw += f.yawRate * 0.05
  p.pitch += f.pitchRate * 0.05
  const x = p.x,
    y = p.y,
    z = p.z,
    r = f.speed * 0.05
  p.x += r * cos(p.pitch) * sin(p.yaw)
  p.z += r * cos(p.pitch) * cos(p.yaw)
  p.y += r * sin(p.pitch)
  // Physical contact is evaluated only after the action. No geometry reaches inference.
  for (const b of scene.obstacles) {
    if (Math.abs(p.x - b.x) > b.r + 0.16 || Math.abs(p.z - b.z) > b.d + 0.16) continue
    for (const tip of [-0.095, 0.095]) {
      const dx = p.x + tip * sin(p.yaw) - b.x,
        dy = p.y + tip * sin(p.pitch) - b.y,
        dz = p.z + tip * cos(p.yaw) - b.z
      const m = hypot(dx / (b.r + 0.055), dy / (b.h + 0.055), dz / (b.d + 0.055))
      if (m < 1 && m > 0) {
        const correction = 1 / m - 1
        p.x += dx * correction
        p.y += dy * correction
        p.z += dz * correction
        if (t - lastHit > 4) contacts++
        lastHit = t
      }
    }
  }
  distance += hypot(p.x - x, p.y - y, p.z - z)
  t++
}
function stats() {
  $('time').value = [Math.floor(t / 1200), Math.floor(t / 20) % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':')
  $('speed').value = Math.abs(frame.speed).toFixed(2)
  $('distance').value = distance.toFixed(1)
  $('contacts').textContent = contacts
}
async function step() {
  const id = revision
  busy = true
  if (initial) {
    brain.reset()
    initial = false
  } else if (frame) integrate(frame)
  scene.capture(pose, brain.eyes, t * 0.05)
  const f = await brain.decide(pose)
  if (id === revision) {
    frame = f
    trail.push({ ...pose })
    if (trail.length > 500) trail.shift()
    feedsFrom(brain.eyes)
    stats()
    drawMap()
    dirty = true
    $('loading').hidden = true
  }
  busy = false
}
function fail(e) {
  console.error(e)
  $('loading').hidden = false
  $('loading').textContent = 'Reef unavailable. ' + e.message
  paused = true
  busy = true
}
let due = 0
function cycle(now) {
  if (!busy && !document.hidden && (initial || one || (!paused && now >= due))) {
    one = false
    due = now + 50
    step().catch(fail)
  }
  if (dirty) {
    scene.draw(pose, t * 0.05, view)
    dirty = false
  }
  requestAnimationFrame(cycle)
}
async function start() {
  selectView('follow')
  ;[scene, brain] = await Promise.all([ocean(water), loadBrain()])
  reset(false)
  $('enlarge').onclick = () => {
    feeds.forEach((source, i) =>
      $('zoom' + i)
        .getContext('2d')
        .drawImage(source.canvas, 0, 0),
    )
    $('stereo').showModal()
  }
  $('close').onclick = () => $('stereo').close()
  $('views').onclick = (e) => {
    if (e.target.dataset.view) selectView(e.target.dataset.view)
  }
  $('projection').onclick = (e) => {
    if (!e.target.dataset.layer) return
    side = e.target.dataset.layer === 'side'
    for (const b of document.querySelectorAll('[data-layer]'))
      b.setAttribute('aria-pressed', b === e.target)
    drawMap()
  }
  $('toggle').onclick = () => pause(!paused)
  $('next').onclick = () => {
    pause(true)
    one = true
  }
  $('reset').onclick = () => reset(false)
  $('new').onclick = () => reset(true)
  $('fullscreen').onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.querySelector('.stage').requestFullscreen()
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && (e.target.tagName !== 'BUTTON' || $('stereo').open)) {
      e.preventDefault()
      pause(!paused)
    }
    if (e.key === '.') $('next').click()
    if (e.key.toLowerCase() === 'r') reset(false)
  })
  new ResizeObserver(() => {
    dirty = true
    drawMap()
  }).observe(water)
  water.onpointerdown = (e) => water.setPointerCapture(e.pointerId)
  water.onpointermove = (e) => {
    if (!water.hasPointerCapture(e.pointerId)) return
    selectOrbit(e.movementX * 0.008, e.movementY * 0.008)
  }
  function selectOrbit(dx, dy) {
    view.angle -= dx
    view.tilt = max(-1.2, min(1.53, view.tilt + dy))
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', false)
    dirty = true
  }
  water.onwheel = (e) => {
    e.preventDefault()
    view.dist = max(0.28, min(4.2, view.dist * Math.exp(0.001 * e.deltaY)))
    dirty = true
  }
  if (location.search.includes('check'))
    window.check = () => ({
      t,
      seed,
      pose,
      contacts,
      distance,
      n: frame?.n,
      matches: frame?.matches,
      turn: frame?.turn,
      blocked: frame?.blocked,
      paused,
    })
  requestAnimationFrame(cycle)
}
start().catch(fail)
