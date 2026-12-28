const VFX = (() => {
  let scene = null;
  let smokeTex = null;
  let sparkTex = null;
  let dustTex = null;
  const pool = [];
  const live = [];
  const skids = [];
  let skidIdx = 0;
  let weather = null;
  let weatherKind = "none";
  let overlay = null;
  let overlayCtx = null;
  let flashAmt = 0;
  const MAX_PARTICLES = 120;
  const MAX_SKIDS = 72;

  function makeTex(draw) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    draw(c.getContext("2d"));
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function ensureTextures() {
    if (smokeTex) return;
    smokeTex = makeTex((ctx) => {
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0, "rgba(235,235,235,0.9)");
      g.addColorStop(1, "rgba(235,235,235,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    sparkTex = makeTex((ctx) => {
      const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 18);
      g.addColorStop(0, "rgba(255,236,180,1)");
      g.addColorStop(0.35, "rgba(255,150,40,0.85)");
      g.addColorStop(1, "rgba(255,80,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    dustTex = makeTex((ctx) => {
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      g.addColorStop(0, "rgba(196,164,112,0.7)");
      g.addColorStop(1, "rgba(196,164,112,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
  }

  function sprite(map, color) {
    const mat = new THREE.SpriteMaterial({
      map,
      color: color || 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    s.userData.sharedAsset = true;
    return s;
  }

  function acquire(kind) {
    let p = pool.find((item) => !item.busy && item.kind === kind);
    if (!p) {
      const map = kind === "spark" ? sparkTex : kind === "dust" ? dustTex : smokeTex;
      const mesh = sprite(map, 0xffffff);
      scene.add(mesh);
      p = { mesh, kind, busy: false };
      pool.push(p);
    }
    p.busy = true;
    p.mesh.visible = true;
    return p;
  }

  function release(p) {
    p.busy = false;
    p.mesh.visible = false;
    p.mesh.material.opacity = 0;
  }

  function emit(kind, x, y, z, opts) {
    if (!scene || live.length >= MAX_PARTICLES) return;
    ensureTextures();
    opts = opts || {};
    const p = acquire(kind);
    const spread = opts.spread == null ? 0.5 : opts.spread;
    p.mesh.position.set(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
    const size = opts.size || (kind === "spark" ? 0.18 : 0.7);
    p.mesh.scale.set(size, size, size);
    p.mesh.material.color.set(opts.color || (kind === "spark" ? 0xffc078 : kind === "dust" ? 0xc4a470 : 0xd8d8d8));
    p.mesh.material.opacity = opts.opacity == null ? (kind === "spark" ? 0.95 : 0.42) : opts.opacity;
    p.mesh.material.blending = kind === "spark" ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.vx = (Math.random() - 0.5) * (opts.speed || (kind === "spark" ? 7 : 1.6));
    p.vy = opts.lift == null ? (kind === "spark" ? 2.4 + Math.random() * 2.4 : 0.5 + Math.random() * 0.7) : opts.lift;
    p.vz = (Math.random() - 0.5) * (opts.speed || (kind === "spark" ? 7 : 1.6));
    p.life = opts.life || (kind === "spark" ? 0.38 : 0.75);
    p.maxLife = p.life;
    p.grow = opts.grow == null ? (kind === "spark" ? 0.4 : 1.7) : opts.grow;
    p.gravity = kind === "spark" ? 10 : 0.35;
    live.push(p);
  }

  function burst(kind, x, y, z, count, opts) {
    for (let i = 0; i < count; i++) emit(kind, x, y, z, opts);
  }

  function ensureSkids() {
    if (skids.length) return;
    const geo = new THREE.PlaneGeometry(0.28, 0.9);
    for (let i = 0; i < MAX_SKIDS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x111111,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.userData.sharedAsset = true;
      scene.add(mesh);
      skids.push({ mesh, life: 0 });
    }
  }

  function addSkid(x, z, heading) {
    if (!scene) return;
    ensureSkids();
    const s = skids[skidIdx++ % MAX_SKIDS];
    s.mesh.visible = true;
    s.mesh.position.set(x, 0.045, z);
    s.mesh.rotation.z = -heading;
    s.mesh.material.opacity = 0.38;
    s.life = 4.5;
  }

  function weatherFor(theme) {
    if (!theme) return "none";
    if (theme.skyMap === "snowy-overcast" || theme.ground === 0xf2f6fa) return "snow";
    if (theme.skyMap === "desert-haze") return "dust";
    if (theme.night || theme.skyMap === "storm-clouds" || theme.skyMap === "overcast") return "rain";
    return "none";
  }

  function buildWeather(kind, count) {
    if (weather) {
      scene.remove(weather.points);
      weather.geo.dispose();
      weather.mat.dispose();
      weather = null;
    }
    weatherKind = kind;
    if (kind === "none" || !scene) return;
    const geo = new THREE.BufferGeometry();
    if (kind === "rain") {
      const pos = new Float32Array(count * 6);
      for (let i = 0; i < count; i++) {
        const x = (Math.random() - 0.5) * 70;
        const y = Math.random() * 28;
        const z = (Math.random() - 0.5) * 70;
        pos[i * 6] = x;
        pos[i * 6 + 1] = y;
        pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x + 0.04;
        pos[i * 6 + 4] = y - 0.92;
        pos[i * 6 + 5] = z;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xb7cce0, transparent: true, opacity: 0.42, depthWrite: false,
      });
      const lines = new THREE.LineSegments(geo, mat);
      lines.userData.sharedAsset = true;
      scene.add(lines);
      weather = { points: lines, geo, mat, count, kind };
      return;
    }
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = Math.random() * 28;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: kind === "snow" ? 0xf4f7fb : 0xd2b48c,
      size: kind === "snow" ? 0.26 : 0.2,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.userData.sharedAsset = true;
    scene.add(points);
    weather = { points, geo, mat, count, kind };
  }

  function updateWeather(dt, cam) {
    if (!weather || !cam) return;
    const pos = weather.geo.attributes.position.array;
    const fall = weather.kind === "rain" ? 28 : weather.kind === "snow" ? 4.5 : 2.2;
    const drift = weather.kind === "dust" ? 6 : weather.kind === "snow" ? 1.4 : 1.2;
    if (weather.kind === "rain") {
      for (let i = 0; i < weather.count; i++) {
        const a = i * 6;
        const dx = Math.sin(i + performance.now() * 0.001) * drift * dt;
        const dy = fall * dt;
        const dz = Math.cos(i * 0.7) * drift * dt * 0.4;
        pos[a] += dx; pos[a + 1] -= dy; pos[a + 2] += dz;
        pos[a + 3] += dx; pos[a + 4] -= dy; pos[a + 5] += dz;
        if (pos[a + 1] < 0) {
          const x = cam.x + (Math.random() - 0.5) * 70;
          const y = 16 + Math.random() * 14;
          const z = cam.z + (Math.random() - 0.5) * 70;
          pos[a] = x; pos[a + 1] = y; pos[a + 2] = z;
          pos[a + 3] = x + 0.04; pos[a + 4] = y - 0.92; pos[a + 5] = z;
        }
      }
    } else {
      for (let i = 0; i < weather.count; i++) {
        pos[i * 3] += Math.sin(i + performance.now() * 0.001) * drift * dt;
        pos[i * 3 + 1] -= fall * dt;
        pos[i * 3 + 2] += Math.cos(i * 0.7) * drift * dt * 0.4;
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3] = cam.x + (Math.random() - 0.5) * 70;
          pos[i * 3 + 1] = 16 + Math.random() * 14;
          pos[i * 3 + 2] = cam.z + (Math.random() - 0.5) * 70;
        }
      }
    }
    weather.geo.attributes.position.needsUpdate = true;
    weather.points.position.set(0, 0, 0);
  }

  function ensureOverlay() {
    overlay = document.getElementById("fx-canvas");
    if (!overlay) return;
    overlayCtx = overlay.getContext("2d");
  }

  function drawSpeed(speed, width, height) {
    if (!overlayCtx) ensureOverlay();
    if (!overlayCtx) return;
    if (overlay.width !== width || overlay.height !== height) {
      overlay.width = width;
      overlay.height = height;
    }
    overlayCtx.clearRect(0, 0, width, height);
    const t = Math.max(0, Math.min(1, (speed - 36) / 130));
    if (flashAmt > 0.02) {
      overlayCtx.fillStyle = "rgba(196,83,74," + (flashAmt * 0.28) + ")";
      overlayCtx.fillRect(0, 0, width, height);
    }
    if (t <= 0.02 && flashAmt <= 0.02) return;
    if (t <= 0.02) return;
    const g = overlayCtx.createRadialGradient(width / 2, height / 2, height * 0.2, width / 2, height / 2, height * 0.78);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0," + (0.16 + t * 0.28) + ")");
    overlayCtx.fillStyle = g;
    overlayCtx.fillRect(0, 0, width, height);
    overlayCtx.strokeStyle = "rgba(243,239,230," + (0.06 + t * 0.14) + ")";
    overlayCtx.lineWidth = 1.2;
    const streaks = 12 + Math.floor(t * 20);
    for (let i = 0; i < streaks; i++) {
      const a = (i / streaks) * Math.PI * 2 + performance.now() * 0.0004;
      const r0 = height * (0.28 + (i % 5) * 0.03);
      const r1 = r0 + 40 + t * 90;
      overlayCtx.beginPath();
      overlayCtx.moveTo(width / 2 + Math.cos(a) * r0, height / 2 + Math.sin(a) * r0);
      overlayCtx.lineTo(width / 2 + Math.cos(a) * r1, height / 2 + Math.sin(a) * r1);
      overlayCtx.stroke();
    }
  }

  function clearOverlay() {
    if (!overlayCtx) ensureOverlay();
    if (overlayCtx) overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
  }

  return {
    attach(targetScene) {
      scene = targetScene;
      live.length = 0;
      pool.forEach((p) => {
        p.busy = false;
        if (p.mesh) p.mesh.visible = false;
      });
      skids.forEach((s) => {
        s.life = 0;
        s.mesh.visible = false;
      });
      ensureTextures();
      ensureOverlay();
    },
    reset() {
      live.splice(0).forEach(release);
      skids.forEach((s) => {
        s.life = 0;
        s.mesh.visible = false;
      });
      if (weather && scene) {
        scene.remove(weather.points);
        weather = null;
      }
      weatherKind = "none";
      clearOverlay();
    },
    startWeather(theme, quality) {
      const kind = weatherFor(theme);
      const count = quality === "low" ? 320 : quality === "medium" ? 640 : 980;
      buildWeather(kind, count);
    },
    smoke(x, z, heading) {
      burst("smoke", x - Math.sin(heading) * 1.35, 0.22, z - Math.cos(heading) * 1.35, 3, { size: 0.62, life: 0.9 });
    },
    dust(x, z) {
      burst("dust", x, 0.18, z, 2, { size: 0.7, color: 0xc4a470 });
    },
    exhaust(x, z, heading) {
      emit("smoke", x - Math.sin(heading) * 2.05, 0.28, z - Math.cos(heading) * 2.05, {
        size: 0.32, opacity: 0.26, life: 0.55, speed: 0.7, spread: 0.16,
      });
      emit("smoke", x - Math.sin(heading) * 2.15 + 0.18, 0.26, z - Math.cos(heading) * 2.15, {
        size: 0.22, opacity: 0.18, life: 0.4, speed: 0.5, spread: 0.12,
      });
    },
    sparks(x, z) {
      burst("spark", x, 0.45, z, 18, { size: 0.24, speed: 9, life: 0.52, spread: 0.7 });
    },
    flash(amount) {
      flashAmt = Math.max(flashAmt, amount || 0.4);
    },
    skid(x, z, heading, width) {
      const side = width || 0.72;
      addSkid(x + Math.cos(heading) * side, z - Math.sin(heading) * side, heading);
      addSkid(x - Math.cos(heading) * side, z + Math.sin(heading) * side, heading);
    },
    pulseWorld(world, t) {
      if (!world) return;
      (world.checkpoints || []).forEach((cp, i) => {
        if (!cp.mesh || cp.hit) return;
        const wave = 0.7 + Math.sin(t * 3.2 + i) * 0.25;
        cp.mesh.material.emissiveIntensity = wave;
        cp.mesh.scale.setScalar(1 + Math.sin(t * 2.4 + i) * 0.02);
        if (cp.ring) {
          cp.ring.material.emissiveIntensity = 0.38 + Math.sin(t * 3.4 + i) * 0.18;
          cp.ring.material.opacity = 0.32 + Math.sin(t * 2.8 + i) * 0.1;
        }
      });
      (world.checkpoints || []).forEach((cp) => {
        if (cp.ring && cp.hit) cp.ring.material.opacity = 0.16;
      });
      if (world.parking && world.parking.mesh) {
        world.parking.mesh.material.emissiveIntensity = 0.45 + Math.sin(t * 3) * 0.2;
      }
    },
    update(dt, cam, speedKmh) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.life -= dt;
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.multiplyScalar(1 + dt * p.grow);
        if (p.kind === "smoke") p.mesh.material.opacity *= 0.994;
        p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.55);
        if (p.life <= 0) {
          release(p);
          live.splice(i, 1);
        }
      }
      skids.forEach((s) => {
        if (s.life <= 0) return;
        s.life -= dt;
        s.mesh.material.opacity = Math.max(0, s.life / 4.5) * 0.38;
        if (s.life <= 0) s.mesh.visible = false;
      });
      updateWeather(dt, cam);
      flashAmt = Math.max(0, flashAmt - dt * 2.4);
      if (overlay) drawSpeed(speedKmh || 0, window.innerWidth, window.innerHeight);
    },
    clearOverlay,
  };
})();
window.VFX = VFX;
