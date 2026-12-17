import * as T from 'three'
import { Masonry, rnd, tint, resetSeed, finish, PI, V } from './stone.js'
import { fire, sconce, sparks, glow } from './fire.js'
import { arch, wall } from './castle.js'

export const tile = 1.45
export const sites = [
  [-3, 1],
  [3, 1],
  [0, -4],
]
const stone = 0x8c8390,
  dark = 0x504654,
  gold = 0xe6a24d
export const obstacles = []
for (const x of [-4, 4]) for (const z of [-3, 3]) obstacles.push([x, z, 0.64, 0.64])
obstacles.push([0, -5.78, 1.43, 0.78])

function pillar(m, lights, x, z) {
  m.at(x, 0, z, x > 0 ? -PI / 2 : PI / 2, () => {
    for (let i = 0; i < 10; i++) {
      const r = i === 0 || i === 6 ? 0.82 : 0.61
      for (let j = 0; j < 4; j++)
        m.at(0, i * 0.8 + 0.4, 0, (j * PI) / 2, () => {
          m.brick(0, 0, r, 2 * r, 0.79, 0.27, tint(stone, rnd(0.85, 1.1)), 0.076)
          for (const y of [0.76, 4.76, 5.6]) {
            if (i === 0) m.brick(0, y - 0.4, 0.89, 1.78, 0.175, 0.42, 0x998996, 0.04)
          }
        })
    }
    sconce(m, lights, 0, 2.38, 0.63)
  })
}
function banner(m, x, y) {
  m.at(x, y, 0.27, 0, () => {
    m.rod([-0.88, 0, 0], [0.88, 0, 0], 0.042, 0.042, gold)
    for (const s of [-1, 1]) m.lump(s * 0.89, 0, 0, 0.097, 0.097, 0.097, gold)
    for (let i = 0; i < 10; i++) {
      const u = (i - 5) * 0.136
      const end = (x) => [x, -3.15 + Math.abs(x) * 0.87, 0.08 * Math.cos(x * 13)]
      const start = (x) => [x, 0, 0.08 * Math.cos(x * 13)]
      m.quad(end(u), end(u + 0.136), start(u + 0.136), start(u), i === 0 || i === 9 ? gold : 0xb71c32)
    }
    for (const s of [-1, 1]) {
      m.tri([0, -0.52, 0.11], [s * 0.36, -1.34, 0.11], [0, -2.16, 0.11], gold)
      m.tri([0, -0.79, 0.12], [s * 0.24, -1.34, 0.12], [0, -1.89, 0.12], 0xaa1b28)
      m.tri([0, -0.99, 0.13], [s * 0.12, -1.34, 0.13], [0, -1.67, 0.13], 0xffdc87)
    }
  })
}
function gate(m) {
  m.box(0, 1.51, 0.13, 3.54, 3.04, 0.04, 0x0d0a18)
  m.rod([0, 3, 0.11], [0, 3, 0.17], 1.77, 1.77, 0x0d0a18, 24)
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.302
    m.box(x, 2, 0.22, 0.077, 2 + Math.sqrt(3 - x * x) * 2, 0.1, 0x655663)
    m.rod([x, 0.07, 0.22], [x, 0.38, 0.22], 0.001, 0.115, 0x776b69, 4)
  }
  for (const y of [0.86, 2.38, 3.15]) m.box(0, y, 0.31, 3.52, 0.15, 0.13, 0x615258)
  m.at(0, 3, 0, 0, () => arch(m, 1.7, 0.53, 0.45, 0.58, 13, stone))
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) m.brick(1.965 * s, 0.3 + i * 0.6, 0.45, 0.53, 0.593, 0.57, stone)
}
function altar(m, candles) {
  m.at(0, 0, -8.33, 0, () => {
    for (const [w, h, y, d, c] of [
      [4, 0.2, 0.1, 1.91, dark],
      [3.62, 0.21, 0.3, 1.64, stone],
      [2.98, 0.93, 0.84, 1.15, dark],
      [3.17, 0.09, 1.28, 1.33, gold],
      [3.56, 0.23, 1.43, 1.48, stone],
    ]) {
      m.box(0, y, 0, w, h, d, c)
      m.brick(0, y, d / 2 + 0.065, w, h, 0.14, c, Math.min(0.067, h * 0.24), 0.4)
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) m.brick(s * 1.21, 0.52 + i * 0.206, 0.69, 0.32, 0.201, 0.25, stone, 0.032)
      if (s > 0)
        m.at(
          0,
          0.84,
          0.665,
          0,
          () => {
            m.brick(0, 0, 0, 0.52, 0.52, 0.13, gold, 0.04)
            m.brick(0, 0, 0.04, 0.32, 0.32, 0.07, 0xa20b27, 0.04)
          },
          0,
          PI / 4,
        )
      for (let i = 0; i < 5; i++) {
        const x = s * (0.87 + 0.164 * i),
          h = rnd(0.16, 0.54),
          z = rnd(-0.3, 0.28)
        m.rod([x, 1.55, z], [x, 1.55 + h, z], 0.063, 0.06, 0xffddb5)
        candles.push(m.point(x, 1.59 + h, z))
      }
    }
    m.rod([0, 1.55, 0], [0, 1.93, 0], 0.56, 0.29, stone)
    m.rod([0, 1.93, 0], [0, 2.05, 0], 0.32, 0.56, gold)
  })
}
function skeleton(m, x, z, angle) {
  const bone = 0xffedc4,
    joint = 0xc4a57e
  m.at(x, 0.08, z, angle, () => {
    function limb(a, b, r = 0.04) {
      m.rod(a, b, r, r * 0.79, bone, 6)
      for (const p of [a, b]) m.lump(...p, r * 1.46, r * 1.21, r * 1.18, joint)
    }
    for (let i = 0; i < 9; i++) m.lump(0, 0, -0.54 + i * 0.069, 0.079, 0.063, 0.05, joint)
    for (const s of [-1, 1]) {
      m.lump(s * 0.107, 0.036, 0.088, 0.127, 0.067, 0.115, bone)
      limb([s * 0.12, 0.02, 0.12], [s * 0.188, 0, 0.58], 0.051)
      limb([s * 0.188, 0, 0.58], [s * 0.31, 0, 1.05], 0.039)
      limb([s * 0.23, 0, 0.6], [s * 0.37, 0, 1.03], 0.027)
      limb([s * 0.31, 0, 1.05], [s * 0.46, 0.05, 1.15], 0.046)
      limb([0, 0.034, -0.51], [s * 0.25, 0.052, -0.48])
      limb([s * 0.25, 0.052, -0.48], [s * 0.36, 0, -0.18])
      limb([s * 0.36, 0, -0.18], [s * (s === 1 ? 0.59 : 0.16), 0.078, 0.037], 0.031)
      for (let i = 0; i < 5; i++) {
        const u = 0.214 - 0.012 * i,
          zz = -0.466 + 0.073 * i
        const parts = [
          [0, 0.006, zz],
          [s * u, 0.077, zz],
          [s * u * 0.8, 0.185, zz + 0.014],
          [s * 0.052, 0.238, zz + 0.024],
        ]
        for (let j = 0; j < 3; j++) m.rod(parts[j], parts[j + 1], 0.022, 0.025, bone, 5)
      }
    }
    m.at(
      -0.035,
      0.13,
      -0.774,
      0.29,
      () => {
        m.lump(0, 0, 0, 0.199, 0.175, 0.213, bone, 1)
        m.box(0, 0.049, 0.153, 0.217, 0.151, 0.117, bone)
        for (const s of [-1, 1]) m.lump(s * 0.078, 0.143, 0.019, 0.063, 0.045, 0.072, 0x20182a)
        m.lump(0, 0.15, 0.118, 0.032, 0.036, 0.04, 0x20182a)
        for (let i = -2; i <= 2; i++) m.box(i * 0.04, 0.095, 0.217, 0.032, 0.04, 0.05, 0xeedbb3)
      },
      0.52,
      0.47,
    )
  })
}
function floor(m) {
  m.box(0, -0.35, 0, 16, 0.22, 19, 0x252339)
  m.at(
    0,
    0,
    0,
    0,
    () => {
      for (let i = -5; i <= 5; i++)
        for (let j = -6; j <= 6; j++) {
          const c = tint(rnd() > 0.55 ? 0x888290 : 0x797485, rnd(0.83, 1.08))
          m.brick(i * tile, j * tile, 0, tile - 0.018, tile - 0.018, 0.32, c, 0.062, 0.77)
        }
    },
    -PI / 2,
  )
  for (let j = -5; j < 6; j++) {
    const z = j * tile
    m.box(0, 0.014, z, 2.29, 0.018, tile - 0.026, tint(0x951d39, rnd(0.85, 1)))
    for (const s of [-1, 1]) {
      for (const x of [0.944, 1.06]) m.box(s * x, 0.026, z, 0.032, 0.005, tile - 0.035, 0xe0a14d)
      m.at(0.999 * s, 0.03, z, PI / 4, () => m.box(0, 0, 0, 0.122, 0.01, 0.122, gold))
    }
    m.at(0, 0.026, z, PI / 4, () => {
      for (const s of [-1, 1]) {
        m.box(s * 0.36, 0, 0, 0.027, 0.005, 0.72, 0xcd6142)
        m.box(0, 0, s * 0.36, 0.72, 0.005, 0.027, 0xcd6142)
      }
    })
  }
}
function windowGlass(m) {
  const glass = new Masonry()
  m.at(0, 4.78, 0, 0, () => {
    arch(m, 1.48, 0.46, 0.39, 0.61, 15, stone)
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) m.brick(s * 1.71, -0.287 - i * 0.575, 0.39, 0.46, 0.56, 0.58, stone)
    m.brick(0, -2.33, 0.46, 4.18, 0.21, 0.8, stone, 0.044)
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.327,
        h = Math.sqrt(2.22 - x * x)
      glass.box(x, 4.78 + (h - 2.27) * 0.5, -9.265, 0.332, h + 2.27, 0.035, i % 2 ? 0x518cd9 : 0x77c1f3)
      m.box(x - 0.164, (h - 2.27) * 0.5, 0.25, 0.053, h + 2.27, 0.1, dark)
    }
    for (let i = 0; i < 5; i++) m.box(0, -2.17 + i * 0.53, 0.29, 3, 0.047, 0.09, dark)
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8
      m.at(
        0.94 * Math.sin(a),
        0.94 * Math.cos(a) - 0.36,
        0.33,
        0,
        () => m.box(0, 0, 0, 0.39, 0.105, 0.08, dark),
        0,
        -a,
      )
    }
    for (const s of [-1, 1]) {
      glass.tri([0, 5.22, -9.048], [0.426 * s, 4.42, -9.048], [0, 3.62, -9.048], 0xd4faff)
      m.rod([0, 0.44, 0.42], [0.43 * s, -0.36, 0.42], 0.046, 0.046, dark)
      m.rod([0, -1.16, 0.42], [0.43 * s, -0.36, 0.42], 0.046, 0.046, dark)
    }
  })
  return glass.mesh(
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader:
        'attribute vec3 pigment;varying vec3 c;void main(){c=pigment;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}',
    }),
  )
}

