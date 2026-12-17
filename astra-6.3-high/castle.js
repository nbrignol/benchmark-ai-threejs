import * as T from 'three'
import { Masonry, rnd, tint, resetSeed, finish, PI, V } from './stone.js'
import { fire, sconce, sparks } from './fire.js'

export function wall(m, width, rows, h, offset = 0) {
  m.box(0, offset + (rows * h) / 2, -0.53, width, rows * h, 0.32, 0x353044)
  for (let row = 0; row < rows; row++) {
    const y = offset + h * (row + 0.5)
    let x = -width / 2 - rnd(0, h * 2)
    while (x < width / 2) {
      const w = h * rnd(1.46, 2.7),
        z = rnd(-0.045, 0.073)
      const c = tint(rnd() > 0.5 ? 0x777489 : 0x736776, rnd(0.75, 1.12))
      m.brick(x + w / 2, y, z, w - 0.025, h - 0.022, 0.5, c, h * 0.101)
      if (rnd() < 0.22) {
        let X = x + w * rnd(0.2, 0.8),
          Y = y + h * 0.43
        for (let i = 0; i < 3; i++) {
          const ex = X + rnd(-0.13, 0.14),
            ey = Y - rnd(0.056, 0.2)
          m.tri([X, Y, z + 0.014], [X + 0.028, Y, z + 0.014], [ex, ey, z + 0.014], tint(c, 0.55))
          X = ex
          Y = ey
        }
      }
      x += w
    }
  }
}

export function arch(m, r, thick, z, depth, count, c) {
  for (let i = 0; i < count; i++) {
    const a = (PI * (i + 0.5)) / count,
      key = i === (count - 1) / 2
    const t = thick * (key ? 1.32 : 1),
      R = r + thick / 2
    const k = Math.tan(PI / (2 * count))
    const b = (R - t / 2) * k - 0.012,
      w = (R + t / 2) * k - 0.012
    m.at(
      R * Math.cos(a),
      R * Math.sin(a),
      z + (key ? 0.12 : rnd(-0.022, 0.022)),
      0,
      () => {
        m.slab(
          [
            [-b, -t / 2],
            [b, -t / 2],
            [w, t / 2],
            [-w, t / 2],
          ],
          0,
          depth,
          tint(c, rnd(0.83, 1.1)),
          Math.min(0.075, t * 0.18),
          0.58,
        )
      },
      0,
      a - PI / 2,
    )
  }
}
function ivy(m, x, y, z, length, dir) {
  let a = x
  for (let i = 0; i < length; i++) {
    const b = a + rnd(-0.19, 0.18) + dir * 0.061
    m.rod([a, y, z], [b, y - 0.21, z], 0.026, 0.018, 0x454633, 4)
    for (const s of [-1, 1]) {
      const w = rnd(0.09, 0.2) * (1 - (0.42 * i) / length)
      const c = tint(rnd() > 0.55 ? 0x527660 : 0x809253, rnd(0.66, 1.08))
      const A = [a, y, z + 0.01],
        B = [a + s * w * 1.07, y + w * 0.16, z + 0.09],
        C = [a + s * w * 1.69, y - w * 1.6, z + 0.14],
        D = [a + s * w * 0.16, y - w * 1.08, z + 0.132]
      m.tri(A, B, C, c)
      m.tri(C, D, A, tint(c, 0.6))
    }
    y -= 0.21
    a = b
  }
}
export function courtyard(renderer, portrait, cameraAspect) {
  resetSeed(122)
  const m = new Masonry(),
    lights = []
  wall(m, 24, portrait ? 30 : 14, 0.81, portrait ? -12.5 : -5.21)
  const r = portrait ? 3.5 : 4.08,
    y = portrait ? 0.45 : -0.92
  m.at(0, y, 0, 0, () => {
    arch(m, r - 0.2, 0.24, 0.42, 0.7, 23, 0x777384)
    arch(m, r, 0.93, 0.6, 0.87, 17, 0x918694)
    arch(m, r + 0.92, 0.19, 0.32, 0.6, 25, 0x867c88)
    m.brick(0, r + 0.39, 0.77, 0.32, 0.32, 0.17, 0x6f6074, 0.04, 0.2)
  })
  for (const s of [-1, 1]) {
    const x = (r + 0.46) * s
    for (let i = 0; i < (portrait ? 15 : 5); i++) {
      m.brick(x, y - 0.8 - i * 0.94, 0.58, 1.11, 0.923, 0.81, tint(0x958493, rnd(0.9, 1.06)), 0.082)
      m.brick(x - s * 0.56, y - 0.8 - i * 0.94, 0.34, 0.36, 0.932, 0.61, 0x6f6972, 0.044)
    }
    for (const [dy, w, h, z] of [
      [-0.32, 1.28, 0.22, 0.69],
      [-0.1, 1.53, 0.24, 0.8],
      [0.076, 1.63, 0.127, 0.85],
    ]) {
      m.brick(x, y + dy, z, w, h, 1, 0x998896, 0.041, 0.44)
    }
    if (!portrait) {
      for (const [dy, w, h, z] of [
        [-3.49, 1.38, 0.26, 0.7],
        [-3.97, 1.55, 0.72, 0.82],
        [-4.37, 1.77, 0.25, 0.91],
      ])
        m.brick(x, dy, z, w, h, 1, 0x887b8c, 0.05)
    }
    sconce(m, lights, portrait ? s * 3.23 : x, portrait ? -2.08 : -0.02, portrait ? 0.1 : 0.64)
    for (let i = 0; i < 28; i++) {
      const u = rnd(2.4, 8.8)
      ivy(
        m,
        s * u,
        (portrait ? Math.max(6.6, 4.2 / cameraAspect + 2) : 4.68) + rnd(-0.33, 0.5),
        0.84,
        Math.floor(
          rnd(2, Math.min(17, u * 2.15) + (portrait ? Math.max(0, 4.2 / cameraAspect - 4.6) * 4 : 0)),
        ),
        -s,
      )
    }
    if (!portrait)
      for (let i = 0; i < 9; i++)
        ivy(m, s * rnd(5.03, 6.6), -0.92 + rnd(-0.2, 0.27), 0.87, Math.floor(rnd(2, 8)), s)
  }
  if (!portrait) {
    m.at(
      0,
      -3.96,
      2,
      0,
      () => {
        for (let i = -9; i <= 9; i++) m.brick(i * 1.32, 0, 0, 1.3, 5, 0.3, 0x716376)
      },
      -PI / 2,
    )
    for (let i = 0; i < 75; i++) {
      const x = rnd(-9, 9),
        r = rnd(0.04, 0.31)
      m.lump(x, -3.96, rnd(0.22, 1.57), r * 1.32, r, r, tint(0x716476, rnd(0.61, 1)))
    }
  }
  const scene = finish(renderer, m, lights, true)
  fire(scene, lights)
  const dust = sparks(152, 6, 9, [1, 0.65, 0.25], 22, 0.35)
  dust.position.set(0, -4.5, 2)
  scene.add(dust)
  return scene
}

export function frameMenu(camera, aspect) {
  camera.aspect = aspect
  const portrait = aspect <= 1
  const h = portrait ? Math.max(10, 8.4 / aspect) : 8.6
  camera.position.set(0, portrait ? 1.5 - h * 0.065 : 0, 12)
  camera.fov = (Math.atan(h / 24) * 360) / PI
  camera.updateProjectionMatrix()
  if (!portrait) camera.projectionMatrix.elements[0] *= Math.min(1, aspect / 1.41)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}
