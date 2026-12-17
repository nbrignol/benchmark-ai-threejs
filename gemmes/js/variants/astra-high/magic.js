import * as T from 'three'
import { PI, time, V, rnd } from './stone.js'
import { sparks, glow } from './fire.js'

// Three offset rings of facets, with a bright edge and a moving band of light.
export function ruby() {
  const coords = [],
    edges = []
  function face(a, b, c) {
    coords.push(...a, ...b, ...c)
    edges.push(1, 0, 0, 0, 1, 0, 0, 0, 1)
  }
  function p(i, r, y) {
    return [r * Math.cos((i * PI) / 3), y, r * Math.sin((i * PI) / 3)]
  }
  for (let i = 0; i < 6; i++) {
    const a = p(i, 0.36, -0.09),
      b = p(i + 1, 0.36, -0.09)
    const c = p(i + 0.5, 0.355, 0.19),
      d = p(i + 1.5, 0.355, 0.19)
    face([0, -0.58, 0], a, b)
    face(a, c, b)
    face(c, d, b)
    face(c, [0, 0.56, 0], d)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geo.setAttribute('edge', new T.Float32BufferAttribute(edges, 3))
  geo.computeVertexNormals()
  const mat = new T.ShaderMaterial({
    uniforms: { time, phase: { value: rnd(0, 5) } },
    vertexShader: `attribute vec3 edge;
      varying vec3 n,v,bc,p;
      void main(){
        p=position; bc=edge; n=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        v=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `varying vec3 n,v,bc,p;
      uniform float time,phase;
      void main(){
        vec3 N=normalize(n),V=normalize(v);
        vec3 R=reflect(-V,N);
        float rim=pow(1.-abs(dot(N,V)),2.);
        float f=.5+.5*sin(dot(R,vec3(3.,4.,5.))+p.y*4.+phase);
        float gloss=pow(max(0.,dot(R,normalize(vec3(-.6,.65,.68)))),14.);
        float sweep=1.-smoothstep(.0,.115,abs(p.y+p.x*.6-mod(time*.86+phase,3.)+1.));
        vec3 dist=bc/max(fwidth(bc),vec3(.0001));
        float line=1.-smoothstep(0.,1.,min(dist.x,min(dist.y,dist.z)));
        vec3 color=mix(vec3(.48,.0,.064),vec3(1.,.04,.135),f);
        color+=vec3(.26,.021,.039)*(p.y+.6)+rim*vec3(1.,.61,.36)
          +vec3(1.,.87,.74)*(gloss+.47*sweep+.34*line)+pow(f,7.)*vec3(.37,.14,.12);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const g = new T.Group()
  g.add(
    new T.Mesh(geo, mat),
    glow(V(), 3.2, [1, 0.008, 0.072], 0.82),
    glow(V(), 1.7, [1, 0.027, 0.02], 0.64),
  )
  const dust = sparks(39, 0.47, 1.98, [1, 0.36, 0.25], 26, 0.58)
  dust.position.y = -1
  g.add(dust)
  return g
}

export function ring(radius, width, color, segments = 40) {
  const mesh = new T.Mesh(
    new T.RingGeometry(radius - width, radius, segments),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.79,
      side: T.DoubleSide,
      color,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  mesh.rotation.x = -PI / 2
  return mesh
}

export function seal() {
  const seal = new T.Group()
  seal.add(ring(0.58, 0.018, 0xff4846), ring(0.5, 0.015, 0xffb368, 6))
  for (let i = 0; i < 6; i++) {
    const gem = ring(0.061, 0.05, 0xffae6d, 4)
    gem.position.set(0.56 * Math.cos((i * PI) / 3), 0, 0.56 * Math.sin((i * PI) / 3))
    seal.add(gem)
  }
  return seal
}

export function burst(scene, pos) {
  const group = new T.Group()
  group.position.copy(pos)
  const flare = glow(V(), 5, [1, 0.16, 0.048], 1.5)
  group.add(flare)
  const shards = []
  for (let i = 0; i < 46; i++) {
    const obj = new T.Mesh(
      new T.OctahedronGeometry(rnd(0.016, 0.064)),
      new T.MeshBasicMaterial({
        color: i % 2 ? 0xff2856 : 0xffdd94,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    )
    group.add(obj)
    shards.push([
      obj,
      V(rnd(-1, 1), rnd(-0.45, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.58, 1.66)),
    ])
  }
  scene.add(group)
  return (t) => {
    flare.material.uniforms.strength.value = 1.6 * (1 - t) ** 3
    for (const [obj, v] of shards) {
      obj.position.copy(v).multiplyScalar(1 - (1 - t) ** 3)
      obj.position.y -= t * t * 0.6
      obj.rotation.set(t * 9, 0, t * 6)
      obj.material.opacity = 1 - t
      obj.scale.set(1 - t, 2.4 * (1 - t), 1 - t)
    }
    group.visible = t < 1
  }
}