export function dungeon(renderer) {
  resetSeed(356)
  const m = new Masonry(),
    lights = [],
    candles = []
  floor(m)
  let glass
  for (const s of [-1, 1]) {
    m.at(0, 0, s * 9.425, s > 0 ? PI : 0, () => {
      wall(m, 16, 10, 0.79)
      if (s > 0) gate(m)
      else glass = windowGlass(m)
      for (const a of [-1, 1]) {
        banner(m, 3.29 * a, 5.17)
        if (s < 0) sconce(m, lights, 4.87 * a, 2.81, 0.12)
      }
    })
    m.at(s * 7.975, 0, 0, (-s * PI) / 2, () => {
      wall(m, 19, 10, 0.79)
      gate(m)
      for (const a of [-1, 1]) banner(m, a * 6.66, 5.33)
    })
    for (const z of [-3, 3]) {
      pillar(m, lights, s * 4 * tile, z * tile)
    }
    m.at(s * 4 * tile, 4.83, 0, (s * PI) / 2, () => arch(m, 3.69, 0.75, 0.49, 1.2, 17, stone))
    for (let i = 0; i < 75; i++) {
      const r = rnd(0.036, 0.235)
      const x = s * (rnd() > 0.3 ? rnd(6.39, 7.88) : rnd(1.22, 7.43))
      m.lump(
        x,
        -0.027,
        Math.abs(x) > 6 ? rnd(-9, 9) : rnd(7.9, 9.3) * (rnd() > 0.5 ? -1 : 1),
        r * 1.31,
        r,
        r,
        stone,
      )
    }
  }
  m.box(0, 7.92, 0, 16, 0.22, 19, dark)
  for (let i = -2; i <= 2; i++) m.box(0, 7.62, i * 3.67, 16, 0.55, 0.44, 0x44333b)
  altar(m, candles)
  skeleton(m, -2.24, 4.26, 0.87)
  skeleton(m, 3.87, -3.56, -0.41)
  const scene = finish(renderer, m, lights)
  scene.add(glass, glow(V(0, 4.36, -8.9), 9, [0.13, 0.37, 1], 0.74))
  for (const p of candles) {
    const flame = new T.Mesh(new T.OctahedronGeometry(0.051), new T.MeshBasicMaterial({ color: 0xffe59a }))
    flame.scale.y = 1.83
    flame.position.copy(p)
    scene.add(flame, glow(p, 0.89, [1, 0.43, 0.06], 0.92))
  }
  const motes = sparks(229, 7, 6, [0.66, 0.69, 1], 15, 0.17)
  scene.add(motes)
  fire(scene, lights)
  return scene
}
