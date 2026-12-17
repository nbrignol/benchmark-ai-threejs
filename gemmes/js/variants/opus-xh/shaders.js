/* ==========================================================================
   The Lost Castle — GLSL shaders and material factories
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  // Star-shaped point sprite (soft core + 4 rays), shared by several particle systems.
  const STAR_FRAG = /* glsl */ `
    float starShape(vec2 pc) {
      vec2 p = pc * 2.0 - 1.0;
      float d = length(p);
      float core = exp(-d * d * 9.0);
      float rays = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.6) + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.6);
      return (core + rays * 0.7) * smoothstep(1.0, 0.55, d);
    }
  `;
  const DOT_FRAG = /* glsl */ `
    float dotShape(vec2 pc) {
      float d = length(pc * 2.0 - 1.0);
      float a = smoothstep(1.0, 0.0, d);
      return a * a;
    }
  `;

  const S = (LC.shaders = {});

  // ---------------------------------------------------------------------------
  // Magic gem: faceted ruby with view-dependent sparkle, sweeping band of light,
  // Fresnel rim and a pulsing glow (values > 1 feed the bloom pass).
  // ---------------------------------------------------------------------------
  S.gemMaterial = function (seed) {
    const THREE = window.THREE;
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: seed || 0 },
        uFlash: { value: 0 },
        uGlow: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vNormalL;
        varying vec3 vPosW;
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          vNormalL = normal;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPosW = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uSeed;
        uniform float uFlash;
        uniform float uGlow;
        varying vec3 vNormalW;
        varying vec3 vNormalL;
        varying vec3 vPosW;
        varying vec3 vLocal;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vPosW);
          float ndv = clamp(dot(N, V), 0.0, 1.0);
          // stable id per facet (object-space normal)
          float facet = hash(floor(vNormalL * 9.0 + 0.5) + uSeed);

          vec3 deep = vec3(0.10, 0.0, 0.012);
          vec3 ruby = vec3(0.78, 0.008, 0.035);
          vec3 glint = vec3(1.0, 0.55, 0.55);

          // light bouncing inside the stone: brightest at mid angles
          float internal = clamp(1.0 - abs(ndv - 0.55) * 1.7, 0.0, 1.0);
          internal *= internal;
          vec3 col = mix(deep, ruby, 0.18 + 0.82 * facet * internal);

          // fake environment: warm torch light reflected from above + a key highlight
          vec3 R = reflect(-V, N);
          float env = smoothstep(0.45, 1.0, R.y) * 0.7 + pow(max(0.0, dot(R, normalize(vec3(0.55, 0.45, 0.3)))), 14.0) * 1.8;
          col += vec3(0.95, 0.07, 0.09) * env * 0.5 * (0.35 + 0.65 * facet);

          // facets twinkle one after another
          float tw = pow(0.5 + 0.5 * sin(uTime * 3.2 + facet * 47.0), 18.0);
          col += glint * tw * 1.0 * (0.35 + 0.65 * ndv);

          // magic band sweeping up through the gem
          float bandPos = fract(uTime * 0.42 + uSeed * 0.37) * 1.3 - 0.75;
          float band = exp(-pow((vLocal.y - bandPos) * 10.0, 2.0));
          col += vec3(1.0, 0.05, 0.12) * band * 0.85;

          // rim
          float fres = pow(1.0 - ndv, 3.0);
          col += vec3(1.0, 0.02, 0.16) * fres * 1.1;

          col *= uGlow * (0.9 + 0.18 * sin(uTime * 2.3 + uSeed * 7.0));
          col += vec3(1.0, 0.45, 0.5) * uFlash * 2.6;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  };

  // ---------------------------------------------------------------------------
  // Stylised flame: wobbling lathe mesh, additive, colour gradient along height.
  // ---------------------------------------------------------------------------
  S.flameMaterial = function (colA, colB, intensity, height, seed) {
    const THREE = window.THREE;
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: seed || 0 },
        uHeight: { value: height },
        uColA: { value: new THREE.Color(colA) },
        uColB: { value: new THREE.Color(colB) },
        uIntensity: { value: intensity },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSeed;
        uniform float uHeight;
        varying float vH;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec3 p = position;
          float h = clamp(p.y / uHeight, 0.0, 1.0);
          vH = h;
          float w = sin(uTime * 9.0 + uSeed + p.y * 14.0) * 0.5 + sin(uTime * 13.7 + uSeed * 2.0 + p.y * 9.0) * 0.5;
          p.x += w * 0.16 * uHeight * h;
          p.z += cos(uTime * 11.0 + uSeed * 3.0 + p.y * 12.0) * 0.12 * uHeight * h;
          p.y *= 1.0 + 0.13 * sin(uTime * 7.3 + uSeed * 5.0) + 0.06 * sin(uTime * 17.0 + uSeed);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform float uIntensity;
        varying float vH;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float edge = pow(facing, 0.9);
          vec3 col = mix(uColA, uColB, smoothstep(0.05, 0.85, vH));
          float a = edge * (1.0 - smoothstep(0.5, 1.0, vH)) * smoothstep(0.0, 0.12, vH);
          gl_FragColor = vec4(col * uIntensity * a, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      ...LC.additiveBlend(),
    });
  };

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------
  function pointsMaterial(vertexShader, fragmentShader, uniforms) {
    const THREE = window.THREE;
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uTime: { value: 0 }, uScale: LC.pointScale }, uniforms),
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      ...LC.additiveBlend(),
    });
    return mat;
  }

  /** Sparkles orbiting a gem. Geometry: N points with attribute aSeed (vec4). */
  S.sparkleMaterial = function (color, size) {
    const THREE = window.THREE;
    return pointsMaterial(
      /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uScale;
        uniform float uSize;
        uniform float uRadius;
        varying float vA;
        void main() {
          float ang = aSeed.x * 6.2832 + uTime * (0.5 + aSeed.y * 0.9) * (aSeed.z > 0.5 ? 1.0 : -1.0);
          float rad = uRadius * (0.55 + aSeed.z * 0.6);
          float y = sin(uTime * (0.7 + aSeed.w) + aSeed.x * 12.0) * uRadius * 0.7;
          vec3 p = vec3(cos(ang) * rad, y, sin(ang) * rad);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.5 + 0.5 * sin(uTime * (3.0 + aSeed.y * 4.0) + aSeed.w * 30.0);
          vA = 0.25 + 0.75 * tw;
          gl_PointSize = uSize * (0.5 + 0.8 * tw) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      STAR_FRAG + /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vA;
        void main() {
          float a = starShape(gl_PointCoord);
          gl_FragColor = vec4(uColor * a * vA * uOpacity, 1.0);
        }
      `,
      {
        uSize: { value: size },
        uRadius: { value: 0.5 },
        uColor: { value: new THREE.Color(color).multiplyScalar(2.2) },
        uOpacity: { value: 1 },
      }
    );
  };

  /** Embers rising from a torch, fully animated on the GPU. */
  S.emberMaterial = function (color, size, rise, spread) {
    const THREE = window.THREE;
    return pointsMaterial(
      /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uScale;
        uniform float uSize;
        uniform float uRise;
        uniform float uSpread;
        varying float vA;
        void main() {
          float t = fract(uTime * (0.32 + aSeed.y * 0.45) + aSeed.x);
          vec3 p = position;
          p.y += t * uRise * (0.7 + aSeed.z * 0.6);
          p.x += sin(t * 6.0 + aSeed.z * 20.0) * uSpread * t;
          p.z += cos(t * 5.0 + aSeed.w * 20.0) * uSpread * t;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = (1.0 - t) * smoothstep(0.0, 0.08, t);
          gl_PointSize = uSize * (0.6 + aSeed.w * 0.8) * (1.0 - 0.5 * t) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      DOT_FRAG + /* glsl */ `
        uniform vec3 uColor;
        varying float vA;
        void main() {
          gl_FragColor = vec4(uColor * dotShape(gl_PointCoord) * vA, 1.0);
        }
      `,
      {
        uSize: { value: size },
        uRise: { value: rise },
        uSpread: { value: spread },
        uColor: { value: new THREE.Color(color).multiplyScalar(3) },
      }
    );
  };

  /** Pool of one-shot burst particles (CPU writes spawn data, GPU animates). */
  S.burstMaterial = function () {
    return pointsMaterial(
      /* glsl */ `
        attribute vec3 aVel;
        attribute vec3 aColor;
        attribute vec3 aInfo; // birth, life, size
        uniform float uTime;
        uniform float uScale;
        uniform float uGravity;
        uniform float uDrag;
        varying vec3 vColor;
        varying float vA;
        void main() {
          float age = uTime - aInfo.x;
          float k = age / aInfo.y;
          if (age < 0.0 || k > 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vA = 0.0;
            vColor = vec3(0.0);
            return;
          }
          vec3 disp = aVel * (1.0 - exp(-uDrag * age)) / uDrag;
          disp.y -= 0.5 * uGravity * age * age;
          vec4 mv = modelViewMatrix * vec4(position + disp, 1.0);
          vA = 1.0 - k * k;
          vColor = aColor;
          float tw = 0.75 + 0.25 * sin(age * 30.0 + aInfo.z * 50.0);
          gl_PointSize = aInfo.z * (1.0 - k * 0.6) * tw * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      STAR_FRAG + /* glsl */ `
        varying vec3 vColor;
        varying float vA;
        void main() {
          gl_FragColor = vec4(vColor * starShape(gl_PointCoord) * vA, 1.0);
        }
      `,
      { uGravity: { value: 1.2 }, uDrag: { value: 2.2 } }
    );
  };

  /** Slowly drifting dust motes. */
  S.dustMaterial = function (color, size, opacity) {
    const THREE = window.THREE;
    return pointsMaterial(
      /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uScale;
        uniform float uSize;
        varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * (0.05 + aSeed.y * 0.08);
          p.x += sin(t * 2.0 + aSeed.x * 30.0) * 0.6;
          p.y += sin(t * 1.3 + aSeed.z * 30.0) * 0.45;
          p.z += cos(t * 1.7 + aSeed.w * 30.0) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = 0.4 + 0.6 * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed.w) + aSeed.x * 40.0));
          vA *= smoothstep(16.0, 4.0, -mv.z);
          gl_PointSize = uSize * (0.5 + aSeed.z) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      DOT_FRAG + /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vA;
        void main() {
          gl_FragColor = vec4(uColor * dotShape(gl_PointCoord) * vA * uOpacity, 1.0);
        }
      `,
      { uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } }
    );
  };

  // ---------------------------------------------------------------------------
  // Volumetric-looking beam (cylinder): moonlight shaft and gem light pillar.
  // ---------------------------------------------------------------------------
  S.beamMaterial = function (color, opacity, height, fadeBottom, fadeTop) {
    const THREE = window.THREE;
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
        uHeight: { value: height },
        uFadeBottom: { value: fadeBottom },
        uFadeTop: { value: fadeTop },
      },
      vertexShader: /* glsl */ `
        uniform float uHeight;
        varying float vY;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vY = position.y / uHeight + 0.5;
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uFadeBottom;
        uniform float uFadeTop;
        varying float vY;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float e = abs(dot(normalize(vN), normalize(vV)));
          e = e * e;
          float fade = smoothstep(0.0, uFadeBottom, vY) * smoothstep(1.0, 1.0 - uFadeTop, vY);
          float streak = 0.72 + 0.28 * sin(vUv.x * 43.0 + uTime * 0.35) * sin(vUv.x * 17.0 - uTime * 0.22 + vY * 2.0);
          gl_FragColor = vec4(uColor * e * fade * streak * uOpacity, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...LC.additiveBlend(),
    });
  };

  // ---------------------------------------------------------------------------
  // Flat decals (planes with uv in [0,1])
  // ---------------------------------------------------------------------------
  const DECAL_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  function decal(fragmentShader, uniforms) {
    const THREE = window.THREE;
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({ uTime: { value: 0 }, uOpacity: { value: 1 } }, uniforms),
      vertexShader: DECAL_VERT,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      ...LC.additiveBlend(),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }

  /** Magic rune circle drawn on the floor under each gem. */
  S.runeMaterial = function (color) {
    const THREE = window.THREE;
    return decal(
      /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ring1 = smoothstep(0.035, 0.0, abs(r - 0.88));
          float ring2 = smoothstep(0.022, 0.0, abs(r - 0.70));
          // rune marks rotating between the two rings
          vec2 q = rot(uTime * 0.25) * p;
          float a = atan(q.y, q.x);
          float f = fract(a * 12.0 / 6.2832);
          float band = step(0.73, r) * step(r, 0.85);
          float marks = band * (smoothstep(0.12, 0.06, abs(f - 0.5)) + step(0.8, fract(f * 3.0 + 0.1)) * 0.5);
          // counter-rotating diamond + star
          vec2 d = rot(-uTime * 0.4) * p;
          float diamond = smoothstep(0.025, 0.0, abs(abs(d.x) + abs(d.y) - 0.58));
          vec2 d2 = rot(0.7854) * d;
          float diamond2 = smoothstep(0.02, 0.0, abs(abs(d2.x) + abs(d2.y) - 0.58));
          float glow = exp(-r * r * 4.0) * 0.35;
          float m = ring1 + ring2 * 0.8 + marks * 0.9 + (diamond + diamond2) * 0.6 + glow;
          m *= smoothstep(1.0, 0.92, r);
          m *= 0.75 + 0.25 * sin(uTime * 2.1);
          gl_FragColor = vec4(uColor * m * uOpacity, 1.0);
        }
      `,
      { uColor: { value: new THREE.Color(color).multiplyScalar(1.6) } }
    );
  };

  /** Hovered floor slab: glowing square frame with corner accents. */
  S.tileMaterial = function (color) {
    const THREE = window.THREE;
    return decal(
      /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = abs(vUv * 2.0 - 1.0);
          float m = max(p.x, p.y);
          float frame = smoothstep(0.80, 0.9, m) * smoothstep(1.0, 0.93, m);
          float corner = step(0.62, min(p.x, p.y)) * smoothstep(1.0, 0.9, m) * 0.9;
          float fill = 0.10 * (1.0 - m);
          float pulse = 0.8 + 0.2 * sin(uTime * 5.0);
          gl_FragColor = vec4(uColor * (frame * 0.9 + corner + fill) * pulse * uOpacity, 1.0);
        }
      `,
      { uColor: { value: new THREE.Color(color).multiplyScalar(0.85) } }
    );
  };

  /** Destination marker: rings converging to the slab centre. */
  S.destMaterial = function (color) {
    const THREE = window.THREE;
    return decal(
      /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float m = 0.0;
          for (int i = 0; i < 2; i++) {
            float ph = fract(uTime * 0.9 + float(i) * 0.5);
            float rr = mix(0.95, 0.15, ph);
            m += smoothstep(0.06, 0.0, abs(r - rr)) * sin(ph * 3.1416);
          }
          float dotc = smoothstep(0.16, 0.08, r);
          float diamond = smoothstep(0.03, 0.0, abs(abs(p.x) + abs(p.y) - 0.95)) * 0.6;
          gl_FragColor = vec4(uColor * (m + dotc + diamond) * uOpacity, 1.0);
        }
      `,
      { uColor: { value: new THREE.Color(color).multiplyScalar(1.6) } }
    );
  };

  /** Expanding shock-wave ring (gem pickup). */
  S.shockMaterial = function (color) {
    const THREE = window.THREE;
    return decal(
      /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uProgress;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float k = uProgress;
          float ring = smoothstep(0.12 * (1.0 - k) + 0.02, 0.0, abs(r - k * 0.95));
          float inner = smoothstep(k * 0.95, 0.0, r) * 0.25 * (1.0 - k);
          gl_FragColor = vec4(uColor * (ring + inner) * (1.0 - k) * uOpacity, 1.0);
        }
      `,
      { uProgress: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(2.5) } }
    );
  };

  /** Rotating light rays behind the victory gems. */
  S.starburstMaterial = function () {
    const THREE = window.THREE;
    const m = decal(
      /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float rays = pow(0.5 + 0.5 * sin(a * 12.0 + uTime * 0.35), 7.0);
          rays += 0.6 * pow(0.5 + 0.5 * sin(a * 7.0 - uTime * 0.22 + 1.3), 10.0);
          float fall = exp(-r * 2.6);
          float core = exp(-r * r * 18.0) * 0.25;
          vec3 col = mix(vec3(0.7, 0.04, 0.12), vec3(1.0, 0.5, 0.22), clamp(rays * 0.8, 0.0, 1.0));
          gl_FragColor = vec4(col * ((rays * 0.7 + 0.2) * fall + core) * uOpacity, 1.0);
        }
      `,
      {}
    );
    m.polygonOffset = false;
    return m;
  };

  /** Night sky seen through the broken ceiling of the crypt. */
  S.skyMaterial = function () {
    const THREE = window.THREE;
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: DECAL_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 col = mix(vec3(0.05, 0.07, 0.16), vec3(0.16, 0.2, 0.42), smoothstep(1.2, 0.0, length(vUv - vec2(0.7, 0.3)) * 1.6));
          vec2 g = vUv * 14.0;
          vec2 id = floor(g);
          float h = hash(id);
          vec2 c = fract(g) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
          float star = step(0.72, h) * smoothstep(0.09, 0.0, length(c)) * (0.6 + 0.4 * sin(uTime * 2.0 + h * 40.0));
          col += vec3(0.9, 0.95, 1.0) * star * 2.0;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  };

  // ---------------------------------------------------------------------------
  // Post-processing: vignette, gentle colour grade (cool shadows) and film grain.
  // Runs in linear HDR before OutputPass applies tone mapping + sRGB.
  // ---------------------------------------------------------------------------
  S.gradePass = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uVignette: { value: 0.42 },
      uAspect: { value: 1 },
    },
    vertexShader: DECAL_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uVignette;
      uniform float uAspect;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 p = (vUv - 0.5) * vec2(max(uAspect, 1.0), max(1.0 / uAspect, 1.0));
        float v = smoothstep(0.95, 0.25, length(p));
        c.rgb *= mix(1.0 - uVignette, 1.0, v);
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(c.rgb * vec3(0.92, 0.95, 1.06) + vec3(0.001, 0.0015, 0.004), c.rgb, smoothstep(0.0, 0.25, l));
        float n = fract(sin(dot(vUv * vec2(12.9898, 78.233) + fract(uTime) * 7.0, vec2(1.0, 1.0))) * 43758.5453);
        c.rgb += (n - 0.5) * 0.010;
        gl_FragColor = c;
      }
    `,
  };
})();
