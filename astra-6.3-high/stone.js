import * as T from 'three'

let seed = 9403
export function resetSeed(n) {
  seed = n
}
export function rnd(a = 0, b = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return a + ((b - a) * seed) / 4294967296
}
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const PI = Math.PI
const zero = V()
export function tint(c, f = 1) {
  return typeof c === 'number'
    ? [((c >> 16) * f) / 255, (((c >> 8) & 255) * f) / 255, ((c & 255) * f) / 255]
    : c.map((x) => x * f)
}

// Assemble the architecture in a single flat-shaded mesh, in world space.
export class Masonry {
  positions = []
  colors = []
  normals = []
  frame = new T.Matrix4()
  point(x, y, z) {
    return V(x, y, z).applyMatrix4(this.frame)
  }
  at(x, y, z, ry, fn, rx = 0, rz = 0) {
    const previous = this.frame
    this.frame = previous
      .clone()
      .multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z))
    fn()
    this.frame = previous
  }
  tri(a, b, c, col) {
    const A = this.point(...a),
      B = this.point(...b),
      C = this.point(...c)
    const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize()
    const rgb = tint(col)
    for (const p of [A, B, C]) {
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(...rgb)
    }
  }
  quad(a, b, c, d, col) {
    this.tri(a, b, c, col)
    this.tri(a, c, d, col)
  }
  geo(g, x, y, z, c) {
    const a = g.attributes.position
    const pt = (i) => {
      const j = g.index ? g.index.getX(i) : i
      return [a.getX(j) + x, a.getY(j) + y, a.getZ(j) + z]
    }
    for (let i = 0; i < (g.index || a).count; i += 3) this.tri(pt(i), pt(i + 1), pt(i + 2), c)
    g.dispose()
  }
  box(x, y, z, w, h, d, c) {
    this.geo(new T.BoxGeometry(w, h, d), x, y, z, c)
  }
  lump(x, y, z, w, h, d, c, detail = 0) {
    this.geo(new T.DodecahedronGeometry(1, detail).scale(w, h, d), x, y, z, c)
  }
  rod(a, b, r, s, c, n = 8) {
    const dir = V(...b).sub(V(...a))
    const g = new T.CylinderGeometry(s, r, dir.length(), n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()))
    this.geo(
      g,
      ...V(...a)
        .lerp(V(...b), 0.5)
        .toArray(),
      c,
    )
  }
  // Polygon in counterclockwise order, with a chipped sloping rim.
  slab(points, z, d, c, bevel = 0.075, rough = 1) {
    const count = points.length
    const x = points.reduce((s, p) => s + p[0], 0) / count,
      y = points.reduce((s, p) => s + p[1], 0) / count
    const face = points.map(([u, v]) => {
      const b = bevel * (1 + rnd(-0.35, 0.35) * rough)
      return [
        u + Math.sign(x - u) * Math.min(b, Math.abs(x - u) * 0.5),
        v + Math.sign(y - v) * Math.min(b, Math.abs(y - v) * 0.5),
        z + rnd(-0.13, 0.13) * b * rough,
      ]
    })
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count,
        a = points[i],
        b = points[j]
      const A = [...a, z - bevel],
        B = [...b, z - bevel]
      this.quad([...a, z - d], [...b, z - d], B, A, tint(c, 0.73))
      this.quad(A, B, face[j], face[i], tint(c, 1 + rnd(-0.16, 0.14) * rough))
      this.tri(face[i], face[j], [x, y, z + 0.04 * bevel], tint(c, 1 + rnd(-0.035, 0.035) * rough))
    }
  }
  brick(x, y, z, w, h, d, c, bev = 0.066, rough = 1) {
    const a = x - w / 2,
      b = x + w / 2,
      l = y - h / 2,
      t = y + h / 2
    const chip = () => Math.min(h * 0.26, w * 0.22, bev * (0.44 + rnd(0.08, 1.8) * rough))
    const j = () => rnd(-0.17, 0.17) * bev * rough
    this.slab(
      [
        [a + chip(), l + j()],
        [b - chip(), l + j()],
        [b + j(), l + chip()],
        [b + j(), t - chip()],
        [b - chip(), t + j()],
        [a + chip(), t + j()],
        [a + j(), t - chip()],
        [a + j(), l + chip()],
      ],
      z,
      d,
      c,
      bev,
      rough,
    )
  }
  mesh(material) {
    const g = new T.BufferGeometry()
    for (const [name, values] of [
      ['position', this.positions],
      ['normal', this.normals],
      ['pigment', this.colors],
    ]) {
      g.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    }
    return new T.Mesh(g, material)
  }
}
export const time = { value: 0 }
const vertexShader = `
 attribute vec3 pigment;
 varying vec3 pos,N,base;
 void main(){
   pos=position; N=normal; base=pigment;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`

// Project the low parts of the scenery onto the paving to soften contact shadows.
function groundOcclusion(points) {
  function surface() {
    const c = document.createElement('canvas')
    c.width = c.height = 768
    return c.getContext('2d')
  }
  const silhouette = surface(),
    map = surface()
  silhouette.setTransform(38.4, 0, 0, 38.4, 384, 384)
  for (let i = 0; i < points.length; i += 9) {
    const high = Math.max(points[i + 1], points[i + 4], points[i + 7])
    if (high < 0.046 || high > 1.01) continue
    silhouette.beginPath()
    for (let j = i; j < i + 9; j += 3) silhouette.lineTo(points[j], points[j + 2])
    silhouette.fill()
  }
  map.fillStyle = 'white'
  map.fillRect(0, 0, 768, 768)
  for (const [blur, opacity] of [
    [11, 0.54],
    [2.5, 0.62],
  ]) {
    map.globalAlpha = opacity
    map.filter = 'blur(' + blur + 'px)'
    map.drawImage(silhouette.canvas, 0, 0)
  }
  const texture = new T.CanvasTexture(map.canvas)
  texture.flipY = false
  return texture
}

