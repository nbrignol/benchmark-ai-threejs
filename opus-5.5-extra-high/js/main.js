/* ==========================================================================
   The Lost Castle — bootstrap, render pipeline and game flow
   menu → (fade) → game → victory → (fade) → game ...
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  boot();

  async function boot() {
    LC.ui.init();
    let mods;
    try {
      mods = await Promise.all([
        import('three'),
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/Pass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/ShaderPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
        import('three/addons/utils/BufferGeometryUtils.js'),
      ]);
    } catch (e) {
      console.error(e);
      // Blocked or unreachable source: reload with the next CDN of the list in index.html.
      const cdn = LC.cdn;
      if (cdn && cdn.index + 1 < cdn.count) {
        console.warn(`Three.js could not be loaded from ${cdn.name}: trying the next CDN.`);
        const url = new URL(location.href);
        url.searchParams.set('cdn', String(cdn.index + 1));
        location.replace(url.href);
        return;
      }
      LC.ui.showError('Impossible de charger Three.js depuis les CDN (jsDelivr, unpkg, esm.sh). Vérifiez votre connexion internet, ou qu’un bloqueur de contenu ne les bloque pas, puis rechargez la page.');
      return;
    }
    window.THREE = mods[0];
    LC.addons = {
      EffectComposer: mods[1].EffectComposer,
      Pass: mods[2].Pass,
      FullScreenQuad: mods[2].FullScreenQuad,
      UnrealBloomPass: mods[3].UnrealBloomPass,
      ShaderPass: mods[4].ShaderPass,
      OutputPass: mods[5].OutputPass,
      mergeGeometries: mods[6].mergeGeometries,
      mergeVertices: mods[6].mergeVertices,
    };
    try {
      start();
    } catch (e) {
      console.error(e);
      LC.ui.showError('Le donjon n’a pas pu être construit (WebGL 2 est nécessaire). ' + (e && e.message ? e.message : ''));
    }
  }

  /**
   * First pass of the chain: renders the 3D scene into its own multisampled
   * target, optionally composites the victory overlay on top (darkening the
   * dungeon behind it), and writes the result for the post-processing passes.
   * (Keeping MSAA inside this pass avoids additive passes blending onto an
   * invalidated multisample buffer.)
   */
  function makeScenePass(samples) {
    const THREE = window.THREE;
    const { Pass, FullScreenQuad } = LC.addons;
    class ScenePass extends Pass {
      constructor() {
        super();
        this.needsSwap = true;
        this.scene = null;
        this.camera = null;
        this.overlayScene = null;
        this.overlayCamera = null;
        this.veil = 0;
        const opts = { type: THREE.HalfFloatType, samples };
        this.rt = new THREE.WebGLRenderTarget(1, 1, opts);
        this.ort = new THREE.WebGLRenderTarget(1, 1, opts);
        this.oldClear = new THREE.Color();
        this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
          uniforms: { tBase: { value: null }, tOver: { value: null }, uVeil: { value: 0 }, uOver: { value: 0 } },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: [
            'uniform sampler2D tBase; uniform sampler2D tOver; uniform float uVeil; uniform float uOver; varying vec2 vUv;',
            'void main() {',
            '  vec3 c = texture2D(tBase, vUv).rgb * (1.0 - uVeil);',
            '  if (uOver > 0.5) {',
            '    vec4 o = texture2D(tOver, vUv);',
            '    c = c * (1.0 - clamp(o.a, 0.0, 1.0)) + o.rgb;',
            '  }',
            '  gl_FragColor = vec4(c, 1.0);',
            '}',
          ].join('\n'),
          depthTest: false,
          depthWrite: false,
        }));
      }
      setSize(w, h) { this.rt.setSize(w, h); this.ort.setSize(w, h); }
      render(renderer, writeBuffer) {
        renderer.setRenderTarget(this.rt);
        renderer.render(this.scene, this.camera);
        const u = this.quad.material.uniforms;
        u.tBase.value = this.rt.texture;
        u.uVeil.value = this.veil;
        u.uOver.value = 0;
        if (this.overlayScene) {
          renderer.getClearColor(this.oldClear);
          const a = renderer.getClearAlpha();
          renderer.setClearColor(0x000000, 0);
          renderer.setRenderTarget(this.ort);
          renderer.render(this.overlayScene, this.overlayCamera);
          renderer.setClearColor(this.oldClear, a);
          u.tOver.value = this.ort.texture;
          u.uOver.value = 1;
        }
        renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
        this.quad.render(renderer);
      }
    }
    return new ScenePass();
  }

  function start() {
    const THREE = window.THREE;
    const ui = LC.ui;
    const audio = LC.audio;
    const canvas = ui.el.canvas;
    const P = LC.params;

    // ---- renderer --------------------------------------------------------
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.toneMapping = P.has('neutral') ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // lights and geometry never move: shadow maps are rendered once per scene
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    if (P.has('noshadow')) renderer.shadowMap.enabled = false;
    const maxPR = LC.isMobile ? 1.5 : 2;

    // ---- scenes ------------------------------------------------------------
    const level = new LC.Level(LC.MAP);
    const menu = LC.buildMenu();
    const world = LC.buildWorld(level);
    const victory = new LC.Victory();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 90);

    // ---- post-processing ---------------------------------------------------------
    const composer = new LC.addons.EffectComposer(renderer);
    const scenePass = makeScenePass(LC.isMobile ? 2 : 4);
    scenePass.scene = menu.scene;
    scenePass.camera = menu.camera;
    composer.addPass(scenePass);
    const bloom = new LC.addons.UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.5, 0.72);
    composer.addPass(bloom);
    const grade = new LC.addons.ShaderPass(LC.shaders.gradePass);
    composer.addPass(grade);
    composer.addPass(new LC.addons.OutputPass());

    // ---- state -----------------------------------------------------------------
    let state = 'menu';
    let collected = 0;
    let hasMoved = false;

    const controls = new LC.Controls(canvas, camera, world, {
      onInteract: () => audio.init(),
      onMoveStart: () => {
        if (!hasMoved) { hasMoved = true; ui.showHint(false); }
      },
      onStep: () => audio.step(),
    });

    // ---- sizing ------------------------------------------------------------------
    function resize() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const pr = Math.min(window.devicePixelRatio || 1, maxPR);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      const aspect = w / h;
      camera.aspect = aspect;
      // keep a usable horizontal field of view on portrait phones
      const hFovMin = (62 * Math.PI) / 180;
      const vFov = (2 * Math.atan(Math.tan(hFovMin / 2) / aspect) * 180) / Math.PI;
      camera.fov = LC.clamp(Math.max(70, vFov), 70, 96);
      camera.updateProjectionMatrix();
      menu.resize(aspect);
      victory.resize(aspect);
      LC.pointScale.value = (h * pr) / 2;
      grade.uniforms.uAspect.value = aspect;
      renderer.shadowMap.needsUpdate = true;
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 200));
    resize();

    // warm up the shader programs so that the first frames do not stutter
    renderer.compile(world.scene, camera);
    renderer.compile(victory.scene, victory.camera);
    renderer.compile(menu.scene, menu.camera);

    // ---- sound toggle ---------------------------------------------------------------
    let muted = false;
    try { muted = localStorage.getItem('lostcastle-muted') === '1'; } catch (e) { /* private mode */ }
    audio.muted = muted;
    ui.setMuted(muted);
    ui.el.sound.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.init();
      muted = !muted;
      audio.setMuted(muted);
      ui.setMuted(muted);
      try { localStorage.setItem('lostcastle-muted', muted ? '1' : '0'); } catch (err) { /* ignore */ }
    });

    // ---- flow ------------------------------------------------------------------------
    function enterGame() {
      ui.hideMenu();
      scenePass.scene = world.scene;
      scenePass.camera = camera;
      renderer.shadowMap.needsUpdate = true;
      state = 'game';
      controls.setEnabled(true);
      ui.showHUD(true);
    }

    async function startGame() {
      if (state !== 'menu') return;
      state = 'toGame';
      audio.init();
      audio.click();
      await ui.fade(1, 750);
      enterGame();
      await ui.fade(0, 1000);
      if (!hasMoved && state === 'game') ui.showHint(true);
    }
    ui.el.play.addEventListener('click', startGame);

    function checkGems() {
      if (state !== 'game') return;
      for (const g of world.gems) {
        if (g.state !== 'idle') continue;
        if (Math.hypot(g.home.x - controls.pos.x, g.home.z - controls.pos.z) < g.radius) {
          const n = collected + 1;
          audio.chime(n);
          g.collect(camera, {
            onBurst: () => {
              collected = n;
              ui.setGems(collected, true);
              if (collected === 3) setTimeout(startVictory, 1100);
            },
          });
        }
      }
    }

    function startVictory() {
      if (state !== 'game') return;
      state = 'victory';
      controls.setEnabled(false);
      ui.showHint(false);
      ui.showHUD(false);
      scenePass.overlayScene = victory.scene;
      scenePass.overlayCamera = victory.camera;
      victory.start(time);
      ui.showVictory(true);
      audio.victory();
    }

    async function replay() {
      if (state !== 'victory') return;
      state = 'toGame';
      audio.click();
      await ui.fade(1, 700);
      victory.stop();
      scenePass.overlayScene = null;
      scenePass.veil = 0;
      ui.showVictory(false);
      world.reset();
      controls.reset();
      collected = 0;
      ui.setGems(0, false);
      state = 'game';
      controls.setEnabled(true);
      ui.showHUD(true);
      await ui.fade(0, 900);
    }
    ui.el.replay.addEventListener('click', replay);

    // ---- loop ---------------------------------------------------------------------
    const clock = new THREE.Clock();
    let time = 0;
    function frame() {
      requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      time += dt;
      if (scenePass.scene === menu.scene) menu.update(time, dt);
      else {
        controls.update(dt);
        world.update(time, dt);
        checkGems();
      }
      victory.update(time, dt);
      scenePass.veil = victory.veil;
      grade.uniforms.uTime.value = time;
      render(dt);
    }
    function render(dt) {
      if (P.has('nopost')) {
        renderer.setRenderTarget(null);
        renderer.render(scenePass.scene, scenePass.camera);
      } else composer.render(dt);
    }

    // ---- debug / screenshot helpers: ?play  ?win  ?at=x,z  ?yaw=deg  ?pitch=deg ----
    const debugPlay = P.has('play') || P.has('win') || P.has('at');
    if (debugPlay) {
      enterGame();
      if (P.has('at')) {
        const [x, z] = P.get('at').split(',').map(Number);
        const w = level.toWorld(x, z);
        controls.pos.set(w.x, LC.EYE, w.z);
      }
      if (P.has('yaw')) controls.yaw = (Number(P.get('yaw')) * Math.PI) / 180;
      if (P.has('pitch')) controls.pitch = (Number(P.get('pitch')) * Math.PI) / 180;
      controls.apply();
      if (P.has('win')) {
        world.gems.forEach((g) => { g.state = 'gone'; g.root.visible = g.rune.visible = g.beam.visible = false; g.light.intensity = 0; });
        collected = 3;
        ui.setGems(3, false);
        setTimeout(startVictory, 400);
      } else ui.showHint(true);
    }

    frame();
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]).then(() => {
      ui.ready();
      if (!debugPlay) setTimeout(() => ui.showMenu(), 500);
    });
    LC.debug = { renderer, world, controls, camera, level, menu, victory, composer, bloom, render, go: (x, z) => controls.go({ x, z }) };
  }
})();
