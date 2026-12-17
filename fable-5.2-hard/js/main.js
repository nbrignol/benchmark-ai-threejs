/* The Lost Castle — main: renderer, post-processing, game states and the frame loop.
   States: loading -> home -> game -> victory (-> game again with "Rejouer"). */
(function () {
  'use strict';
  const LC = window.LC;
  const ui = LC.ui;
  const THREE = window.THREE;
  const ADD = window.THREE_ADDONS;

  if (!THREE || !ADD) {
    ui.fail('Impossible de charger Three.js. Vérifiez votre connexion internet, puis rechargez la page.');
    return;
  }

  const audio = LC.audio;
  const canvas = document.getElementById('scene');
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const nextFrame = () => new Promise((res) => requestAnimationFrame(() => res()));

  // lighter settings for phones, tablets and small machines (?low forces them, ?high forces the full ones)
  const forced = /[?&](low|high)\b/.exec(location.search);
  const low = forced ? forced[1] === 'low' : LC.isTouch || (navigator.hardwareConcurrency || 8) <= 4;
  const quality = low
    ? { shadowSize: 512, shadowLights: 2, liveShadows: false, dust: 200, maxDpr: 1.5, samples: 0 }
    : { shadowSize: 1024, shadowLights: 3, liveShadows: true, dust: 420, maxDpr: 1.5, samples: 4 };

  let renderer, composer, renderPass, bloom, finalPass;
  let menu, level, player, victory;
  const gems = [];
  let state = 'loading';
  let touched = 0, collected = 0;
  let flash = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
  let last = 0, fps = 60, slowFor = 0;
  let hintTimer = 0;

  /* ----------------------------------------------------------- set-up */
  function boot() {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    } catch (err) {
      ui.fail('Ce navigateur ne peut pas afficher le jeu (WebGL 2 est requis).');
      return;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;   // keeps the reds red where ACES would wash them out
    renderer.toneMappingExposure = 1.3;

    menu = new LC.Menu(quality);
    level = new LC.Level(quality);
    player = new LC.Player(level, canvas);
    level.gemSpots.forEach((spot, i) => gems.push(new LC.Gem(level, spot, i, hudTarget)));
    victory = new LC.Victory(player.camera, hudTarget);

    // HDR render -> bloom -> vignette / grain / gem flash -> tone mapping
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.samples });
    composer = new ADD.EffectComposer(renderer, target);
    renderPass = new ADD.RenderPass(level.scene, player.camera);
    bloom = new ADD.UnrealBloomPass(new THREE.Vector2(4, 4), 0.62, 0.72, 0.95);
    finalPass = new ADD.ShaderPass(LC.shaders.finalPass);
    composer.addPass(renderPass);
    composer.addPass(bloom);
    composer.addPass(finalPass);
    composer.addPass(new ADD.OutputPass());

    resize();
    warmUp();

    renderPass.scene = menu.scene;
    renderPass.camera = menu.camera;
    setPointScale(menu.camera);

    bind();
    state = 'home';
    ui.setMuted(audio.muted);
    ui.resetHud();
    ui.ready();
    ui.showHome();
    ui.fade(false, 1800);
    last = performance.now() / 1000;
    requestAnimationFrame(frame);
  }

  /** Draw the dungeon once behind the black curtain, with every effect visible, so all shaders are compiled before play. */
  function warmUp() {
    const hidden = [];
    level.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    setPointScale(player.camera);
    level.update(0.016, 0, player.pos.x, player.pos.y);
    composer.render(0.016);
    hidden.forEach((o) => { o.visible = false; });
  }

  function setPointScale(camera) {
    LC.pointScale.value = (window.innerHeight * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    finalPass.uniforms.uRes.value.set(w * dpr, h * dpr);
    const aspect = w / h;
    player.setAspect(aspect);
    menu.resize(aspect);
    setPointScale(state === 'home' || state === 'loading' || state === 'leaving' ? menu.camera : player.camera);
    if (victory.active) victory.layout();
  }

  /**
   * Where a HUD slot is in the 3D world, right in front of the camera.
   * Writes the position in `out` and returns the height a gem must have there to match the icon.
   */
  const _dir = new THREE.Vector3();
  function hudTarget(i, out) {
    const cam = player.camera;
    const rect = ui.slotRect(i);
    const w = window.innerWidth, h = window.innerHeight;
    out.set(((rect.left + rect.width / 2) / w) * 2 - 1, -(((rect.top + rect.height / 2) / h) * 2 - 1), 0.5).unproject(cam);
    _dir.copy(out).sub(cam.position).normalize();
    const D = 0.8;
    out.copy(cam.position).addScaledVector(_dir, D);
    return 2 * D * Math.tan((cam.fov * Math.PI) / 360) * (rect.height / h) * 0.92;
  }

  /* ------------------------------------------------------------ flow */
  function bind() {
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
    document.addEventListener('visibilitychange', () => {
      audio.suspend(document.hidden);
      last = performance.now() / 1000;
    });

    ui.onPlay(async () => {
      if (state !== 'home') return;
      state = 'leaving';
      ui.lockPlay(true);
      audio.init();
      audio.click();
      await ui.fade(true, 850);
      ui.hideHome();
      enterGame();
      await nextFrame();
      await nextFrame();
      ui.fade(false, 1500);
    });

    ui.onReplay(async () => {
      if (state !== 'victory') return;
      state = 'restarting';
      audio.click();
      await ui.fade(true, 750);
      ui.hideBravo();
      victory.stop();
      gems.forEach((g) => g.reset());
      player.reset();
      enterGame();
      await nextFrame();
      ui.fade(false, 1200);
    });

    ui.onMute(() => {
      audio.setMuted(!audio.muted);
      ui.setMuted(audio.muted);
    });

    LC.on('gem:touch', (gem) => {
      gem.slot = touched++;
      audio.charge();
    });
    LC.on('gem:burst', () => {
      flash = 1;
      audio.burst();
    });
    LC.on('gem:landed', (slot) => {
      collected++;
      ui.fillSlot(slot);
      ui.setCount(collected);
      audio.land();
      if (collected === gems.length) setTimeout(win, 950);
    });
    LC.on('victory:land', (i) => audio.victoryLand(i));
    LC.on('player:step', () => audio.step());
    LC.on('player:blocked', () => audio.blocked());
    LC.on('player:move', () => {
      if (!hintTimer) hintTimer = setTimeout(ui.hideHint, 3500);
    });
  }

  function enterGame() {
    touched = collected = 0;
    flash = 0;
    renderPass.scene = level.scene;
    renderPass.camera = player.camera;
    setPointScale(player.camera);
    ui.resetHud();
    ui.showHud();
    clearTimeout(hintTimer);
    hintTimer = 0;
    player.enabled = true;
    state = 'game';
  }

  function win() {
    if (state !== 'game') return;
    state = 'victory';
    player.enabled = false;
    ui.hideHint();
    victory.start();
    ui.dimHud();
    audio.victory();
    setTimeout(() => {
      if (state === 'victory') ui.showBravo();
    }, 1500);
  }

  /* ------------------------------------------------------------ loop */
  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000;
    const dt = Math.min(0.05, Math.max(0.0001, now - last));
    last = now;
    LC.time.value += dt;
    const t = LC.time.value;

    if (state === 'home' || state === 'leaving') {
      menu.update(dt, t);
    } else {
      if (state === 'victory') player.yawT += dt * 0.05;          // the view drifts slowly behind the title
      player.update(dt, t);
      const px = player.pos.x, pz = player.pos.y;
      level.update(dt, t, px, pz);
      let nearGem = 0;
      for (const g of gems) {
        if (g.state === 'idle') {
          const d = Math.hypot(g.spot.x - px, g.spot.z - pz);
          if (state === 'game' && d < g.spot.radius) g.collect();
          nearGem = Math.max(nearGem, LC.smooth(9, 1.5, d));
        }
        g.update(dt, t, player.camera, px, pz);
      }
      victory.update(dt, t);
      audio.setProximity(LC.smooth(7, 1.2, level.nearestTorch(px, pz)), state === 'game' ? nearGem : 0);
    }

    flash = Math.max(0, flash - dt * 1.9);
    finalPass.uniforms.uFlash.value = flash * flash;
    composer.render(dt);
    govern(dt);
  }

  /** If the machine cannot keep up, lower the render resolution, then the live shadows. */
  function govern(dt) {
    if (state !== 'game') return;
    fps = LC.lerp(fps, 1 / dt, 0.05);
    slowFor = fps < 40 ? slowFor + dt : Math.max(0, slowFor - dt);
    if (slowFor < 2) return;
    slowFor = 0;
    fps = 60;
    if (dpr > 0.8) {
      dpr = Math.max(0.75, dpr - 0.25);
      resize();
    } else if (level.quality.liveShadows) {
      level.quality.liveShadows = false;
    }
  }

  // handy for debugging from the console
  LC.game = { get state() { return state; }, get player() { return player; }, get level() { return level; }, gems, get victory() { return victory; }, get renderer() { return renderer; } };

  // let the "Chargement…" message paint before the heavy work
  requestAnimationFrame(() =>
    setTimeout(() => {
      try {
        boot();
      } catch (err) {
        console.error(err);
        ui.fail("Le jeu n'a pas pu démarrer : " + (err && err.message ? err.message : err));
      }
    }, 30)
  );
})();
