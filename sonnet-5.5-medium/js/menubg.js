import * as THREE from 'three';

// Fond de l'écran d'accueil : mur de pierre en relief, éclairé par deux torches.
// Tout est procédural, dans un seul fragment shader (briques + bump mapping + lumières vacillantes).

const vert = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uMouse;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

  // hauteur du mur en un point (coordonnées écran corrigées de l'aspect)
  float height(vec2 q, out float id) {
    vec2 p = q * 5.5;                 // 5.5 rangées sur la hauteur
    float row = floor(p.y);
    p.x += row * 1.13;                // décalage des rangées
    p.x *= 0.5;                       // briques 2:1
    vec2 cell = vec2(floor(p.x), row);
    id = hash(cell);
    vec2 f = vec2(fract(p.x), fract(p.y));
    vec2 d = min(f, 1.0 - f);
    float e = min(d.x * 2.0, d.y);    // distance au joint (en unités de brique)
    float groove = smoothstep(0.0, 0.06, e);
    float rough = fbm(q * 11.0 + id * 20.0) * 0.55 + fbm(q * 38.0) * 0.25 + fbm(q * 90.0) * 0.08;
    float tilt = (f.x - 0.5) * (id - 0.5) * 0.12 + (f.y - 0.5) * (hash(cell + 7.0) - 0.5) * 0.1;
    return groove * (0.5 + rough * 0.55 + tilt) + 0.08 * smoothstep(0.0, 0.2, e);
  }

  vec3 torch(vec3 P, vec3 N, vec3 L, vec3 col, float flick) {
    vec3 d = L - P;
    float dist2 = dot(d, d);
    vec3 dir = d * inversesqrt(dist2);
    float diff = max(dot(N, dir), 0.0);
    float att = 1.0 / (0.25 + dist2 * 2.6);
    return col * diff * att * flick;
  }

  void main() {
    vec2 q = vec2(vUv.x * uAspect, vUv.y);
    float id;
    float h = height(q, id);
    float e = 0.0016;
    float idd;
    float hx = height(q + vec2(e, 0.0), idd) - height(q - vec2(e, 0.0), idd);
    float hy = height(q + vec2(0.0, e), idd) - height(q - vec2(0.0, e), idd);
    vec3 N = normalize(vec3(-hx, -hy, 2.0 * e / 0.03));

    vec3 P = vec3(q, h * 0.03);

    float t = uTime;
    float f1 = 0.85 + 0.15 * noise(vec2(t * 7.0, 1.0)) + 0.06 * sin(t * 23.0);
    float f2 = 0.85 + 0.15 * noise(vec2(t * 6.0, 9.0)) + 0.06 * sin(t * 19.0 + 2.0);
    vec3 L1 = vec3(0.14 * uAspect, 0.62, 0.22);
    vec3 L2 = vec3(uAspect - 0.14 * uAspect, 0.62, 0.22);
    vec3 L3 = vec3(uMouse.x * uAspect, uMouse.y, 0.16);

    vec3 warm = vec3(1.0, 0.66, 0.38);
    vec3 light = torch(P, N, L1, warm * 0.55, f1) + torch(P, N, L2, warm * 0.55, f2);
    light += torch(P, N, L3, vec3(0.55, 0.7, 1.0) * 0.12, 1.0);

    // couleur de pierre : gris-bleu varié par brique
    vec3 stoneA = vec3(0.30, 0.31, 0.38);
    vec3 stoneB = vec3(0.42, 0.37, 0.34);
    vec3 albedo = mix(stoneA, stoneB, hash(vec2(id * 7.0, 3.0)));
    albedo *= 0.75 + 0.5 * fbm(q * 9.0 + id * 11.0);
    // joints sombres + occlusion ambiante
    float ao = smoothstep(0.0, 0.45, h + 0.1);
    vec3 col = albedo * (vec3(0.07, 0.08, 0.13) + light) * ao;

    // lueur chaude près des torches (flammes)
    float g1 = exp(-length((q - L1.xy) * vec2(2.4, 1.0)) * 5.0) * f1;
    float g2 = exp(-length((q - L2.xy) * vec2(2.4, 1.0)) * 5.0) * f2;
    col += warm * (g1 + g2) * 0.22;

    // flammes stylisées (petites gouttes vacillantes)
    for (int i = 0; i < 2; i++) {
      vec2 c = i == 0 ? L1.xy : L2.xy;
      vec2 r = (q - c - vec2(0.0, 0.012)) / vec2(0.016, 0.048);
      r.x += sin(t * 9.0 + r.y * 3.0 + float(i) * 2.0) * 0.22 * clamp(r.y + 0.6, 0.0, 1.5);
      r.x /= clamp(1.25 - r.y * 0.55, 0.3, 1.5);
      float fl = smoothstep(1.0, 0.1, length(r));
      col += mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.92, 0.6), fl * fl) * fl * 1.1;
    }

    // vignette
    vec2 v = vUv - 0.5;
    col *= 1.0 - dot(v, v) * 1.35;
    // tone mapping simple
    col = col / (1.0 + col * 0.55);
    col = pow(col, vec3(0.9));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class MenuBackground {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.target = new THREE.Vector2(0.5, 0.5);
    addEventListener('pointermove', (e) => {
      this.target.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    });
  }

  resize(w, h) { this.uniforms.uAspect.value = w / h; }

  update(time) {
    this.uniforms.uTime.value = time;
    this.uniforms.uMouse.value.lerp(this.target, 0.08);
  }
}
