/* The Lost Castle — shaders: every custom GLSL material lives here.
   All colours are written in linear HDR: values above 1 are picked up by the bloom pass. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const S = (LC.shaders = {});

  /* ------------------------------------------------------------------ noise */
  const NOISE = /* glsl */ `
    float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float hash31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vnoise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      return mix(
        mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
        f.z);
    }
    float fbm(vec3 p) {
      float a = .5, s = 0.;
      for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.02 + vec3(7.1, 3.3, 5.7); a *= .5; }
      return s;
    }
  `;

  const UV_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `;

  /** Options shared by every additive "light" layer. */
  const additive = (extra) =>
    Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, extra);

  /* -------------------------------------------------------------------- gem */
  // Two passes share this shader: back faces first (the far facets seen through the stone),
  // then translucent front faces. Inside: a refracted look-up into animated noise ("inner fire"),
  // one tone per facet, world-space glints that flash as the gem turns, and a Fresnel rim.
  const GEM_VERT = /* glsl */ `
    varying vec3 vPosL, vNrmL, vPosW, vNrmW, vViewL;
    void main() {
      vPosL = position;
      vNrmL = normal;
      vec4 wp = modelMatrix * vec4(position, 1.);
      vPosW = wp.xyz;
      vNrmW = normalize(mat3(modelMatrix) * normal);
      vec3 camL = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
      vViewL = camL - position;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const GEM_FRAG = /* glsl */ `
    uniform float uTime, uSeed, uEnergy, uAlpha, uBack;
    varying vec3 vPosL, vNrmL, vPosW, vNrmW, vViewL;
    ${NOISE}
    void main() {
      float flip = mix(1., -1., uBack);
      vec3 N = normalize(vNrmL) * flip;
      vec3 V = normalize(vViewL);
      float ndv = clamp(dot(N, V), 0., 1.);
      float fres = pow(max(1. - ndv, 0.), 2.6);
      float fid = hash31(floor(normalize(vNrmL) * 4. + .5) + uSeed);

      vec3 R = refract(-V, N, .64);
      vec3 q = vPosL * 1.5 + R * .8;
      float t = uTime * .4;
      float n1 = fbm(q * 1.7 + vec3(0., -t, t * .6) + uSeed * 9.);
      float n2 = vnoise(q * 4.6 - vec3(t * 1.3, 0., t) + fid * 5.);
      float fire = smoothstep(.3, .78, n1);
      float core = exp(-dot(q.xz, q.xz) * 1.9) * (.65 + .35 * sin(uTime * 2.3 + uSeed * 6.));

      // the body stays below 1 so the tone mapping keeps it ruby red; only glints and the rim go HDR
      const vec3 DEEP = vec3(.1, .0, .012);
      const vec3 MID = vec3(.72, .012, .04);
      const vec3 HOT = vec3(1.45, .13, .11);
      vec3 col = mix(DEEP, MID, fire);
      col += HOT * core * .42;
      col += MID * n2 * n2 * .55;
      col *= .68 + .64 * fid;

      vec3 Nw = normalize(vNrmW) * flip;
      vec3 Vw = normalize(cameraPosition - vPosW);
      vec3 Rw = reflect(-Vw, Nw);
      float g = pow(max(dot(Rw, normalize(vec3(.35, .85, .4))), 0.), 48.)
              + pow(max(dot(Rw, normalize(vec3(-.6, .5, -.55))), 0.), 48.)
              + pow(max(dot(Rw, normalize(vec3(.1, -.4, .9))), 0.), 64.) * .7;
      float tw = smoothstep(.9, 1., sin(uTime * 1.7 + fid * 43.) * .5 + .5);

      col *= uEnergy;
      if (uBack > .5) {
        col = col * 1.1 + HOT * tw * .3;
        gl_FragColor = vec4(col, uAlpha);
      } else {
        col += HOT * fres * .7;
        col += vec3(2.6, 1.1, 1.0) * g;
        col += vec3(1.7, .62, .56) * tw * .5;
        float a = mix(.8, 1., clamp(fres + g + tw * .4, 0., 1.));
        gl_FragColor = vec4(col, a * uAlpha);
      }
    }
  `;
  /** @param {{back:boolean, seed:number, overlay?:boolean}} o  overlay = drawn on top of the world (end screen). */
  S.gem = function (o) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: LC.time,
        uSeed: { value: o.seed },
        uEnergy: { value: 1 },
        uAlpha: { value: 1 },
        uBack: { value: o.back ? 1 : 0 },
      },
      vertexShader: GEM_VERT,
      fragmentShader: GEM_FRAG,
      side: o.back ? THREE.BackSide : THREE.FrontSide,
      transparent: !o.back || !!o.overlay,
      depthTest: !o.overlay,
      depthWrite: !!o.back && !o.overlay,
    });
  };

  /* ------------------------------------------------------------------- aura */
  S.aura = function (o) {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uSeed: { value: o.seed || 0 },
          uIntensity: { value: 1 },
          uRays: { value: o.rays === undefined ? 1 : o.rays },
          uColor: { value: new THREE.Color().setRGB(1.0, 0.07, 0.1) },
        },
        vertexShader: UV_VERT,
        fragmentShader: /* glsl */ `
          uniform float uTime, uSeed, uIntensity, uRays;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2. - 1.;
            float r = length(p);
            float a = atan(p.y, p.x);
            float glow = (exp(-r * r * 7.) * .46 + exp(-r * 3.2) * .2) * smoothstep(.0, .34, r);
            float rays = pow(max(.5 + .5 * sin(a * 6. + uTime * .45 + sin(a * 3. - uTime * .3) * 1.5 + uSeed), 0.), 3.);
            rays += pow(max(.5 + .5 * sin(a * 11. - uTime * .33 + uSeed * 3.), 0.), 4.) * .6;
            float mask = smoothstep(1., .12, r) * smoothstep(.02, .3, r);
            float v = glow + rays * mask * .26 * uRays;
            v *= smoothstep(1., .55, r);
            v *= .86 + .14 * sin(uTime * 2.1 + uSeed * 10.);
            gl_FragColor = vec4(uColor * v * uIntensity, 1.);
          }
        `,
        depthTest: !o.overlay,
      })
    );
  };

  /* ------------------------------------------------------------ rune circle */
  S.runes = function (o) {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uSeed: { value: o.seed || 0 },
          uIntensity: { value: 1 },
          uBurn: { value: 0 },
          uColor: { value: new THREE.Color().setRGB(1.5, 0.1, 0.12) },
        },
        vertexShader: UV_VERT,
        fragmentShader: /* glsl */ `
          uniform float uTime, uSeed, uIntensity, uBurn;
          uniform vec3 uColor;
          varying vec2 vUv;
          ${NOISE}
          float ring(float r, float r0, float w) { return smoothstep(w, 0., abs(r - r0)); }
          float ngon(vec2 p, float n, float rot) {
            float a = atan(p.y, p.x) + rot;
            float s = 6.2831853 / n;
            return cos(floor(.5 + a / s) * s - a) * length(p);
          }
          void main() {
            vec2 p = vUv * 2. - 1.;
            float r = length(p);
            float a = atan(p.y, p.x);
            float t = uTime;
            float v = ring(r, .93, .016) + ring(r, .8, .011) + ring(r, .43, .012);
            // dashes turning between the two outer rings
            float seg = abs(fract((a + t * .22) / 6.2831853 * 28.) - .5);
            v += smoothstep(.16, .08, seg) * step(.815, r) * step(r, .915) * .7;
            // band of rune-like marks turning the other way
            float ang = (a - t * .12) / 6.2831853 * 14.;
            float id = floor(ang);
            vec2 c = vec2(fract(ang) - .5, (r - .615) / .145);
            float inBand = step(abs(c.y), 1.);
            float h1 = hash11(id * 7.31 + uSeed), h2 = hash11(id * 3.17 + 5. + uSeed), h3 = hash11(id * 11.9 + 2. + uSeed);
            float g = smoothstep(.07, .03, abs(c.x)) * step(abs(c.y), .8);
            g = max(g, smoothstep(.16, .08, abs(c.y - (h1 - .5) * 1.2)) * step(abs(c.x), .26) * step(.35, h2));
            g = max(g, smoothstep(.09, .04, abs(c.x - c.y * .28 * sign(h3 - .5) - .16)) * step(abs(c.y), .8) * step(.55, h3));
            v += g * inBand * .85;
            // two counter-rotating triangles
            float tri1 = ngon(p, 3., t * .2);
            float tri2 = ngon(p, 3., -t * .2 + 3.14159);
            v += (smoothstep(.014, 0., abs(tri1 - .215)) + smoothstep(.014, 0., abs(tri2 - .215))) * step(r, .44) * .9;
            v += exp(-r * r * 14.) * .5;
            v *= .8 + .2 * sin(t * 2.4 + r * 9.);
            // burnt away when the gem is taken
            float n = fbm(vec3(p * 3.2, uSeed));
            float edge = uBurn * 1.5 - (1. - r) * .35 - n * .5;
            v *= smoothstep(.12, 0., edge);
            v += smoothstep(.1, 0., abs(edge)) * step(0.001, uBurn) * step(r, 1.) * 2.2 * (1. - uBurn);
            gl_FragColor = vec4(uColor * v * uIntensity * smoothstep(1., .96, r), 1.);
          }
        `,
      })
    );
  };

  /* --------------------------------------------------------- orbiting sparks */
  S.sparks = function (o) {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uPx: LC.pointScale,
          uBurst: { value: 0 },
          uIntensity: { value: 1 },
          uColor: { value: new THREE.Color().setRGB(2.4, 0.45, 0.4) },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aOrbit;   // phase, radius, speed, height
          attribute float aSize;
          uniform float uTime, uPx, uBurst;
          varying float vAlpha;
          void main() {
            float ang = aOrbit.x + uTime * aOrbit.z;
            float rad = aOrbit.y * (1. + uBurst * 4.5);
            vec3 p = vec3(cos(ang) * rad, aOrbit.w + sin(uTime * 1.3 + aOrbit.x * 3.) * .1 + uBurst * aOrbit.w * 2., sin(ang) * rad);
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            float tw = .55 + .45 * sin(uTime * 5. + aOrbit.x * 17.);
            gl_PointSize = aSize * uPx / -mv.z * tw;
            vAlpha = tw * (1. - uBurst);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - .5);
            float a = smoothstep(.5, 0., d);
            gl_FragColor = vec4(uColor * a * a * vAlpha * uIntensity, 1.);
          }
        `,
        depthTest: !o || !o.overlay,
      })
    );
  };

  /* ---------------------------------------------------------- collect burst */
  S.burst = function (o) {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uT: { value: -1 },
          uPx: LC.pointScale,
          uGravity: { value: o && o.gravity !== undefined ? o.gravity : 1.1 },
          uColor: { value: new THREE.Color().setRGB(3.0, 0.55, 0.42) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aDir;
          attribute vec3 aData;    // speed, life, size
          uniform float uT, uPx, uGravity;
          varying float vAlpha;
          void main() {
            float k = clamp(uT / aData.y, 0., 1.);
            vec3 p = aDir * aData.x * (1. - exp(-3.2 * uT)) / 3.2;
            p.y -= uGravity * uT * uT * .5;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_PointSize = aData.z * uPx / -mv.z * (1. - k * .7);
            vAlpha = uT < 0. ? 0. : pow(max(1. - k, 0.), 1.4);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - .5);
            float a = smoothstep(.5, 0., d);
            gl_FragColor = vec4(mix(uColor, vec3(3., 2.2, 1.8), a * a * a) * a * vAlpha, 1.);
          }
        `,
        depthTest: !o || !o.overlay,
      })
    );
  };

  /* --------------------------------------------------------------- shockwave */
  S.shock = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color().setRGB(2.2, 0.3, 0.3) } },
        vertexShader: UV_VERT,
        fragmentShader: /* glsl */ `
          uniform float uT;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float r = length(vUv * 2. - 1.);
            float k = 1. - pow(clamp(1. - uT, 0., 1.), 3.);
            float w = smoothstep(.1, 0., abs(r - k * .95)) + smoothstep(.35, 0., k * .95 - r) * step(r, k * .95) * .25;
            gl_FragColor = vec4(uColor * w * (1. - uT) * (1. - uT), 1.);
          }
        `,
      })
    );
  };

  /* ------------------------------------------------------- column of light */
  S.beam = function (o) {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uIntensity: { value: 1 },
          uColor: { value: new THREE.Color().setRGB(1.0, 0.08, 0.1) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uIntensity;
          uniform vec3 uColor;
          varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() {
            float facing = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), 2.2);
            float h = pow(clamp(1. - vUv.y, 0., 1.), 1.6);
            float streak = .75 + .25 * sin(vUv.x * 50. + uTime * .8) * sin(vUv.y * 9. - uTime * 1.6);
            gl_FragColor = vec4(uColor * facing * h * streak * .34 * uIntensity, 1.);
          }
        `,
        side: THREE.DoubleSide,
      })
    );
  };

  /* ------------------------------------------------------------------ flame */
  // Low-poly teardrop wobbling in the vertex shader; flat facets come from screen-space derivatives.
  S.flame = function (o) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: LC.time,
        uPhase: { value: o.phase || 0 },
        uBase: { value: new THREE.Color().setRGB(...o.base) },
        uTip: { value: new THREE.Color().setRGB(...o.tip) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uPhase;
        varying float vH; varying vec3 vView;
        void main() {
          vec3 p = position;
          float h = uv.y;
          vH = h;
          float t = uTime * 6.2 + uPhase;
          float sway = h * h;
          p.x += (sin(t + h * 5.) * .34 + sin(t * 1.7 + 1.3) * .2) * sway * .22;
          p.z += cos(t * 1.3 + h * 4.) * .3 * sway * .22;
          p.y *= 1. + sin(t * 2.1) * .09 + sin(t * 3.3 + 2.) * .06;
          p.xz *= 1. + sin(t * 2.7 + h * 5.) * .08;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          vView = mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBase, uTip;
        varying float vH; varying vec3 vView;
        void main() {
          vec3 n = cross(dFdx(vView), dFdy(vView));
          float nl = length(n);
          float facing = nl > 1e-10 ? abs(n.z) / nl : 1.;
          vec3 c = mix(uBase, uTip, smoothstep(.05, .95, vH));
          c *= .72 + .5 * facing;
          gl_FragColor = vec4(c, 1.);
        }
      `,
    });
  };

  /* ----------------------------------------------------------------- embers */
  S.embers = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: { uTime: LC.time, uPx: LC.pointScale },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;   // phase, speed, size
          uniform float uTime, uPx;
          varying float vAlpha;
          void main() {
            float life = fract(uTime * aSeed.y + aSeed.x);
            vec3 p = position + vec3(
              sin(life * 7. + aSeed.x * 40.) * .1 * life,
              life * (.7 + aSeed.x * .7),
              cos(life * 5. + aSeed.x * 23.) * .1 * life);
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            vAlpha = sin(life * 3.14159) * (.6 + .4 * sin(uTime * 20. + aSeed.x * 50.));
            gl_PointSize = aSeed.z * uPx / -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - .5);
            float a = smoothstep(.5, .1, d);
            gl_FragColor = vec4(vec3(3., 1.1, .25) * a * vAlpha, 1.);
          }
        `,
      })
    );
  };

  /* ------------------------------------------------------------------- dust */
  // Motes drifting in a box that wraps around the camera, so a few hundred points fill the whole level.
  S.dust = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uPx: LC.pointScale,
          uCam: { value: new THREE.Vector3() },
          uBox: { value: new THREE.Vector3(14, 4.2, 14) },
          uColor: { value: new THREE.Color().setRGB(1.0, 0.82, 0.6) },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uPx;
          uniform vec3 uCam, uBox;
          varying float vAlpha;
          void main() {
            vec3 p = position * uBox;
            p.x += sin(uTime * .13 + position.y * 31.) * .5 + uTime * .03;
            p.y += sin(uTime * .1 + position.x * 27.) * .3 - uTime * .015;
            p.z += cos(uTime * .11 + position.z * 19.) * .5;
            p.xz = mod(p.xz - uCam.xz + uBox.xz * .5, uBox.xz) - uBox.xz * .5 + uCam.xz;
            p.y = mod(p.y, uBox.y) + .1;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            float dist = -mv.z;
            float edge = 1. - smoothstep(uBox.x * .32, uBox.x * .5, length(p.xz - uCam.xz));
            vAlpha = edge * smoothstep(.3, 1.2, dist) * (.35 + .65 * sin(uTime * .9 + position.x * 90.) * sin(uTime * .7 + position.z * 70.));
            gl_PointSize = (.012 + position.y * .02) * uPx / dist;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - .5);
            float a = smoothstep(.5, 0., d);
            gl_FragColor = vec4(uColor * a * max(vAlpha, 0.) * .5, 1.);
          }
        `,
      })
    );
  };

  /* ------------------------------------------------------------ tile marker */
  S.marker = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: {
          uTime: LC.time,
          uAlpha: { value: 0 },
          uBlocked: { value: 0 },
          uPulse: { value: 0 },
          uColor: { value: new THREE.Color().setRGB(1.6, 1.05, 0.42) },
        },
        vertexShader: UV_VERT,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAlpha, uBlocked, uPulse;
          uniform vec3 uColor;
          varying vec2 vUv;
          float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
          void main() {
            vec2 p = vUv * 2. - 1.;
            float d = sdBox(p, vec2(.84), .14);
            float line = smoothstep(.055, 0., abs(d));
            float corner = step(.4, abs(p.x)) * step(.4, abs(p.y));
            float v = line * (.22 + .78 * corner);
            v += smoothstep(0., -.84, d) * .07 * (1. + .5 * sin(uTime * 3.));
            float k = fract(uTime * .7);
            float r = length(p);
            v += smoothstep(.06, 0., abs(r - k * .7)) * (1. - k) * .55 * uPulse;
            v += smoothstep(.16, 0., r) * .6 * uPulse;
            // blocked: a quiet cross
            float cross = min(abs(p.x - p.y), abs(p.x + p.y)) * .7071;
            float x = smoothstep(.05, 0., cross) * step(max(abs(p.x), abs(p.y)), .3);
            vec3 col = mix(uColor * v, vec3(.5, .42, .5) * (line * .35 + x * .9), uBlocked);
            gl_FragColor = vec4(col * uAlpha, 1.);
          }
        `,
      })
    );
  };

  /* -------------------------------------------------------------- moon shaft */
  S.shaft = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: { uTime: LC.time, uColor: { value: new THREE.Color().setRGB(0.42, 0.6, 1.25) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vW;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.);
            vW = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv; varying vec3 vW;
          ${NOISE}
          void main() {
            float side = smoothstep(0., .28, vUv.x) * smoothstep(1., .72, vUv.x);
            float along = pow(clamp(1. - vUv.y, 0., 1.), 1.3) * smoothstep(0., .08, vUv.y);
            float n = fbm(vec3(vW.x * 1.3, vW.y * .7 - uTime * .05, vW.z * 1.3 + uTime * .03));
            float streak = .6 + .4 * sin(vUv.x * 26. + n * 5.);
            gl_FragColor = vec4(uColor * side * along * (.45 + n * .9) * streak * .13, 1.);
          }
        `,
        side: THREE.DoubleSide,
      })
    );
  };

  /* --------------------------------------------------------- victory sparkles */
  S.confetti = function () {
    return new THREE.ShaderMaterial(
      additive({
        uniforms: { uTime: LC.time, uPx: LC.pointScale, uAlpha: { value: 0 }, uBox: { value: new THREE.Vector3(4, 3, 1.4) } },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed;
          uniform float uTime, uPx, uAlpha;
          uniform vec3 uBox;
          varying float vAlpha; varying float vHue;
          void main() {
            vec3 p = (position - .5) * uBox;
            p.y = mod(p.y + uTime * (.12 + aSeed.y * .22) + uBox.y * .5, uBox.y) - uBox.y * .5;
            p.x += sin(uTime * (.6 + aSeed.x) + aSeed.z * 30.) * .12;
            p.z -= 2.3;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            float tw = pow(max(.5 + .5 * sin(uTime * (2. + aSeed.z * 4.) + aSeed.x * 60.), 0.), 3.);
            vAlpha = uAlpha * (.15 + .85 * tw) * smoothstep(uBox.y * .5, uBox.y * .3, abs(p.y));
            vHue = aSeed.x;
            gl_PointSize = (.012 + aSeed.y * .03) * uPx / -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha; varying float vHue;
          void main() {
            vec2 c = gl_PointCoord - .5;
            float d = length(c);
            float star = smoothstep(.5, 0., d) * (.4 + .6 * smoothstep(.12, 0., min(abs(c.x), abs(c.y))));
            vec3 col = mix(vec3(3., .5, .45), vec3(3., 2.1, 1.), step(.55, vHue));
            gl_FragColor = vec4(col * star * vAlpha, 1.);
          }
        `,
        depthTest: false,
      })
    );
  };

  /* ------------------------------------------------------- final screen pass */
  S.finalPass = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: LC.time,
      uFlash: { value: 0 },
      uVignette: { value: 1 },
      uRes: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime, uFlash, uVignette;
      uniform vec2 uRes;
      varying vec2 vUv;
      float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        c = clamp(c, 0., 64.);
        vec2 q = vUv - .5;
        float r2 = dot(q, q);
        float vig = 1. - smoothstep(.12, .62, r2) * .78;
        c *= mix(1., vig, uVignette);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(c, c * vec3(1.07, 1., .92), smoothstep(.15, 1.2, l));   // warm highlights
        c += vec3(.0025, .0045, .011) * (1. - smoothstep(0., .25, l));   // blue in the shadows
        c += vec3(1.3, .13, .16) * uFlash * (.18 + r2 * 2.4);            // gem flash
        c += (hash(vUv * uRes + fract(uTime) * 91.7) - .5) * .014 * (.4 + l);
        gl_FragColor = vec4(max(c, 0.), 1.);
      }
    `,
  };

  /* --------------------------------------------------------- canvas textures */
  let glowTex = null;
  /** Soft round glow used by additive sprites (flames, candles, window). */
  S.glowTexture = function () {
    if (glowTex) return glowTex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,.55)');
    grad.addColorStop(0.45, 'rgba(255,255,255,.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    return glowTex;
  };

  /** Light cookie for the moon spot: a gothic window with its mullions. */
  S.windowCookie = function () {
    const n = 256;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, n, n);
    try { g.filter = 'blur(3px)'; } catch (e) { /* optional */ }
    g.fillStyle = '#fff';
    const pane = (x0, x1) => {
      const w = x1 - x0, top = 70, bottom = 226;
      g.beginPath();
      g.moveTo(x0, bottom);
      g.lineTo(x0, top + w * 0.6);
      g.quadraticCurveTo(x0, top, (x0 + x1) / 2, top - w * 0.55);
      g.quadraticCurveTo(x1, top, x1, top + w * 0.6);
      g.lineTo(x1, bottom);
      g.closePath();
      g.fill();
    };
    pane(62, 120);
    pane(136, 194);
    g.beginPath();
    g.arc(128, 38, 15, 0, Math.PI * 2);
    g.fill();
    // horizontal bars
    g.fillStyle = '#000';
    g.fillRect(50, 120, 160, 7);
    g.fillRect(50, 172, 160, 7);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
})();
