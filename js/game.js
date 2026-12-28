const Game = (() => {
  let renderer, scene, camera, clock;
  let menuScene, menuCam, menuCar;
  let world = null;
  let carMesh = null;
  let phys = null;
  let level = null;
  let running = false;
  let paused = false;
  let mode = "menu";
  let input = { up: false, down: false, left: false, right: false, brake: false };
  let timeLeft = 0;
  let elapsed = 0;
  let cpIndex = 0;
  let raceDone = false;
  let parkHold = 0;
  let countdown = 0;
  let quality = "high";
  let camPos = new THREE.Vector3();
  let onHud = null;
  let onEnd = null;
  let showroomAngle = 0;
  let shake = 0;
  let composer = null;
  let renderPass = null;
  let bloomPass = null;
  let smaaPass = null;
  const mobile = !!window.APEX_MOBILE;

  function resize() {
    if (!renderer) return;
    const vv = window.visualViewport;
    const w = Math.round((vv && vv.width) || window.innerWidth);
    const h = Math.round((vv && vv.height) || window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    menuCam.aspect = w / h;
    menuCam.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
  }

  function makeRenderer() {
    const canvas = document.getElementById("game-canvas");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.35 : 2));
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.useLegacyLights = false;
    window.GameRenderer = renderer;
    clock = new THREE.Clock();
    camera = new THREE.PerspectiveCamera(58, 1, 0.1, 600);
    menuCam = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
    window.addEventListener("resize", resize);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);
    resize();
  }

  function makeComposer() {
    if (!window.THREE_FX) return;
    const FX = window.THREE_FX;
    composer = new FX.EffectComposer(renderer);
    renderPass = new FX.RenderPass(menuScene, menuCam);
    composer.addPass(renderPass);
    bloomPass = new FX.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.28, 0.5, 0.82);
    composer.addPass(bloomPass);
    smaaPass = new FX.SMAAPass(window.innerWidth, window.innerHeight);
    composer.addPass(smaaPass);
    composer.addPass(new FX.OutputPass());
    applyPost(Save.settings().quality);
  }

  function applyPost(q) {
    const fancy = q === "high" && !mobile;
    if (bloomPass) bloomPass.enabled = fancy;
    if (smaaPass) smaaPass.enabled = fancy;
  }

  function renderFrame(targetScene, targetCam) {
    const fancy = quality === "high" && !mobile && composer && renderPass;
    if (fancy) {
      renderPass.scene = targetScene;
      renderPass.camera = targetCam;
      composer.render();
    } else {
      renderer.render(targetScene, targetCam);
    }
  }

  function buildMenu() {
    menuScene = new THREE.Scene();
    if (window.Assets && Assets.ready) Assets.applySky(menuScene, renderer, "golden-hour", false);
    else menuScene.background = new THREE.Color(0x1a120c);
    menuScene.fog = new THREE.Fog(0x2a1c12, 28, 90);
    menuScene.add(new THREE.HemisphereLight(0xffe0b8, 0x1a2233, 1.7));
    menuScene.add(new THREE.AmbientLight(0xfff1dd, 0.72));
    const key = new THREE.DirectionalLight(0xffd2a1, 4.1);
    key.position.set(-8, 10, 6);
    key.castShadow = true;
    menuScene.add(key);
    const rim = new THREE.PointLight(0xff8a3d, 2.4, 30);
    rim.position.set(-6, 3, -4);
    menuScene.add(rim);
    const cyan = new THREE.PointLight(0x88c8ff, 1.6, 28);
    cyan.position.set(5, 2, 4);
    menuScene.add(cyan);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({ color: 0x1a1d22, metalness: 0.72, roughness: 0.18, envMapIntensity: 1.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    menuScene.add(floor);
    const spec = Cars.byId((Save.active() && Save.active().selectedCar) || "coupe");
    menuCar = Cars.createMesh(spec.color, { model: spec.model, lights: false });
    menuCar.position.x = 0.35;
    menuScene.add(menuCar);
    menuCam.position.set(5.4, 1.55, 6.2);
    menuCam.lookAt(-2.35, 0.52, 0);
  }

  function refreshShowroom() {
    if (!menuScene) return;
    if (menuCar) menuScene.remove(menuCar);
    const spec = Cars.byId((Save.active() && Save.active().selectedCar) || "coupe");
    menuCar = Cars.createMesh(spec.color, { model: spec.model });
    menuCar.position.x = 0.35;
    menuScene.add(menuCar);
  }

  function clearScene() {
    if (!scene) return;
    scene.traverse((obj) => {
      if (obj.userData && obj.userData.sharedAsset) return;
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  async function startLevel(n) {
    quality = Save.settings().quality;
    applyPost(quality);
    renderer.shadowMap.enabled = Save.settings().shadows && quality !== "low";
    renderer.setPixelRatio(quality === "high" ? Math.min(devicePixelRatio, mobile ? 1.35 : 2) : quality === "medium" ? Math.min(devicePixelRatio, 1.25) : 1);
    if (window.Assets && Assets.background) {
      try { await Assets.background; } catch (e) {}
    }

    if (window.VFX) VFX.reset();
    clearScene();
    scene = new THREE.Scene();
    shake = 0;
    level = Levels.get(n);
    world = World.build(scene, level, quality);
    if (window.VFX) {
      VFX.attach(scene);
      VFX.startWeather(level.theme, quality);
    }

    const profile = Save.active();
    const spec = Cars.byId(profile ? profile.selectedCar : "coupe");
    carMesh = Cars.createMesh(spec.color, { model: spec.model, lights: true });
    scene.add(carMesh);
    Cars.setHeadlights(carMesh, !!level.theme.night);
    phys = Cars.createPhysics(spec);
    phys.x = world.start.x;
    phys.z = world.start.z;
    phys.heading = world.start.heading;
    Cars.syncMesh(carMesh, phys, 0);

    timeLeft = level.timeLimit;
    elapsed = 0;
    cpIndex = 0;
    raceDone = level.type === "parking";
    parkHold = 0;
    countdown = 3.2;
    paused = false;
    running = true;
    mode = "play";
    camPos.set(
      world.start.x - Math.sin(world.start.heading) * 9.2,
      3.4,
      world.start.z - Math.cos(world.start.heading) * 9.2
    );
    AudioSys.startEngine();
    document.getElementById("minimap").style.display = "block";
    if (onHud) onHud({ type: "start", level });
  }

  function stopToMenu() {
    running = false;
    mode = "menu";
    AudioSys.stopEngine();
    document.getElementById("minimap").style.display = "none";
    if (window.VFX) VFX.reset();
    refreshShowroom();
  }

  function fail(reason) {
    running = false;
    AudioSys.stopEngine();
    AudioSys.fail();
    Save.addPlayTime(elapsed);
    if (onEnd) onEnd({ win: false, reason, level, time: elapsed, stars: 0, crashes: phys.crashes });
  }

  function win() {
    running = false;
    AudioSys.stopEngine();
    AudioSys.win();
    let stars = 1;
    if (elapsed <= level.parTime) stars = 2;
    if (elapsed <= level.parTime && phys.crashes <= 1) stars = 3;
    const coins = 20 + stars * 15 + Math.floor(level.n / 10);
    Save.addPlayTime(elapsed);
    Save.recordLevel(level.n, stars, elapsed, coins);
    if (onEnd) onEnd({ win: true, level, time: elapsed, stars, crashes: phys.crashes, coins });
  }

  function updateCheckpoints() {
    if (!world.checkpoints.length) return;
    const cp = world.checkpoints[cpIndex];
    if (!cp) return;
    if (Math.hypot(phys.x - cp.x, phys.z - cp.z) < cp.r) {
      cp.hit = true;
      cp.mesh.material.color.set(0x9cba86);
      cp.mesh.material.emissive.set(0x9cba86);
      cpIndex++;
      AudioSys.checkpoint();
      if (onHud) onHud({ type: "msg", text: "CHECKPOINT " + cpIndex + "/" + world.checkpoints.length });
    }
  }

  function updateRaceFinish() {
    if (level.type === "parking") return;
    if (cpIndex < world.checkpoints.length) return;
    if (Math.hypot(phys.x - world.finish.x, phys.z - world.finish.z) < world.finish.r) {
      if (level.type === "racing") win();
      else {
        raceDone = true;
        if (onHud) onHud({ type: "msg", text: "NOW PARK IN THE BAY" });
      }
    }
  }

  function updateParking(dt) {
    if (!world.parking) return;
    if (level.type === "mixed" && !raceDone) return;
    if (World.parkedOk(world, phys)) {
      parkHold += dt;
      world.parking.mesh.material.color.set(0x9cba86);
      if (parkHold > 0.85) win();
    } else {
      parkHold = 0;
      world.parking.mesh.material.color.set(0xd4a054);
    }
  }

  function collide() {
    const hit = World.resolveCollisions(world, phys);
    if (hit && phys.invuln <= 0) {
      phys.crashes++;
      phys.invuln = 0.85;
      shake = 0.35;
      AudioSys.crash();
      if (window.VFX) VFX.sparks(phys.x, phys.z);
      if (onHud) onHud({ type: "msg", text: "CONTACT" });
    }
    if (world.kind === "parking") {
      phys.x = Math.max(-33.2, Math.min(33.2, phys.x));
      phys.z = Math.max(-23.2, Math.min(23.2, phys.z));
    } else if (world.kind === "mixed" && raceDone) {
      phys.x = Math.max(-140, Math.min(140, phys.x));
      phys.z = Math.max(-140, Math.min(140, phys.z));
    } else if (world.samples.length) {
      const c = World.closestOnSamples(world.samples, phys.x, phys.z);
      if (c.dist > world.width * 0.72) {
        const dx = c.point.x - phys.x;
        const dz = c.point.z - phys.z;
        const d = Math.hypot(dx, dz) || 1;
        phys.x += (dx / d) * 0.35;
        phys.z += (dz / d) * 0.35;
        phys.speed *= 0.92;
      }
    }
  }

  function updateCamera(dt) {
    const spd = Math.abs(phys.speed);
    const back = 7.2 + Math.min(2.8, spd * 0.07);
    const height = 2.35 + Math.min(1.2, spd * 0.028);
    const tx = phys.x - Math.sin(phys.heading) * back;
    const tz = phys.z - Math.cos(phys.heading) * back;
    camPos.x += (tx - camPos.x) * Math.min(1, dt * 4.2);
    camPos.y += (height - camPos.y) * Math.min(1, dt * 4.2);
    camPos.z += (tz - camPos.z) * Math.min(1, dt * 4.2);
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
      shake = Math.max(0, shake - dt * 1.4);
    }
    camera.lookAt(
      phys.x + Math.sin(phys.heading) * 6.2,
      0.85,
      phys.z + Math.cos(phys.heading) * 6.2
    );
    const targetFov = 56 + Math.min(16, spd * 0.38);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    World.followSun(world, phys.x, phys.z);
  }

  function drawMinimap() {
    const c = document.getElementById("minimap");
    if (!world || c.style.display === "none") return;
    const ctx = c.getContext("2d");
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(11,12,14,0.28)";
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); ctx.fill();
    const scale = world.kind === "parking" ? 2.1 : 1.15;
    const cx = w / 2, cy = h / 2;
    ctx.strokeStyle = "rgba(243,239,230,0.55)";
    ctx.lineWidth = 3;
    if (world.samples.length) {
      ctx.beginPath();
      world.samples.forEach((p, i) => {
        const x = cx + p.x * scale * 0.55;
        const y = cy + p.z * scale * 0.55;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    if (world.parking) {
      ctx.fillStyle = "#d4a054";
      ctx.fillRect(cx + world.parking.x * scale * 0.55 - 3, cy + world.parking.z * scale * 0.55 - 3, 6, 6);
    }
    ctx.fillStyle = "#c4534a";
    ctx.beginPath();
    ctx.arc(cx + phys.x * scale * 0.55, cy + phys.z * scale * 0.55, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(0.033, clock.getDelta());

    if (mode === "menu" || mode === "ui") {
      showroomAngle += dt * 0.35;
      if (menuCar) menuCar.rotation.y = showroomAngle;
      menuCam.position.x = Math.sin(showroomAngle * 0.28) * 9.3;
      menuCam.position.y = 1.9;
      menuCam.position.z = Math.cos(showroomAngle * 0.28) * 9.3;
      menuCam.lookAt(window.innerWidth < 980 ? 0.35 : -1.45, 0.5, 0);
      if (window.VFX) VFX.clearOverlay();
      renderFrame(menuScene, menuCam);
      return;
    }

    if (!scene || !phys) return;

    if (running && !paused) {
      if (countdown > 0) {
        const prev = Math.ceil(countdown);
        countdown -= dt;
        const now = Math.ceil(countdown);
        if (now !== prev && now > 0) AudioSys.count();
        if (countdown <= 0) AudioSys.go();
        if (onHud) onHud({ type: "count", value: countdown });
        if (window.VFX) VFX.update(dt, camera.position, 0);
      } else {
        elapsed += dt;
        timeLeft -= dt;
        const road = World.onRoad(world, phys.x, phys.z);
        Cars.applyInput(phys, input, dt, road);
        collide();
        World.updateTraffic(world, dt);
        Cars.syncMesh(carMesh, phys, dt);
        updateCheckpoints();
        if (!raceDone) updateRaceFinish();
        updateParking(dt);
        const slip = (input.brake ? 0.8 : 0) + Math.abs(phys.steer) * Math.min(1, Math.abs(phys.speed) / 16) * 0.7 + (road ? 0 : 0.35);
        if (window.VFX) {
          if (slip > 0.35 && Math.abs(phys.speed) > 4) {
            VFX.smoke(phys.x, phys.z, phys.heading);
            VFX.skid(phys.x, phys.z, phys.heading);
          }
          if (!road && Math.abs(phys.speed) > 3) VFX.dust(phys.x, phys.z);
          if (input.up && Math.abs(phys.speed) > 2) VFX.exhaust(phys.x, phys.z, phys.heading);
          VFX.pulseWorld(world, elapsed);
          VFX.update(dt, camera.position, Math.abs(phys.speed) * 3.6);
        }
        AudioSys.setEngine(phys.speed, input.up ? 1 : 0, { slip });
        if (timeLeft <= 0) fail("TIME UP");
        if (phys.crashes >= 12) fail("TOO MUCH DAMAGE");
        if (!running) return;
      }
      updateCamera(dt);
      drawMinimap();
      if (onHud) {
        onHud({
          type: "tick",
          speed: Math.abs(phys.speed) * 3.6,
          timeLeft,
          elapsed,
          gear: phys.speed < -0.4 ? "R" : "D",
          obj: level.type === "parking" ? "PARK" : raceDone ? "PARK" : "CP " + cpIndex + "/" + world.checkpoints.length,
          nitro: Math.max(0, 1 - phys.crashes / 12),
        });
      }
    } else if (phys) {
      updateCamera(dt);
    }

    renderFrame(scene, camera);
  }

  function bindInput() {
    const map = {
      ArrowUp: "up", KeyW: "up",
      ArrowDown: "down", KeyS: "down",
      ArrowLeft: "left", KeyA: "left",
      ArrowRight: "right", KeyD: "right",
      Space: "brake",
    };
    window.addEventListener("keydown", (e) => {
      if (map[e.code]) { input[map[e.code]] = true; e.preventDefault(); }
    });
    window.addEventListener("keyup", (e) => {
      if (map[e.code]) input[map[e.code]] = false;
    });
    document.querySelectorAll("#touch [data-key]").forEach((btn) => {
      const k = btn.dataset.key;
      const key = k === "up" ? "up" : k === "down" ? "down" : k === "left" ? "left" : k === "right" ? "right" : "brake";
      const on = (v) => (e) => {
        e.preventDefault();
        input[key] = v;
        btn.classList.toggle("held", v);
      };
      btn.addEventListener("pointerdown", on(true));
      btn.addEventListener("pointerup", on(false));
      btn.addEventListener("pointercancel", on(false));
      btn.addEventListener("pointerleave", on(false));
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && mode === "play" && running && !paused) {
        paused = true;
        if (onHud) onHud({ type: "pause" });
      }
    });
    window.addEventListener("pointerdown", () => AudioSys.unlock(), { passive: true });
  }

  return {
    init() {
      makeRenderer();
      buildMenu();
      makeComposer();
      bindInput();
      tick();
    },
    setHud(fn) { onHud = fn; },
    setEnd(fn) { onEnd = fn; },
    startLevel,
    stopToMenu,
    refreshShowroom,
    setPaused(v) { paused = v; },
    isPaused() { return paused; },
    setMode(m) { mode = m; },
    restart() { if (level) startLevel(level.n); },
    currentLevel() { return level; },
    showTouch(v) {
      document.getElementById("touch").classList.toggle("hidden", !v);
    },
  };
})();
