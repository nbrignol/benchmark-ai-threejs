import * as T from 'three'
import { time, dispose, V, PI } from './stone.js'
import { courtyard, frameMenu } from './castle.js'
import { tile, sites, obstacles, dungeon } from './dungeon.js'
import { ruby, seal, burst, ring } from './magic.js'
import { glow, sparks } from './fire.js'
import { startSound, chime, toggle } from './sound.js'

const $ = (s) => document.querySelector(s)
const canvas = $('#world')
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
const camera = new T.PerspectiveCamera(54, 1, 0.045, 70)
camera.rotation.order = 'YXZ'
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const floor = new T.Plane(V(0, 1, 0), 0),
  ray = new T.Raycaster()
const clamp = T.MathUtils.clamp
let scene,
  portrait,
  mode = 'menu',
  busy = false,
  age = 0,
  last = 0
let gems = [],
  count = 0,
  walk,
  drag,
  marker,
  yaw,
  pitch,
  victory,
  turn
const player = V()
const buttons = ['left', 'right'].map((side, i) => {
  const b = document.createElement('button')
  b.className = 'direction ' + side
  b.setAttribute('aria-label', 'Regarder vers une gemme à ' + (i ? 'droite' : 'gauche'))
  b.innerHTML = '<img src="ruby.svg" alt="">'
  b.onclick = () => {
    turn = b.angle
    pitch = -0.18
  }
  $('#hud').append(b)
  return b
})

function resize() {
  const aspect = innerWidth / innerHeight
  renderer.setPixelRatio(Math.min(2, devicePixelRatio, 1900 / Math.max(innerWidth, innerHeight)))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = aspect
  if (mode === 'menu') {
    if (portrait !== aspect <= 1 || !scene) {
      if (scene) dispose(scene)
      portrait = aspect <= 1
      scene = courtyard(renderer, portrait, aspect)
    }
    frameMenu(camera, aspect)
  } else {
    camera.fov = mode === 'win' ? 45 : clamp(82 - 12 * aspect, 58, 77)
    camera.updateProjectionMatrix()
  }
}
function change(next) {
  if (busy) return
  busy = true
  drag = walk = turn = null
  $('#fade').style.opacity = 1
  $('#fade').style.pointerEvents = 'auto'
  setTimeout(
    () => {
      dispose(scene)
      scene = null
      mode = next
      age = 0
      camera.position.set(0, 0, 0)
      camera.rotation.set(0, 0, 0)
      gems = []
      $('#menu').hidden = mode !== 'menu'
      $('#hud').hidden = mode !== 'play'
      $('#home').hidden = mode === 'menu'
      $('#win').hidden = mode !== 'win'
      if (mode === 'play') begin()
      if (mode === 'win') celebrate()
      resize()
      requestAnimationFrame(() => {
        $('#fade').style.opacity = 0
        $('#fade').style.pointerEvents = 'none'
        busy = false
      })
    },
    reduced ? 50 : 560,
  )
}
function begin() {
  scene = dungeon(renderer)
  count = 0
  victory = null
  $('#score').textContent = '0'
  $('#hint').style.opacity = 1
  if (matchMedia('(pointer:coarse)').matches)
    $('#hint').firstChild.textContent = 'Touchez une dalle pour avancer '
  yaw = 0
  pitch = -0.18
  player.set(0, 1.63, 5 * tile)
  camera.position.copy(player)
  marker = new T.Group()
  marker.add(ring(0.85, 0.026, 0xffcf76, 4), ring(0.17, 0.032, 0xffe6a3))
  marker.children[0].rotation.z = PI / 4
  marker.visible = false
  scene.add(marker)
  gems = sites.map(([x, z], i) => {
    const jewel = ruby(),
      circle = seal()
    const pos = V(x * tile, 1.05, z * tile)
    jewel.position.copy(pos)
    circle.position.copy(pos).y = 0.052
    scene.add(jewel, circle)
    return { jewel, circle, pos, light: scene.userData.gems[i] }
  })
}
function celebrate() {
  chime([392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98])
  scene = new T.Scene()
  scene.userData.targets = []
  scene.background = new T.Color(0x0b0b21)
  camera.position.z = 10
  gems = sites.map(() => {
    const jewel = ruby()
    scene.add(jewel)
    return jewel
  })
  const dust = sparks(412, 9, 13, [1, 0.67, 0.29], 36, 0.51)
  dust.position.set(0, -6, 0)
  scene.add(
    dust,
    glow(V(0, 0, -1), 17, [0.31, 0.21, 0.56], 0.86),
    glow(V(0, 0, -2), 9, [0.48, 0.045, 0.075], 0.62),
  )
}
function finale(t) {
  const k = Math.min(1, camera.aspect * 1.1)
  gems.forEach((g, i) => {
    const f = clamp((age - 0.11 * i) * 1.46, 0, 1),
      pop = 1 - (1 - f) ** 3
    g.position.set(
      (i - 1) * 1.77 * k * pop,
      0.08 + Math.sin(2 * t + i) * 0.086 + (1 - (i % 2)) * 0.15 - (1 - pop) * 2,
      0,
    )
    g.scale.setScalar(k * pop * (i === 1 ? 1.52 : 1.13))
    g.rotation.set(0.06 * Math.sin(t + i), t * 1.42 + i, (1 - i) * 0.18)
  })
}

