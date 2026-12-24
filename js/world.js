const World = (() => {
  function rngFrom(seed) {
    return Levels.mulberry32(seed);
  }

  function addLights(scene, theme, quality) {
    const hemi = new THREE.HemisphereLight(theme.hemi, 0x222222, theme.night ? 0.7 : 1.05);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(theme.night ? 0x445577 : 0xffffff, theme.night ? 0.28 : 0.22));
    const sun = new THREE.DirectionalLight(theme.sun, theme.night ? 0.85 : 1.45);
    sun.position.set(40, 70, 20);
    sun.castShadow = quality !== "low";
    if (sun.castShadow) {
      sun.shadow.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
      sun.shadow.camera.left = -80;
      sun.shadow.camera.right = 80;
      sun.shadow.camera.top = 80;
      sun.shadow.camera.bottom = -80;
    }
    scene.add(sun);
    if (theme.night) {
      const fill = new THREE.PointLight(0x66e0ff, 0.6, 120);
      fill.position.set(0, 18, 0);
      scene.add(fill);
    }
    return { sun, hemi };
  }

  function ground(scene, theme, size) {
    const g = new THREE.Mesh(
      new THREE.CircleGeometry(size, 48),
      new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 0.95, metalness: 0.02 })
    );
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    scene.add(g);
  }

  function building(rng, theme) {
    const w = 4 + rng() * 8;
    const d = 4 + rng() * 8;
    const h = 6 + rng() * (theme.night ? 28 : 16);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: theme.night ? 0x151a28 : 0x8a93a3,
        roughness: 0.7,
        metalness: 0.15,
        emissive: theme.night ? 0x112244 : 0x000000,
        emissiveIntensity: theme.night ? 0.25 : 0,
      })
    );
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (theme.night) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.7, h * 0.7, d * 0.7),
        new THREE.MeshStandardMaterial({
          color: 0x223344, emissive: rng() > 0.5 ? 0x66ccff : 0xffcc66, emissiveIntensity: 0.35, transparent: true, opacity: 0.25,
        })
      );
      win.position.y = h / 2;
      mesh.add(win);
    }
    return mesh;
  }

  function cone() {
    const g = new THREE.Group();
    const c = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.7, 10),
      new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5 })
    );
    c.position.y = 0.35;
    c.castShadow = true;
    g.add(c);
    g.userData.radius = 0.4;
    return g;
  }

  function parkedCar(color) {
    const m = Cars.createMesh(color);
    m.userData.radius = 1.4;
    return m;
  }

  function makeTrackPoints(level, rng) {
    const pts = [];
    const n = 8 + Math.floor(level.difficulty * 6);
    const baseR = 38 + level.difficulty * 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const wobble = 0.72 + rng() * 0.5;
      const r = baseR * wobble;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * (0.78 + rng() * 0.3)));
    }
    return pts;
  }

  function sampleCurve(curve, count) {
    const pts = [];
    for (let i = 0; i <= count; i++) pts.push(curve.getPointAt(i / count));
    return pts;
  }

  function buildRoad(scene, samples, width, theme) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const n = samples[Math.min(samples.length - 1, i + 1)].clone().sub(samples[Math.max(0, i - 1)]);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const l = p.clone().addScaledVector(side, width / 2);
      const r = p.clone().addScaledVector(side, -width / 2);
      positions.push(l.x, 0.03, l.z, r.x, 0.03, r.z);
      uvs.push(0, i / 8, 1, i / 8);
      if (i < samples.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const road = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide })
    );
    road.receiveShadow = true;
    scene.add(road);

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, emissive: theme.night ? 0x333333 : 0x000000 });
    for (let i = 0; i < samples.length - 1; i += 3) {
      const p = samples[i];
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 1.4), lineMat);
      mark.position.set(p.x, 0.05, p.z);
      const nxt = samples[Math.min(samples.length - 1, i + 1)];
      mark.lookAt(nxt.x, 0.05, nxt.z);
      scene.add(mark);
    }
    return road;
  }

  function closestOnSamples(samples, x, z) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const dx = samples[i].x - x;
      const dz = samples[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD), point: samples[best] };
  }

  function buildRacing(scene, level, rng, quality) {
    const theme = level.theme;
    scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.Fog(theme.fog, 50, theme.night ? 140 : 180);
    addLights(scene, theme, quality);
    ground(scene, theme, 160);

    const pts = makeTrackPoints(level, rng);
    const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.35);
    const samples = sampleCurve(curve, 240);
    const width = 11 - level.difficulty * 1.6;
    buildRoad(scene, samples, width, theme);

    const barrierMatA = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.45 });
    const barrierMatB = new THREE.MeshStandardMaterial({ color: 0xd7263d, roughness: 0.45 });
    for (let i = 16; i < samples.length - 8; i += 5) {
      const p = samples[i];
      const n = samples[(i + 1) % samples.length].clone().sub(samples[i]);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const yaw = Math.atan2(n.x, n.z);
      [-1, 1].forEach((dir, idx) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 1.5), (i + idx) % 10 < 5 ? barrierMatA : barrierMatB);
        b.position.set(p.x + side.x * dir * (width * 0.62), 0.28, p.z + side.z * dir * (width * 0.62));
        b.rotation.y = yaw;
        b.castShadow = true;
        scene.add(b);
      });
    }

    const obstacles = [];
    const checkpoints = [];
    const cpCount = 6 + Math.floor(level.difficulty * 4);
    for (let i = 0; i < cpCount; i++) {
      const idx = Math.floor(((i + 1) / (cpCount + 1)) * (samples.length - 1));
      const p = samples[idx];
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(width * 0.42, 0.12, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.8 })
      );
      gate.position.set(p.x, 2.2, p.z);
      const nxt = samples[Math.min(samples.length - 1, idx + 2)];
      gate.lookAt(nxt.x, 2.2, nxt.z);
      scene.add(gate);
      checkpoints.push({ x: p.x, z: p.z, r: width * 0.7, mesh: gate, hit: false });
    }

    const finish = samples[0];
    const finishNext = samples[2];
    const finishMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, 0.06, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f4, emissive: 0x111111 })
    );
    finishMesh.position.set(finish.x, 0.06, finish.z);
    finishMesh.rotation.y = Math.atan2(finishNext.x - finish.x, finishNext.z - finish.z);
    scene.add(finishMesh);

    for (let i = 0; i < 28; i++) {
      const b = building(rng, theme);
      const a = rng() * Math.PI * 2;
      const r = 70 + rng() * 50;
      b.position.x = Math.cos(a) * r;
      b.position.z = Math.sin(a) * r;
      scene.add(b);
    }

    for (let i = 0; i < level.obstacles; i++) {
      const idx = Math.floor(rng() * samples.length);
      const p = samples[idx];
      const n = samples[(idx + 1) % samples.length].clone().sub(p);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const c = cone();
      const offset = (rng() > 0.5 ? 1 : -1) * (width * 0.28);
      c.position.set(p.x + side.x * offset, 0, p.z + side.z * offset);
      scene.add(c);
      obstacles.push({ type: "circle", x: c.position.x, z: c.position.z, r: 0.55, mesh: c });
    }

    const traffic = [];
    for (let i = 0; i < level.traffic; i++) {
      const mesh = Cars.createMesh([0xff5555, 0x55ff99, 0xffaa33, 0x8899ff][i % 4]);
      scene.add(mesh);
      traffic.push({
        mesh,
        t: rng(),
        speed: 0.018 + rng() * 0.02 + level.difficulty * 0.01,
        lane: (rng() - 0.5) * (width * 0.35),
      });
    }

    const start = samples[8];
    const next = samples[14];
    const heading = Math.atan2(next.x - start.x, next.z - start.z);

    return {
      kind: "racing",
      samples,
      curve,
      width,
      checkpoints,
      obstacles,
      traffic,
      finish: { x: finish.x, z: finish.z, r: width * 0.7 },
      start: { x: start.x, z: start.z, heading },
      parking: null,
    };
  }

  function buildParking(scene, level, rng, quality) {
    const theme = level.theme;
    scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.Fog(theme.fog, 40, 130);
    addLights(scene, theme, quality);
    ground(scene, theme, 90);

    const lot = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 50),
      new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.82, metalness: 0.08 })
    );
    lot.rotation.x = -Math.PI / 2;
    lot.position.y = 0.02;
    lot.receiveShadow = true;
    scene.add(lot);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x4a5564, roughness: 0.7 });
    const walls = [
      [0, 1.2, -25, 70, 2.4, 0.6],
      [0, 1.2, 25, 70, 2.4, 0.6],
      [-35, 1.2, 0, 0.6, 2.4, 50],
      [35, 1.2, 0, 0.6, 2.4, 50],
    ];
    const obstacles = [];
    walls.forEach((w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w[3], w[4], w[5]), wallMat);
      m.position.set(w[0], w[1], w[2]);
      m.castShadow = true;
      scene.add(m);
    });
    obstacles.push({ x: 0, z: -25, r: 0, box: { minX: -35, maxX: 35, minZ: -25.4, maxZ: -24.6 } });
    obstacles.push({ x: 0, z: 25, r: 0, box: { minX: -35, maxX: 35, minZ: 24.6, maxZ: 25.4 } });
    obstacles.push({ x: -35, z: 0, r: 0, box: { minX: -35.4, maxX: -34.6, minZ: -25, maxZ: 25 } });
    obstacles.push({ x: 35, z: 0, r: 0, box: { minX: 34.6, maxX: 35.4, minZ: -25, maxZ: 25 } });

    const bayW = level.parallel ? 6.2 : Math.max(2.55, 2.85 - level.difficulty * 0.25);
    const bayD = level.parallel ? 2.6 : 5.3 - level.difficulty * 0.3;
    const bayCenters = [];
    for (let i = 0; i < 8; i++) bayCenters.push(-18 + i * 6);
    const bayIndex = 1 + Math.floor(rng() * 6);
    const targetX = level.parallel ? 8 : bayCenters[bayIndex];
    const targetZ = level.parallel ? -16 : -14;
    const heading = level.parallel ? Math.PI / 2 : (level.reversePark ? Math.PI : 0);

    const bay = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff, emissive: 0x00c8e0, emissiveIntensity: 0.55, transparent: true, opacity: 0.45,
      })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.rotation.z = level.parallel ? Math.PI / 2 : 0;
    bay.position.set(targetX, 0.04, targetZ);
    scene.add(bay);

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    for (let i = 0; i < 9; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 5.2), lineMat);
      line.position.set(-21 + i * 6, 0.04, -14);
      scene.add(line);
    }

    bayCenters.forEach((cx, i) => {
      const isTarget = !level.parallel && Math.abs(cx - targetX) < 0.1;
      if (isTarget) return;
      if (level.n <= 8 && Math.abs(cx - targetX) < 6.1 && rng() > 0.55) return;
      if (rng() < 0.18) return;
      const pc = parkedCar([0xcfd8e3, 0xc44536, 0x2f6f4e, 0x2b4c7e, 0xd4a017][i % 5]);
      pc.position.set(cx, 0, -14);
      pc.rotation.y = Math.PI;
      scene.add(pc);
      obstacles.push({
        type: "car",
        x: cx,
        z: -14,
        heading: Math.PI,
        hw: 0.98,
        hl: 2.2,
        r: 1.55,
      });
    });

    for (let i = 0; i < Math.floor(level.obstacles / 2); i++) {
      const c = cone();
      c.position.set(-20 + rng() * 40, 0, -4 + rng() * 16);
      if (Math.hypot(c.position.x - targetX, c.position.z - targetZ) < 5) continue;
      scene.add(c);
      obstacles.push({ type: "circle", x: c.position.x, z: c.position.z, r: 0.5 });
    }

    for (let i = 0; i < 10; i++) {
      const b = building(rng, theme);
      b.position.set(-50 + i * 11, 0, -38 - rng() * 8);
      scene.add(b);
    }

    for (let i = 0; i < 6; i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0x222831 }));
      pole.position.set(-24 + i * 10, 2.6, -22);
      scene.add(pole);
      const lamp = new THREE.PointLight(0xfff1c9, theme.night ? 1.4 : 0.35, 18);
      lamp.position.set(-24 + i * 10, 5.1, -22);
      scene.add(lamp);
    }

    return {
      kind: "parking",
      samples: [],
      width: 8,
      checkpoints: [],
      obstacles,
      traffic: [],
      finish: null,
      start: { x: 0, z: 16, heading: Math.PI },
      parking: {
        x: targetX, z: targetZ, w: bayW, d: bayD, heading, mesh: bay,
        parallel: level.parallel, reverse: level.reversePark,
      },
    };
  }

  function buildMixed(scene, level, rng, quality) {
    const race = buildRacing(scene, level, rng, quality);
    const parkLevel = Object.assign({}, level, { obstacles: Math.max(4, level.obstacles - 4) });
    const finish = race.finish;
    const bayW = 2.8;
    const bayD = 5.2;
    const targetX = finish.x + 10;
    const targetZ = finish.z + 8;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 16),
      new THREE.MeshStandardMaterial({ color: level.theme.road, roughness: 0.9 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(targetX, 0.025, targetZ);
    scene.add(pad);
    const bay = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00c8e0, emissiveIntensity: 0.6, transparent: true, opacity: 0.5 })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.position.set(targetX, 0.05, targetZ);
    scene.add(bay);
    race.kind = "mixed";
    race.parking = { x: targetX, z: targetZ, w: bayW, d: bayD, heading: 0, mesh: bay, parallel: false, reverse: level.reversePark };
    race.obstacles.push({ type: "car", x: targetX + 4.2, z: targetZ, heading: 0, hw: 0.98, hl: 2.2, r: 1.55 });
    const pc = parkedCar(0x333333);
    pc.position.set(targetX + 4.2, 0, targetZ);
    scene.add(pc);
    return race;
  }

  function build(scene, level, quality) {
    const rng = rngFrom(level.rngSeed);
    if (level.type === "parking") return buildParking(scene, level, rng, quality);
    if (level.type === "mixed") return buildMixed(scene, level, rng, quality);
    return buildRacing(scene, level, rng, quality);
  }

  function onRoad(world, x, z) {
    if (world.kind === "parking") {
      return Math.abs(x) < 34 && Math.abs(z) < 24;
    }
    const c = closestOnSamples(world.samples, x, z);
    return c.dist < world.width * 0.55;
  }

  function axesOf(heading) {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    return [
      { x: fx, z: fz },
      { x: fz, z: -fx },
    ];
  }

  function projectOBB(obb, axis) {
    const ax = axesOf(obb.heading);
    const r = Math.abs(ax[0].x * axis.x + ax[0].z * axis.z) * obb.hl
      + Math.abs(ax[1].x * axis.x + ax[1].z * axis.z) * obb.hw;
    const c = obb.x * axis.x + obb.z * axis.z;
    return { min: c - r, max: c + r };
  }

  function obbMTV(a, b) {
    const axes = axesOf(a.heading).concat(axesOf(b.heading));
    let minOverlap = Infinity;
    let mtv = null;
    for (const axis of axes) {
      const pa = projectOBB(a, axis);
      const pb = projectOBB(b, axis);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const dir = (a.x - b.x) * axis.x + (a.z - b.z) * axis.z < 0 ? -1 : 1;
        mtv = { x: axis.x * dir * (overlap + 0.04), z: axis.z * dir * (overlap + 0.04) };
      }
    }
    return mtv;
  }

  function playerOBB(p) {
    return { x: p.x, z: p.z, heading: p.heading, hw: 0.96, hl: 2.15 };
  }

  function resolveCollisions(world, p) {
    let hit = null;
    const body = playerOBB(p);

    for (let iter = 0; iter < 3; iter++) {
      body.x = p.x;
      body.z = p.z;
      body.heading = p.heading;

      for (const o of world.obstacles) {
        if (o.box) {
          const nx = Math.max(o.box.minX, Math.min(p.x, o.box.maxX));
          const nz = Math.max(o.box.minZ, Math.min(p.z, o.box.maxZ));
          let dx = p.x - nx;
          let dz = p.z - nz;
          let dist = Math.hypot(dx, dz);
          const need = 1.2;
          if (dist < need) {
            if (dist < 0.001) {
              dx = p.x - (o.box.minX + o.box.maxX) / 2;
              dz = p.z - (o.box.minZ + o.box.maxZ) / 2;
              dist = Math.hypot(dx, dz) || 1;
            }
            p.x += (dx / dist) * (need - dist + 0.02);
            p.z += (dz / dist) * (need - dist + 0.02);
            hit = o;
          }
        } else if (o.type === "car") {
          const mtv = obbMTV(body, o);
          if (mtv) {
            p.x += mtv.x;
            p.z += mtv.z;
            hit = o;
          }
        } else {
          const dx = p.x - o.x;
          const dz = p.z - o.z;
          const dist = Math.hypot(dx, dz) || 0.001;
          const need = 1.25 + (o.r || 0.5);
          if (dist < need) {
            p.x += (dx / dist) * (need - dist + 0.02);
            p.z += (dz / dist) * (need - dist + 0.02);
            hit = o;
          }
        }
      }

      for (const t of world.traffic) {
        const other = {
          x: t.mesh.position.x,
          z: t.mesh.position.z,
          heading: t.mesh.rotation.y,
          hw: 0.98,
          hl: 2.2,
        };
        const mtv = obbMTV(body, other);
        if (mtv) {
          p.x += mtv.x;
          p.z += mtv.z;
          hit = t;
        }
      }
    }

    if (hit) {
      p.speed *= 0.15;
      p.vx *= 0.2;
      p.vz *= 0.2;
    }
    return hit;
  }

  function hitObstacle(world, x, z, radius) {
    return resolveCollisions(world, { x, z, heading: 0, radius, speed: 0, vx: 0, vz: 0 });
  }

  function updateTraffic(world, dt) {
    if (!world.curve) return;
    world.traffic.forEach((t) => {
      t.t = (t.t + t.speed * dt) % 1;
      const p = world.curve.getPointAt(t.t);
      const tan = world.curve.getTangentAt(t.t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      t.mesh.position.set(p.x + side.x * t.lane, 0, p.z + side.z * t.lane);
      t.mesh.rotation.y = Math.atan2(tan.x, tan.z);
    });
  }

  function parkedOk(world, p) {
    const b = world.parking;
    if (!b) return false;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const localX = Math.cos(-b.heading) * dx - Math.sin(-b.heading) * dz;
    const localZ = Math.sin(-b.heading) * dx + Math.cos(-b.heading) * dz;
    const blocked = world.obstacles.some((o) => o.type === "car" && Math.hypot(o.x - b.x, o.z - b.z) < 2.2);
    if (blocked) return false;
    const inside = Math.abs(p.x - b.x) < Math.max(1.15, b.w * 0.48) && Math.abs(p.z - b.z) < b.d * 0.48;
    let dh = Math.abs(((p.heading - b.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const aligned = dh < 0.38 || Math.abs(dh - Math.PI) < 0.38;
    const stopped = Math.abs(p.speed) < 0.7;
    return inside && aligned && stopped;
  }

  return { build, onRoad, hitObstacle, resolveCollisions, updateTraffic, parkedOk, closestOnSamples };
})();
