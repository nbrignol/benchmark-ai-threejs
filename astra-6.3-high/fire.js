import * as T from 'three'
import { V, rnd, PI, time, tint } from './stone.js'

const iron = 0x413b4c,
  band = 0x918075,
  brass = 0xc79354
export function sconce(m, lights, x, y, z, k = 1) {
  m.at(x, y, z, 0, () => {
    m.brick(0, -0.7, 0.1, 0.35, 0.77, 0.15, iron, 0.05, 0)
    for (const dy of [-0.42, -0.95]) m.lump(0, dy, 0.114, 0.06, 0.06, 0.045, brass)
    m.rod([0, -0.86, 0], [0, -0.86, 0.52], 0.065, 0.08, band)
    m.rod([0, -1.02, 0.37], [0, -0.28, 0.78], 0.065, 0.11, 0x714026)
    m.rod([0, -0.98, 0.4], [0, -0.92, 0.43], 0.09, 0.09, brass)
    m.rod([0, -0.79, 0.495], [0, -0.65, 0.57], 0.116, 0.116, iron)
    m.rod([0, -0.48, 0.69], [0, -0.22, 0.81], 0.108, 0.145, band)
    const ring = (y, h, a, b, c) => m.rod([0, y, 0.8], [0, y + h, 0.8], a, b, c, 10)
    ring(-0.33, 0.1, 0.136, 0.17, brass)
    ring(-0.23, 0.37, 0.14, 0.29, iron)
    ring(-0.22, 0.073, 0.18, 0.2, band)
    ring(0.056, 0.095, 0.297, 0.31, band)
    ring(0.14, 0.035, 0.32, 0.32, brass)
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4
      m.at(0, 0, 0.8, a, () => {
        m.rod([0, -0.16, 0.183], [0, 0.26, 0.33], 0.04, 0.023, iron, 5)
        m.lump(0, 0.098, 0.308, 0.038, 0.033, 0.055, brass)
      })
    }
    lights.push(m.point(0, 0.52, 0.8))
  })
}
export function glow(pos, size, rgb, strength = 1) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { rgb: { value: V(...rgb) }, strength: { value: strength } },
    vertexShader: `varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `varying vec2 v;uniform vec3 rgb;uniform float strength;
      void main(){float a=max(0.,1.-length(v));gl_FragColor=vec4(rgb,a*a*a*strength);}`,
  })
  const g = new T.Mesh(new T.PlaneGeometry(size, size), mat)
  g.position.copy(pos)
  return g
}

export function sparks(n, range, height, col, size, speed = 1) {
  const geo = new T.BufferGeometry(),
    pts = []
  for (let i = 0; i < n; i++) pts.push(rnd(-range, range), rnd(0, height), rnd(-range, range))
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      time,
      col: { value: V(...col) },
      height: { value: height },
      size: { value: size },
      speed: { value: speed },
    },
    vertexShader: `uniform float time,height,size,speed; varying float intensity;
    void main(){
      vec3 p=position;
      float life=fract((p.y+time*speed*(.67+.29*sin(53.*p.x)))/height);
      p.y=life*height;
      p.x+=.12*sin(2.*time+p.y*4.+position.y*12.);
      intensity=sin(life*3.14159)*(.65+.35*sin(5.*time+position.y*53.));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(size*(.6+intensity)/-mv.z,1.,13.);
    }`,
    fragmentShader: `varying float intensity;uniform vec3 col;
    void main(){vec2 p=abs(gl_PointCoord-.5);gl_FragColor=vec4(col,(1.-smoothstep(.18,.5,p.x*1.6+p.y))*intensity);}`,
  })
  return new T.Points(geo, mat)
}
export function fire(scene, lights) {
  for (const p of lights) {
    const group = new T.Group()
    group.position.copy(p).y -= 0.36
    scene.add(group)
    const halo = glow(V(0, 0.4, 0.06), 3.7, [1, 0.32, 0.036], 0.9)
    group.add(halo, glow(V(0, 0.28, 0.05), 1.35, [1, 0.51, 0.04], 1.3))
    const ash = sparks(26, 0.29, 2.1, [1, 0.55, 0.084], 33, 1.7)
    ash.position.y = 0.2
    group.add(ash)
    for (let i = 0; i < 6; i++) {
      const outer = i === 0,
        inner = i === 5
      const h = outer ? 1.06 : inner ? 0.74 : rnd(0.44, 0.9)
      const r = outer ? 0.24 : inner ? 0.18 : 0.105
      const geo = new T.CylinderGeometry(0.001, r, h, 7, 5).translate(0, h / 2, 0)
      const mat = new T.ShaderMaterial({
        uniforms: {
          time,
          shift: { value: rnd(0, 10) },
          height: { value: h },
          core: { value: inner ? 1 : 0 },
        },
        vertexShader: `uniform float time,shift,height,core;varying float f;
        void main(){
          vec3 p=position;
          f=p.y/height;
          float t=time*6.+shift;
          p.xz*=.71+1.15*sin(f*3.14);
          p.x+=f*(.105*sin(t-f*5.)+.071*cos(t*1.46-f*3.));
          p.z+=f*.061*sin(t*1.3-f*4.);
          p.y*=.99+.12*cos(t)+.09*sin(t*1.8);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          mv.z+=.13*core;
          gl_Position=projectionMatrix*mv;
        }`,
        fragmentShader: `uniform float core;varying float f;
        void main(){gl_FragColor=vec4(1.,mix(.87-.59*f,1.-.1*f,core),mix(.026,.64-.49*f,core),1.);}`,
      })
      const mesh = new T.Mesh(geo, mat)
      if (!inner && !outer) mesh.position.set(0.153 * Math.cos(i * 1.57), 0, 0.153 * Math.sin(i * 1.57))
      group.add(mesh)
    }
  }
}