// Intersect the complete segment with the solid footprints, including camera clearance.
function allowed(dest) {
  if (Math.abs(dest.x) > 5 * tile || Math.abs(dest.z) > 6 * tile) return false
  return !obstacles.some(([x, z, w, d]) => {
    let lo = 0,
      hi = 1
    for (const [axis, o, r] of [
      ['x', x, w],
      ['z', z, d],
    ]) {
      const offset = o * tile - player[axis],
        delta = dest[axis] - player[axis]
      if (Math.abs(delta) < 0.00001) {
        if (Math.abs(offset) > r * tile) return false
      } else {
        const a = (offset - r * tile) / delta,
          b = (offset + r * tile) / delta
        lo = Math.max(lo, Math.min(a, b))
        hi = Math.min(hi, Math.max(a, b))
      }
    }
    return hi >= lo
  })
}
function pick(x, y) {
  ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
  let hit = V(),
    nearest = Infinity
  for (const g of gems) {
    if (g.taken) continue
    const p = g.jewel.position
    const d = p.distanceTo(camera.position)
    if (d < nearest && ray.ray.distanceToPoint(p) < Math.max(0.57, d * 0.045) && allowed(g.pos)) {
      nearest = d
      hit.copy(g.pos)
    }
  }
  if (nearest === Infinity) {
    if (!ray.ray.intersectPlane(floor, hit)) return null
    hit.x = Math.round(hit.x / tile) * tile
    hit.z = Math.round(hit.z / tile) * tile
  }
  hit.y = player.y
  return allowed(hit) ? hit : null
}
function showTarget(hit) {
  marker.visible = !!hit
  canvas.style.cursor = hit ? 'pointer' : 'grab'
  if (hit) marker.position.copy(hit).y = 0.047
}
function go(hit) {
  if (!hit || walk || victory) return
  showTarget(hit)
  const distance = player.distanceTo(hit)
  if (distance < 0.01) return
  walk = { from: player.clone(), to: hit, t: 0, duration: reduced ? 0.14 : 0.24 + distance / 5.65 }
  $('#hint').style.opacity = 0
}
function active() {
  return mode === 'play' && !busy && !victory
}
canvas.onpointerdown = (e) => {
  if (!active() || !e.isPrimary || e.button !== 0) return
  drag = { x: e.clientX, y: e.clientY, yaw, pitch, pan: false }
  turn = null
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!active() || !e.isPrimary) return
  if (!drag) {
    if (!walk && e.pointerType === 'mouse') showTarget(pick(e.clientX, e.clientY))
    return
  }
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (Math.hypot(dx, dy) > 6) drag.pan = true
  if (drag.pan) {
    yaw = drag.yaw + (dx * 3.6) / Math.max(500, innerWidth)
    pitch = clamp(drag.pitch + (dy * 2) / innerHeight, -1.23, 0.84)
    marker.visible = false
    canvas.style.cursor = 'grabbing'
    $('#hint').style.opacity = 0
  }
}
canvas.onpointerup = (e) => {
  if (!active() || !drag || !e.isPrimary) return
  if (!drag.pan) go(pick(e.clientX, e.clientY))
  drag = null
  canvas.style.cursor = 'grab'
}
canvas.onpointercancel = () => {
  drag = null
}
canvas.onpointerleave = () => {
  if (active() && !walk) marker.visible = false
}

