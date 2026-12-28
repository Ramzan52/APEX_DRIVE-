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
  let particles = [];
  let showroomAngle = 0;
  let shake = 0;
  let smokeTex = null;

  function resize() {
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    menuCam.aspect = w / h;
    menuCam.updateProjectionMatrix();
  }

  function makeRenderer() {
    const canvas = document.getElementById("game-canvas");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    window.GameRenderer = renderer;
    clock = new THREE.Clock();
    camera = new THREE.PerspectiveCamera(58, 1, 0.1, 600);
    menuCam = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
    window.addEventListener("resize", resize);
    resize();
  }

  function makeSmokeTex() {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(230,230,230,0.85)");
    g.addColorStop(1, "rgba(230,230,230,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    smokeTex = new THREE.CanvasTexture(c);
  }

  function buildMenu() {
    menuScene = new THREE.Scene();
    if (window.Assets && Assets.ready) Assets.applySky(menuScene, renderer, "golden-hour", false);
    else menuScene.background = new THREE.Color(0x1a120c);
    menuScene.fog = new THREE.Fog(0x2a1c12, 28, 90);
    menuScene.add(new THREE.HemisphereLight(0xffe0b8, 0x1a2233, 1.15));
    menuScene.add(new THREE.AmbientLight(0xfff1dd, 0.35));
    const key = new THREE.DirectionalLight(0xffd2a1, 2.8);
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
    menuScene.add(menuCar);
    menuCam.position.set(6.5, 2.2, 7.5);
    menuCam.lookAt(0, 0.6, 0);
  }

  function refreshShowroom() {
    if (!menuScene) return;
    if (menuCar) menuScene.remove(menuCar);
    const spec = Cars.byId((Save.active() && Save.active().selectedCar) || "coupe");
    menuCar = Cars.createMesh(spec.color, { model: spec.model });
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

  function spawnParticles(x, z, color, count, smoke) {
    for (let i = 0; i < (count || 8); i++) {
      const m = smoke
        ? new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xcccccc, transparent: true, opacity: 0.45, depthWrite: false }))
        : new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color }));
      if (smoke) m.scale.set(0.6, 0.6, 0.6);
      m.position.set(x + (Math.random() - 0.5) * 0.6, 0.25, z + (Math.random() - 0.5) * 0.6);
      scene.add(m);
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * (smoke ? 1.4 : 6),
        vy: smoke ? 0.6 + Math.random() * 0.8 : 2 + Math.random() * 3,
        vz: (Math.random() - 0.5) * (smoke ? 1.4 : 6),
        life: smoke ? 0.7 : 0.45,
        smoke: !!smoke,
      });
    }
  }

  function updateParticles(dt) {
    particles = particles.filter((p) => {
      p.life -= dt;
      p.vy -= (p.smoke ? 0.4 : 9) * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.smoke) {
        p.mesh.scale.multiplyScalar(1 + dt * 1.6);
        if (p.mesh.material) p.mesh.material.opacity = Math.max(0, p.life);
      }
      if (p.life <= 0) {
        scene.remove(p.mesh);
        return false;
      }
      return true;
    });
  }

  function startLevel(n) {
    quality = Save.settings().quality;
    renderer.shadowMap.enabled = Save.settings().shadows && quality !== "low";
    renderer.setPixelRatio(quality === "high" ? Math.min(devicePixelRatio, 2) : 1);

    clearScene();
    scene = new THREE.Scene();
    particles = [];
    shake = 0;
    level = Levels.get(n);
    world = World.build(scene, level, quality);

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
      cp.mesh.material.color.set(0x3dffb0);
      cp.mesh.material.emissive.set(0x3dffb0);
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
      world.parking.mesh.material.color.set(0x3dffb0);
      if (parkHold > 0.85) win();
    } else {
      parkHold = 0;
      world.parking.mesh.material.color.set(0x00e5ff);
    }
  }

  function collide() {
    const hit = World.resolveCollisions(world, phys);
    if (hit && phys.invuln <= 0) {
      phys.crashes++;
      phys.invuln = 0.85;
      shake = 0.35;
      AudioSys.crash();
      spawnParticles(phys.x, phys.z, 0xffaa33, 12, false);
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
    const back = 8.4 + Math.min(3.2, spd * 0.08);
    const height = 2.9 + Math.min(1.4, spd * 0.03);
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
    ctx.fillStyle = "rgba(4,10,18,0.2)";
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); ctx.fill();
    const scale = world.kind === "parking" ? 2.1 : 1.15;
    const cx = w / 2, cy = h / 2;
    ctx.strokeStyle = "rgba(0,229,255,0.7)";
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
      ctx.fillStyle = "#00e5ff";
      ctx.fillRect(cx + world.parking.x * scale * 0.55 - 3, cy + world.parking.z * scale * 0.55 - 3, 6, 6);
    }
    ctx.fillStyle = "#ff2d6a";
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
      menuCam.position.x = Math.sin(showroomAngle * 0.28) * 6.6;
      menuCam.position.y = 1.85;
      menuCam.position.z = Math.cos(showroomAngle * 0.28) * 6.6;
      menuCam.lookAt(-1.8, 0.5, 0);
      renderer.render(menuScene, menuCam);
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
        if (slip > 0.35 && Math.abs(phys.speed) > 4) {
          spawnParticles(phys.x - Math.sin(phys.heading) * 1.4, phys.z - Math.cos(phys.heading) * 1.4, 0xcccccc, 2, true);
        }
        updateParticles(dt);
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

    renderer.render(scene, camera);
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
      if (e.code === "Escape" && mode === "play") {
        paused = !paused;
        if (onHud) onHud({ type: paused ? "pause" : "resume" });
      }
    });
    window.addEventListener("keyup", (e) => {
      if (map[e.code]) input[map[e.code]] = false;
    });
    document.querySelectorAll("#touch [data-key]").forEach((btn) => {
      const k = btn.dataset.key;
      const key = k === "up" ? "up" : k === "down" ? "down" : k === "left" ? "left" : k === "right" ? "right" : "brake";
      const on = (v) => (e) => { e.preventDefault(); input[key] = v; };
      btn.addEventListener("pointerdown", on(true));
      btn.addEventListener("pointerup", on(false));
      btn.addEventListener("pointerleave", on(false));
    });
  }

  return {
    init() {
      makeRenderer();
      makeSmokeTex();
      buildMenu();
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
