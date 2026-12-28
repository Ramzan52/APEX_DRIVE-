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
  let input = { up: false, down: false, left: false, right: false, brake: false, steerAnalog: 0, throttle: null, reverse: null };
  let keys = { up: false, down: false, left: false, right: false, brake: false };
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
  let pixelScale = 1;
  let fpsAcc = 0;
  let fpsN = 0;
  let fpsShown = 60;
  let lastPadPause = false;
  let lastSlipHaptic = 0;
  let lastGearHud = "N";
  let camLook = new THREE.Vector3();
  let camHeading = 0;
  let countdownReal = 0;
  let countdownStart = 0;
  let raceStart = 0;
  const FIXED_DT = 1 / 60;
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.15 : 1.4));
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      window.location.reload();
    });
    window.GameRenderer = renderer;
    clock = new THREE.Clock();
    camera = new THREE.PerspectiveCamera(58, 1, 0.18, 720);
    menuCam = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
    window.addEventListener("resize", resize);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);
    resize();
  }

  function makeComposer() {
    if (!window.THREE_FX) return;
    const FX = window.THREE_FX;
    composer = new FX.EffectComposer(renderer);
    composer.setPixelRatio(1);
    renderPass = new FX.RenderPass(menuScene, menuCam);
    composer.addPass(renderPass);
    bloomPass = new FX.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.38, 0.82);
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
    const fancy = quality === "high" && !mobile && composer && renderPass && fpsShown >= 50;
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
    menuScene.fog = new THREE.FogExp2(0x1a120c, 0.018);
    menuScene.add(new THREE.HemisphereLight(0xffe0b8, 0x121820, 1.15));
    menuScene.add(new THREE.AmbientLight(0xfff1dd, 0.38));
    const key = new THREE.DirectionalLight(0xffd2a1, 4.8);
    key.position.set(-8, 11, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    menuScene.add(key);
    const rim = new THREE.PointLight(0xff8a3d, 3.2, 26);
    rim.position.set(-6, 2.4, -4);
    menuScene.add(rim);
    const cyan = new THREE.PointLight(0x88c8ff, 1.9, 24);
    cyan.position.set(5, 1.8, 4);
    menuScene.add(cyan);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshPhysicalMaterial({ color: 0x101318, metalness: 0.82, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    menuScene.add(floor);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(5.7, 5.78, 96),
      new THREE.MeshBasicMaterial({ color: 0xd4a054, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.012;
    menuScene.add(floorRing);

    const backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 28, 72, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x090a0d, side: THREE.BackSide })
    );
    backdrop.position.y = 12;
    menuScene.add(backdrop);

    const lightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.035, 0.035),
      new THREE.MeshBasicMaterial({ color: 0xe8bb72, toneMapped: false })
    );
    lightStrip.position.set(-0.8, 4.55, -6.4);
    menuScene.add(lightStrip);
    const profile = Save.active();
    const spec = Cars.byId((profile && profile.selectedCar) || "hyper");
    menuCar = Cars.createMesh(spec.color, { model: spec.model, lights: false });
    menuCar.position.x = 0.35;
    menuScene.add(menuCar);
    menuCam.position.set(5.8, 1.38, 6.55);
    menuCam.lookAt(-2.35, 0.52, 0);
  }

  function refreshShowroom() {
    if (!menuScene) return;
    if (menuCar) menuScene.remove(menuCar);
    const profile = Save.active();
    const spec = Cars.byId((profile && profile.selectedCar) || "hyper");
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
    pixelScale = 1;
    renderer.shadowMap.enabled = Save.settings().shadows && quality !== "low";
    applyPixelRatio();
    renderer.toneMappingExposure = 1.16;
    // Background models continue loading without blocking gameplay startup.

    if (window.VFX) VFX.reset();
    clearScene();
    scene = new THREE.Scene();
    shake = 0;
    level = Levels.get(n);
    world = World.build(scene, level, quality);
    World.updateTraffic(world, 0);
    if (window.VFX) {
      VFX.attach(scene);
      VFX.startWeather(level.theme, quality);
    }
    const dusk = level.theme.skyMap === "golden-hour" || level.theme.skyMap === "dusk";
    renderer.toneMappingExposure = level.theme.night ? 1.28 : dusk ? 1.08 : 0.92;
    AudioSys.setAmbience(level.theme.night || level.theme.skyMap === "storm-clouds" || level.theme.skyMap === "overcast" ? "rain" : level.theme.skyMap === "snowy-overcast" ? "snow" : "none");

    const profile = Save.active();
    const spec = Cars.byId(profile ? profile.selectedCar : "coupe");
    carMesh = Cars.createMesh(spec.color, { model: spec.model, lights: true });
    scene.add(carMesh);
    Cars.setHeadlights(carMesh, !!level.theme.night);
    Cars.setRunningLights(carMesh, true);
    phys = Cars.createPhysics(spec);
    phys.x = world.start.x;
    phys.z = world.start.z;
    phys.heading = world.start.heading;
    phys.invuln = 2.6;
    World.updateTraffic(world, 0, phys);
    Cars.syncMesh(carMesh, phys, 0);

    timeLeft = level.timeLimit;
    elapsed = 0;
    cpIndex = 0;
    raceDone = level.type === "parking";
    parkHold = 0;
    countdown = 3;
    countdownReal = 3;
    countdownStart = performance.now();
    raceStart = countdownStart + 3000;
    simulationAccumulator = 0;
    lastGearHud = "N";
    paused = false;
    running = true;
    mode = "play";
    camHeading = world.start.heading;
    camPos.set(
      world.start.x - Math.sin(world.start.heading) * 9.6,
      3.6,
      world.start.z - Math.cos(world.start.heading) * 9.6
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
      if (cp.ring) {
        cp.ring.material.color.set(0x9cba86);
        cp.ring.material.emissive.set(0x9cba86);
      }
      if (cp.gate) {
        cp.gate.traverse((obj) => {
          if (obj.isMesh && obj.material && obj.material.emissive) {
            obj.material.color.set(0x9cba86);
            obj.material.emissive.set(0x9cba86);
          }
        });
      }
      cpIndex++;
      AudioSys.checkpoint();
      haptic([12, 24, 18]);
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
      shake = 0.52;
      AudioSys.crash();
      haptic([18, 28, 36]);
      if (window.VFX) {
        VFX.sparks(phys.x, phys.z);
        VFX.flash(0.55);
      }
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

  function haptic(ms) {
    if (!Save.settings().haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
    const pads = navigator.getGamepads && navigator.getGamepads();
    const pad = pads && pads[0];
    if (pad && pad.vibrationActuator && pad.vibrationActuator.playEffect) {
      pad.vibrationActuator.playEffect("dual-rumble", {
        duration: Array.isArray(ms) ? ms[0] : ms,
        strongMagnitude: 0.55,
        weakMagnitude: 0.28,
      }).catch(() => {});
    }
  }

  function applyPixelRatio() {
    const base = quality === "high" ? Math.min(devicePixelRatio, mobile ? 1.15 : 1.4) : quality === "medium" ? Math.min(devicePixelRatio, mobile ? 1.05 : 1.2) : 0.85;
    renderer.setPixelRatio(Math.max(0.75, base * pixelScale));
    resize();
  }

  function governFps(dt) {
    fpsAcc += 1 / Math.max(dt, 0.001);
    fpsN++;
    if (fpsN < 40) return;
    fpsShown = fpsAcc / fpsN;
    fpsAcc = 0;
    fpsN = 0;
    if (fpsShown < 28 && quality !== "low") {
      quality = "low";
      applyPost("low");
      renderer.shadowMap.enabled = Save.settings().shadows && false;
      pixelScale = 0.72;
      applyPixelRatio();
    } else if (fpsShown < 42 && pixelScale > 0.72) {
      pixelScale = Math.max(0.72, pixelScale - 0.08);
      applyPixelRatio();
    } else if (fpsShown > 57 && pixelScale < 1) {
      pixelScale = Math.min(1, pixelScale + 0.04);
      applyPixelRatio();
    }
  }

  function pollPad() {
    const pads = navigator.getGamepads && navigator.getGamepads();
    const pad = pads && pads[0];
    input.left = keys.left;
    input.right = keys.right;
    input.up = keys.up;
    input.down = keys.down;
    input.brake = keys.brake;
    input.steerAnalog = 0;
    input.throttle = keys.up ? 1 : 0;
    input.reverse = keys.down ? 1 : 0;
    if (!pad) return;
    const ax = pad.axes[0] || 0;
    const rt = pad.buttons[7] ? pad.buttons[7].value : 0;
    const lt = pad.buttons[6] ? pad.buttons[6].value : 0;
    if (Math.abs(ax) > 0.08) input.steerAnalog = ax;
    input.left = keys.left || ax < -0.22 || !!(pad.buttons[14] && pad.buttons[14].pressed);
    input.right = keys.right || ax > 0.22 || !!(pad.buttons[15] && pad.buttons[15].pressed);
    const padThrottle = rt > 0.08 ? rt : ((pad.buttons[0] && pad.buttons[0].pressed) || (pad.axes[1] || 0) < -0.25 ? 1 : 0);
    const padReverse = lt > 0.08 ? lt : ((pad.buttons[1] && pad.buttons[1].pressed) || (pad.axes[1] || 0) > 0.3 ? 1 : 0);
    input.throttle = Math.max(input.throttle, padThrottle);
    input.reverse = Math.max(input.reverse, padReverse);
    input.up = input.throttle > 0.08;
    input.down = input.reverse > 0.08;
    input.brake = keys.brake || !!(pad.buttons[2] && pad.buttons[2].pressed) || !!(pad.buttons[5] && pad.buttons[5].pressed);
    const pauseBtn = !!(pad.buttons[9] && pad.buttons[9].pressed);
    if (pauseBtn && !lastPadPause && mode === "play") {
      paused = !paused;
      if (onHud) onHud({ type: paused ? "pause" : "resume" });
    }
    lastPadPause = pauseBtn;
  }

  function updateCamera(dt) {
    const spd = Math.abs(phys.speed);
    const cinematic = countdown > 0;
    const reversing = phys.speed < -0.55;
    const parking = world && world.kind === "parking";
    let deltaH = phys.heading - camHeading;
    while (deltaH > Math.PI) deltaH -= Math.PI * 2;
    while (deltaH < -Math.PI) deltaH += Math.PI * 2;
    camHeading += deltaH * Math.min(1, dt * 7.8);
    const back = reversing ? -6.2 : cinematic ? 6.2 : parking ? 7.4 + Math.min(1.0, spd * 0.035) : 7.85 + Math.min(2.2, spd * 0.052);
    const height = cinematic ? 2.05 : parking ? 1.9 + Math.min(0.4, spd * 0.012) : 2.32 + Math.min(0.72, spd * 0.016);
    const side = phys.steer * Math.min(0.78, spd * 0.028);
    const tx = phys.x - Math.sin(camHeading) * back + Math.cos(camHeading) * side;
    const tz = phys.z - Math.cos(camHeading) * back - Math.sin(camHeading) * side;
    const follow = cinematic ? 2.6 : 8.8;
    camPos.x += (tx - camPos.x) * Math.min(1, dt * follow);
    camPos.y += (height - camPos.y) * Math.min(1, dt * follow);
    camPos.z += (tz - camPos.z) * Math.min(1, dt * follow);
    World.cameraClear(world, phys.x, phys.z, camPos);
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.45;
      shake = Math.max(0, shake - dt * 1.55);
    }
    const lookAhead = reversing ? -5.4 : cinematic ? 3.4 : 5.6 + Math.min(5.2, spd * 0.1);
    camLook.set(
      phys.x + Math.sin(camHeading) * lookAhead + Math.cos(camHeading) * phys.steer * 1.35,
      0.9 + phys.pitch * 0.4,
      phys.z + Math.cos(camHeading) * lookAhead - Math.sin(camHeading) * phys.steer * 1.35
    );
    camera.lookAt(camLook);
    const steeringBank = -phys.steer * Math.min(0.055, 0.018 + spd * 0.0014);
    const driftBank = input.brake ? -phys.steer * Math.min(0.018, spd * 0.0009) : 0;
    camera.rotateZ(steeringBank + driftBank);
    const targetFov = cinematic ? 46 : parking ? (mobile ? 49 : 46) : 50 + Math.min(19, spd * 0.46);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3.4);
    camera.updateProjectionMatrix();
    World.followSun(world, phys.x, phys.z);
  }

  function drawMinimap() {
    const c = document.getElementById("minimap");
    if (!world || c.style.display === "none") return;
    const ctx = c.getContext("2d");
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(11,12,14,0.58)";
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(212,160,84,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2); ctx.stroke();
    const scale = world.kind === "parking" ? 2.1 : 1.15;
    const cx = w / 2, cy = h / 2;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, w / 2 - 4, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-phys.heading);
    ctx.strokeStyle = "rgba(243,239,230,0.62)";
    ctx.lineWidth = 3;
    if (world.samples.length) {
      ctx.beginPath();
      world.samples.forEach((p, i) => {
        const x = (p.x - phys.x) * scale * 0.55;
        const y = (p.z - phys.z) * scale * 0.55;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    if (world.parking) {
      ctx.fillStyle = "#d4a054";
      ctx.fillRect((world.parking.x - phys.x) * scale * 0.55 - 3, (world.parking.z - phys.z) * scale * 0.55 - 3, 6, 6);
    }
    (world.checkpoints || []).forEach((cp, i) => {
      ctx.fillStyle = i === cpIndex ? "#d4a054" : cp.hit ? "rgba(156,186,134,0.8)" : "rgba(243,239,230,0.45)";
      ctx.beginPath();
      ctx.arc((cp.x - phys.x) * scale * 0.55, (cp.z - phys.z) * scale * 0.55, i === cpIndex ? 3.4 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
    ctx.fillStyle = "#f3efe6";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5, cy + 6);
    ctx.lineTo(cx - 5, cy + 6);
    ctx.closePath();
    ctx.fill();
  }

  function tick() {
    requestAnimationFrame(tick);
    const rawDt = clock.getDelta();
    const dt = FIXED_DT;
    const visualDt = Math.min(0.05, rawDt);
    const steps = 1;
    governFps(rawDt);
    pollPad();

    if (mode === "menu" || mode === "ui") {
      showroomAngle += visualDt * 0.28;
      if (menuCar) {
        menuCar.rotation.y = showroomAngle;
        menuCar.rotation.z = Math.sin(showroomAngle * 0.7) * 0.004;
        if (menuCar.userData.body) menuCar.userData.body.position.y = Math.sin(showroomAngle * 1.6) * 0.012;
      }
      menuCam.position.x = Math.sin(showroomAngle * 0.24) * 8.8;
      menuCam.position.y = 1.62 + Math.sin(showroomAngle * 0.5) * 0.08;
      menuCam.position.z = Math.cos(showroomAngle * 0.24) * 8.8;
      menuCam.lookAt(window.innerWidth < 980 ? 0.1 : -0.55, window.innerWidth < 980 ? 2.35 : 0.5, 0);
      if (window.VFX) VFX.clearOverlay();
      renderFrame(menuScene, menuCam);
      return;
    }

    if (!scene || !phys) return;

    if (running && !paused) {
      for (let step = 0; step < steps; step++) {
        if (!running) break;
        if (countdown > 0) {
        const prev = Math.ceil(countdown);
        countdownReal = Math.max(0, 3 - (performance.now() - countdownStart) / 1000);
        countdown = countdownReal;
        const now = Math.ceil(countdown);
        if (now !== prev && now > 0) AudioSys.count();
        if (countdown <= 0) {
          raceStart = performance.now();
          AudioSys.go();
          phys.invuln = Math.max(phys.invuln, 1.5);
        }
        World.updateTraffic(world, dt, phys);
        Cars.syncMesh(carMesh, phys, dt);
        if (onHud) onHud({ type: "count", value: countdown });
        if (window.VFX) VFX.update(dt, camera.position, 0);
      } else {
        elapsed = Math.max(0, (performance.now() - raceStart) / 1000);
        timeLeft = Math.max(0, level.timeLimit - elapsed);
        const road = World.onRoad(world, phys.x, phys.z);
        Cars.applyInput(phys, input, dt, road);
        World.updateTraffic(world, dt, phys);
        collide();
        Cars.syncMesh(carMesh, phys, dt);
        if (phys.gear !== lastGearHud) {
          if (lastGearHud !== "N" && phys.gear !== "N") haptic(8);
          lastGearHud = phys.gear;
        }
        updateCheckpoints();
        if (!raceDone) updateRaceFinish();
        updateParking(rawDt);
        const slip = Math.max(phys.slip || 0, (input.brake ? 0.55 : 0) + (road ? 0 : 0.35));
        if (window.VFX) {
          if (slip > 0.35 && Math.abs(phys.speed) > 4) {
            VFX.smoke(phys.x, phys.z, phys.heading);
            VFX.skid(phys.x, phys.z, phys.heading);
          }
          if (!road && Math.abs(phys.speed) > 3) VFX.dust(phys.x, phys.z);
          if ((input.up || (input.throttle && input.throttle > 0.1)) && Math.abs(phys.speed) > 2) VFX.exhaust(phys.x, phys.z, phys.heading);
          VFX.pulseWorld(world, elapsed);
          VFX.update(dt, camera.position, Math.abs(phys.speed) * 3.6);
        }
        AudioSys.setEngine(phys.speed, phys.throttle || 0, { slip, braking: !!phys.braking, onRoad: road });
        if (slip > 0.45 && Math.abs(phys.speed) > 8 && elapsed - lastSlipHaptic > 0.2) {
          haptic(12);
          lastSlipHaptic = elapsed;
        }
        if (!road && Math.abs(phys.speed) > 4 && elapsed - lastSlipHaptic > 0.28) {
          haptic(8);
          lastSlipHaptic = elapsed;
        }
        if (world.parking && (level.type === "parking" || raceDone)) {
          const dist = Math.hypot(phys.x - world.parking.x, phys.z - world.parking.z);
          if (dist < 8 && dist > 1.4 && Math.floor(elapsed * 4) !== Math.floor((elapsed - rawDt) * 4)) AudioSys.parkTick();
        }
        if (timeLeft <= 0) fail("TIME UP");
        if (phys.crashes >= 12) fail("TOO MUCH DAMAGE");
        if (!running) break;
      }
      }
      updateCamera(Math.max(FIXED_DT, Math.min(0.25, rawDt)));
      drawMinimap();
      if (onHud) {
        onHud({
          type: "tick",
          speed: Math.abs(phys.speed) * 3.6,
          timeLeft,
          elapsed,
          gear: phys.gear || (phys.speed < -0.4 ? "R" : "D"),
          rpm: phys.rpm || 0,
          slip: phys.slip || 0,
          obj: level.type === "parking" ? "PARK" : raceDone ? "PARK" : "CP " + cpIndex + "/" + world.checkpoints.length,
          nitro: Math.max(0, 1 - phys.crashes / 12),
          progress: world.checkpoints.length
            ? (raceDone ? 1 : cpIndex / world.checkpoints.length)
            : Math.min(1, parkHold / 0.85),
          fps: fpsShown,
          showFps: !!Save.settings().showFps,
        });
      }
    } else if (phys) {
      updateCamera(Math.max(FIXED_DT, Math.min(0.25, rawDt)));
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
      if (map[e.code]) { keys[map[e.code]] = true; e.preventDefault(); }
    });
    window.addEventListener("keyup", (e) => {
      if (map[e.code]) keys[map[e.code]] = false;
    });
    window.addEventListener("blur", () => {
      Object.keys(keys).forEach((key) => { keys[key] = false; });
      input.throttle = 0;
      input.reverse = 0;
      input.steerAnalog = 0;
    });
    document.querySelectorAll("#touch [data-key]").forEach((btn) => {
      const k = btn.dataset.key;
      const key = k === "up" ? "up" : k === "down" ? "down" : k === "left" ? "left" : k === "right" ? "right" : "brake";
      const on = (v) => (e) => {
        e.preventDefault();
        keys[key] = v;
        btn.classList.toggle("held", v);
        if (v) haptic(10);
      };
      btn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        if (btn.setPointerCapture) btn.setPointerCapture(event.pointerId);
        on(true)(event);
      });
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

  window.__APEX_DEBUG = {
    snapshot() {
      return {
        running,
        paused,
        quality,
        fps: fpsShown,
        car: phys ? { x: phys.x, y: phys.y, z: phys.z, heading: phys.heading, speed: phys.speed } : null,
        camera: camera ? { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov } : null,
        level: level ? { n: level.n, type: level.type } : null,
        sceneObjects: scene ? scene.children.length : 0,
      };
    }
  };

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
    restart() { return level ? startLevel(level.n) : Promise.resolve(); },
    currentLevel() { return level; },
    showTouch(v) {
      document.getElementById("touch").classList.toggle("hidden", !v);
    },
  };
})();
