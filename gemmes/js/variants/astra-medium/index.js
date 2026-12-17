// astra-6.3-medium : octaèdre étiré (×1.48) avec shader minimal (bord fresnel + reflet qui défile), halo sprite additif, 24 débris octaédriques en orbite.
// Collecte = la gemme monte, rétrécit, ses débris s'écartent. Bravo : trois gemmes SVG 2D qui flottent (l'original n'a pas de rendu 3D à cet écran).
import * as THREE from 'three';

const T = THREE;
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  [1, .53, .2, .05, 0].forEach((a, i) => g.addColorStop(i / 4, 'rgba(255,255,255,' + a + ')'));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return (glowTex = new T.CanvasTexture(c));
}
const SVG = '<svg width="26" height="34" viewBox="0 0 40 56"><path fill="#f32348" d="M20 0 40 17 36 39 20 56 4 39 0 17Z"/><path fill="#ff94a0" d="M20 0 10 18H0ZM10 18 30 18 20 8Z"/><path fill="#960022" d="M30 18 40 17 36 39 20 56Z"/><path fill="#ff5268" d="M10 18H30L20 46Z"/></svg>';
const rubyGeo = new T.OctahedronGeometry(.46);
const dustGeo = new T.OctahedronGeometry(.028);

export default {
  id: 'astra-6.3-medium', label: 'astra-6.3-medium',
  bravo: {
    bg: 'rgba(4,5,27,.85)',
    html: `<div class="w"><h1>Bravo !</h1><div class="trio">${SVG}${SVG}${SVG}</div></div>`,
    css: `
      & .w { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:center; align-items:center; gap:6vh; font-family:Georgia,serif; opacity:0; transition:opacity 1.4s; }
      &.show .w { opacity:1; }
      & h1 { font-size:min(16vw,14vh); margin:0; color:#fff; }
      & .trio { display:flex; gap:2vw; }
      & .trio svg { width:min(18vw,12vh); height:auto; animation:am-float 1.6s infinite alternate; filter:drop-shadow(0 0 18px crimson); }
      & .trio svg:nth-child(2) { animation-delay:-1s; }
      @keyframes am-float { to { transform:translateY(-18px) rotate(10deg); } }`,
  },
  createGem() {
    const root = new T.Group();
    const g = new T.Group(); root.add(g);
    const mat = new T.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec3 n; varying vec3 v;varying vec3 p;
        void main(){p=position;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}`,
      fragmentShader: `varying vec3 n;varying vec3 v;varying vec3 p; uniform float t;
        void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(v))),2.);
        float shine=smoothstep(.92,1.,sin(p.y*8.+p.x*5.-t*3.));
        gl_FragColor=vec4(vec3(.86+.26*n.x,.025,.13)+vec3(.32,.23,.22)*(n.y+.6)+edge*.67+shine*.45,1.);}`,
    });
    const ruby = new T.Mesh(rubyGeo, mat); ruby.scale.y = 1.48; g.add(ruby);
    const h = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: 0xff0038, transparent: true, opacity: .68, depthWrite: false, blending: T.AdditiveBlending }));
    h.position.set(0, 0, .19); h.scale.setScalar(2.7); g.add(h);
    const dust = Array.from({ length: 24 }, () => { const m = new T.Mesh(dustGeo, new T.MeshBasicMaterial({ color: 0xff7086 })); g.add(m); return m; });
    let taken = 0, T0 = 0, now = 0, cb = null, fired = false;
    const phase = Math.random() * 5;
    return {
      group: root,
      update(t, dt) {
        now = t;
        let u = 0;
        if (taken) { u = Math.min((t - taken) * 1.5, 1.2); }
        g.position.y = Math.sin((t + phase) * 2) * .14;
        ruby.rotation.y = (t + phase) * 1.65; mat.uniforms.t.value = t + phase;
        if (taken) {
          g.position.y += u * .6; ruby.scale.set(Math.max(0, 1 - u * 1.8), Math.max(0, 1 - u * 1.8) * 1.48, Math.max(0, 1 - u * 1.8)); h.material.opacity = Math.max(0, .7 * (1 - u));
          if (u > .5 && !fired) { fired = true; cb && cb(); }
          if (u >= 1) g.visible = false;
        }
        dust.forEach((s, k) => {
          const a = k * 2.4 + t + phase, r = .52 + .14 * Math.sin(k) + u * 1.1;
          s.position.set(Math.sin(a) * r, ((k / 24 + t * .45) % 1 - .5) * (1.8 + u), Math.cos(a) * r);
          s.scale.setScalar(Math.max(0, 1 - u));
        });
      },
      collect(c) { if (taken) return; taken = now || 0.001; fired = false; cb = c; },
      reset() { taken = 0; g.visible = true; g.position.y = 0; ruby.scale.set(1, 1.48, 1); h.material.opacity = .68; },
    };
  },
  createVictory() { return { group: new T.Group(), update() {} }; },
};