// Store radial depth once per torch. Light intensity can then flicker independently.
export function finish(renderer, m, lights, menu = false) {
  const scene = new T.Scene()
  const uniforms = { time, gems: { value: [V(50, 0, 0), V(50, 0, 0), V(50, 0, 0)] } }
  if (!menu) uniforms.contact = { value: groundOcclusion(m.positions) }
  let declarations = '',
    lighting = ''
  lights.forEach((p, i) => {
    uniforms['lamp' + i] = { value: p }
    uniforms['depth' + i] = { value: null }
    declarations += 'uniform vec3 lamp' + i + '; uniform samplerCube depth' + i + ';\n'
    lighting += 'rgb+=torch(lamp' + i + ',depth' + i + ',' + (i + 1) + '.0);\n'
  })
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    side: T.DoubleSide,
    fragmentShader: `
    varying vec3 pos,N,base;
    uniform float time;
    uniform vec3 gems[3];
    uniform sampler2D contact;
    ${declarations}
    float hash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 u=fract(p); vec2 i=floor(p);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
    }
    vec3 n;
    vec3 torch(vec3 lamp,samplerCube shadow,float k){
      vec3 r=pos-lamp;
      float d=length(r);
      if(d>6.)return vec3(0.);
      float cosA=max(0.,dot(n,-r/d));
      float shade=smoothstep(d-.14,d-.025,textureCube(shadow,r).r*12.);
      float flicker=1.+.045*sin(time*5.+k)+.024*sin(time*13.7-k)+.03*sin(time*9.1+k);
      float att=flicker*(1.-smoothstep(3.,6.,d))/(.48+d*d*.58);
      return att*(.19+cosA*.81)*(.14+.86*shade)*vec3(3.75,1.43,.34)*vec3(1.,.87+.28*att,.8+.47*att);
    }
    void main(){
      n=gl_FrontFacing?N:-N;
      float up=max(0.,dot(n,normalize(vec3(-.25,.84,.42))));
      vec2 uv=pos.xy+pos.z*vec2(.45,.83);
      float grain=noise(uv*8.)*.07+noise(uv*52.)*.065+hash(gl_FragCoord.xy)*.045;
      vec3 rgb;
      ${
        menu
          ? `
      float recess=smoothstep(-.4,.34,pos.z);
      float cool=exp(-.09*dot(pos.xy-vec2(0,2.),pos.xy-vec2(0,2.)));
      rgb=vec3(.23,.24,.43)+vec3(.26,.39,.61)*up+vec3(.2,.35,.55)*cool;
      rgb*=.52+.48*recess;
      `
          : `
      rgb=vec3(.24,.25,.44)+vec3(.26,.34,.47)*up;
      float moon=exp(-.032*dot(pos.xz-vec2(0,-6),pos.xz-vec2(0,-6)));
      rgb+=vec3(.22,.42,.67)*moon*(.45+up);
      for(int i=0;i<3;i++){
        vec3 delta=gems[i]-pos;
        rgb+=vec3(1.75,.015,.1)*max(.12,dot(n,normalize(delta)))/(.38+dot(delta,delta));
      }
      `
      }
      ${lighting}
      ${
        menu
          ? ''
          : `
      float occlusion=texture2D(contact,.5+pos.xz*.05).r;
      rgb*=mix(.24+.76*occlusion,1.,smoothstep(.04,.17,pos.y));
      `
      }
      vec3 col=base*rgb*(.886+grain);
      col=col/(1.+max(col-.72,0.)*.63);
      ${menu ? '' : 'col=mix(col,vec3(.106,.13,.245),smoothstep(4.,29.,distance(pos,cameraPosition))*.83);'}
      gl_FragColor=vec4(col,1.);
    }`,
  })
  const mesh = m.mesh(mat)
  scene.add(mesh)
  const depth = new T.ShaderMaterial({
    vertexShader,
    side: T.DoubleSide,
    uniforms: { light: { value: zero } },
    fragmentShader: `varying vec3 pos; uniform vec3 light;
    void main(){gl_FragColor=vec4(vec3(length(pos-light)/12.),1.);}`,
  })
  const targets = []
  scene.overrideMaterial = depth
  renderer.setClearColor(0xffffff)
  lights.forEach((p, i) => {
    const target = new T.WebGLCubeRenderTarget(menu ? 256 : 128, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    })
    const cam = new T.CubeCamera(0.04, 12, target)
    cam.position.copy(p)
    depth.uniforms.light.value = p
    cam.update(renderer, scene)
    uniforms['depth' + i].value = target.texture
    targets.push(target)
  })
  scene.overrideMaterial = null
  depth.dispose()
  renderer.setClearColor(0x101326)
  if (!menu) targets.push(uniforms.contact.value)
  scene.userData.targets = targets
  scene.userData.gems = uniforms.gems.value
  return scene
}

export function dispose(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  scene.userData.targets.forEach((t) => t.dispose())
}