function flyToCounter(g) {
  const icon = $('output img')
  const rect = icon.getBoundingClientRect()
  const src = g.jewel.position.clone().project(camera)
  const x = clamp(0.5 + 0.5 * src.x, 0.08, 0.92) * innerWidth - rect.width / 2
  const y = clamp(0.5 - 0.5 * src.y, 0.28, 0.84) * innerHeight - rect.height / 2
  const img = icon.cloneNode()
  img.className = 'reward'
  $('#hud').append(img)
  const animation = img.animate(
    [
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(.8)', opacity: 0 },
      {
        transform: 'translate(' + x * 0.94 + 'px,' + y * 0.62 + 'px) scale(2.2) rotate(25deg)',
        opacity: 1,
        offset: 0.32,
      },
      { transform: 'translate(' + rect.x + 'px,' + rect.y + 'px) scale(1)', opacity: 1 },
    ],
    { duration: 690, easing: 'cubic-bezier(.25,.55,.49,1)' },
  )
  animation.onfinish = () => img.remove()
}
function take(g) {
  g.taken = true
  g.start = age
  g.circle.visible = false
  g.explode = burst(scene, g.pos)
  g.light.set(50, 0, 0)
  $('#score').textContent = ++count
  if (!reduced) flyToCounter(g)
  const out = $('output')
  out.classList.remove('pulse')
  void out.offsetWidth
  out.classList.add('pulse')
  chime([523.25, 659.26, 783.99, 1046.5].map((f) => f * (1 + 0.12 * count)))
  if (count === 3) victory = age
}
function playFrame(dt, t) {
  if (age > 7) $('#hint').style.opacity = 0
  const prev = player.clone()
  let bob = 0
  if (walk) {
    walk.t = Math.min(1, walk.t + dt / walk.duration)
    const u = walk.t
    player.lerpVectors(walk.from, walk.to, u * u * (3 - 2 * u))
    if (!reduced) bob = Math.sin(walk.duration * u * 16) * 0.038 * Math.sin(u * PI)
    if (u >= 1) {
      walk = null
      marker.visible = false
    }
  }
  if (turn != null) {
    yaw = T.MathUtils.lerp(yaw, turn, reduced ? 1 : 1 - Math.exp(-dt * 9))
    if (Math.abs(turn - yaw) < 0.002) turn = null
  }
  camera.rotation.set(pitch, yaw, 0)
  camera.position.copy(player).y += bob
  const fovX = Math.atan(camera.aspect * Math.tan((camera.fov * PI) / 360))
  for (const b of buttons) b.hidden = true
  for (const [i, g] of gems.entries()) {
    if (!g.taken) {
      const foot = g.pos.clone()
      foot.y = player.y
      const closest =
        prev.distanceToSquared(player) < 1e-10
          ? player
          : new T.Line3(prev, player).closestPointToPoint(foot, true, V())
      if (foot.distanceTo(closest) < 0.86) take(g)
    }
    if (g.taken) {
      const u = Math.min((age - g.start) / 0.8, 1)
      if (!g.jewel.visible) continue
      g.explode(u)
      g.jewel.scale.setScalar((1 - u) ** 3)
      g.jewel.position.y = 1.08 + u * 1.3
      g.jewel.rotation.y += dt * 13
      g.jewel.visible = u < 1
      continue
    }
    const a = t * 1.44 + i
    g.jewel.rotation.set(0.09 * Math.sin(a), a, 0.09 * Math.cos(a))
    g.jewel.position.y = g.pos.y + 0.115 * Math.sin(t * 2.6 + i)
    g.circle.rotation.y = -a * 0.46
    g.light.copy(g.jewel.position)
    const diff = Math.atan2(player.x - g.pos.x, player.z - g.pos.z) - yaw
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
    if (Math.abs(angle) > fovX + 0.016) {
      const b = buttons[angle > 0 ? 0 : 1]
      if (b.hidden || Math.abs(b.angle - yaw) > Math.abs(angle)) {
        b.hidden = false
        b.angle = yaw + angle
      }
    }
  }
  if (victory && age - victory > 1 && !walk) change('win')
}

$('#sound').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', String(toggle()))
$('#home').onclick = () => change('menu')
$('#play').onclick = $('#again').onclick = () => {
  startSound()
  chime([261.63, 392, 523.25])
  change('play')
}
window.addEventListener('resize', resize)
resize()
$('#menu').hidden = false
$('#fade').style.opacity = 0
renderer.setAnimationLoop((ms) => {
  const dt = Math.min(0.1, (ms - last) * 0.001)
  last = ms
  age += dt
  const t = (time.value = ms * 0.001)
  if (mode === 'play') playFrame(dt, t)
  if (mode === 'win') finale(t)
  renderer.render(scene, camera)
})
