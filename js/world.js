const World = (() => {
  function rngFrom(seed) {
    return Levels.mulberry32(seed);
  }

  function alignAlongTrack(mesh, from, to) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    if (dx * dx + dz * dz < 1e-6) return false;
    mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    return true;
  }

  function canvasTex(draw, size) {
    const c = document.createElement("canvas");
    c.width = c.height = size || 256;
    draw(c.getContext("2d"), c.width);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  function grassTexture(theme) {
    return canvasTex((ctx, s) => {
      ctx.fillStyle = theme.night ? "#243022" : "#4d7a38";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4200; i++) {
        const g = 80 + Math.random() * 90;
        ctx.fillStyle = `rgba(${28 + Math.random() * 50},${g},${24 + Math.random() * 28},0.7)`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 3 + Math.random() * 4);
      }
    }, 256);
  }

  function concreteTexture() {
    return canvasTex((ctx, s) => {
      ctx.fillStyle = "#6d7278";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const v = 90 + Math.random() * 50;
        ctx.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
      }
    }, 256);
  }

  function addLights(scene, theme, quality) {
    const hemi = new THREE.HemisphereLight(theme.hemi, theme.night ? 0x10151f : 0x3a4630, theme.night ? 1.05 : 0.68);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(theme.night ? 0x6d82a8 : 0xfff4e4, theme.night ? 0.48 : 0.1));
    const sun = new THREE.DirectionalLight(theme.sun, theme.night ? 1.55 : 2.78);
    const dir = theme.sunDir || [0.35, 0.85, 0.25];
    sun.position.set(dir[0] * 80, dir[1] * 80, dir[2] * 80);
    sun.castShadow = quality !== "low";
    if (sun.castShadow) {
      const map = quality === "high" ? 1536 : 1024;
      sun.shadow.mapSize.set(map, map);
      sun.shadow.camera.left = -32;
      sun.shadow.camera.right = 32;
      sun.shadow.camera.top = 32;
      sun.shadow.camera.bottom = -32;
      sun.shadow.camera.near = 3.5;
      sun.shadow.camera.far = 130;
      sun.shadow.bias = -0.00024;
      sun.shadow.normalBias = 0.026;
      sun.shadow.radius = quality === "high" ? 4.2 : 1.9;
    }
    scene.add(sun);
    scene.add(sun.target);
    const fill = new THREE.DirectionalLight(theme.night ? 0x7f96c4 : 0xa8bdd4, theme.night ? 0.32 : 0.34);
    fill.position.set(-dir[0] * 40, 28, -dir[2] * 40);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(theme.night ? 0xff8a4a : 0xffe2b8, theme.night ? 0.38 : 0.64);
    rim.position.set(-dir[2] * 36, 16, dir[0] * 36);
    scene.add(rim);
    return { sun, hemi, fill, rim, sunDir: dir };
  }

  let wetRoads = false;

  function applyAtmosphere(scene, theme, renderer) {
    wetRoads = !!(theme.night || theme.skyMap === "storm-clouds" || theme.skyMap === "overcast" || theme.skyMap === "snowy-overcast");
    if (window.Assets && Assets.ready) Assets.applySky(scene, renderer, theme.skyMap, theme.night);
    else scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.FogExp2(theme.fog, theme.night ? 0.0049 : 0.0029);
  }

  function ground(scene, theme, size) {
    const mat = window.Assets && Assets.ready ? Assets.makeGrassMaterial(theme) : new THREE.MeshStandardMaterial({
      map: grassTexture(theme),
      color: theme.ground,
      roughness: 0.96,
      metalness: 0.02,
    });
    const g = new THREE.Mesh(new THREE.CircleGeometry(size, 64), mat);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    scene.add(g);
  }

  function building(rng, theme) {
    if (window.Assets && Assets.props["apartment-block"]) {
      const block = Assets.cloneProp("apartment-block");
      const s = 0.62 + rng() * 0.42;
      block.scale.setScalar(s);
      block.rotation.y = rng() * Math.PI * 2;
      return block;
    }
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
    return mesh;
  }

  function tree(rng) {
    if (window.Assets && Assets.props.aspen) {
      const t = Assets.cloneProp("aspen");
      const s = 0.7 + rng() * 0.45;
      t.scale.setScalar(s);
      t.rotation.y = rng() * Math.PI * 2;
      return t;
    }
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a3b22 }));
    trunk.position.y = 1.1;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), new THREE.MeshStandardMaterial({ color: 0x2f6b32 }));
    crown.position.y = 2.8;
    g.add(trunk, crown);
    return g;
  }

  function lamp() {
    if (window.Assets && Assets.props["street-lamp"]) return Assets.cloneProp("street-lamp");
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0x222831 }));
    pole.position.y = 2.6;
    const g = new THREE.Group();
    g.add(pole);
    return g;
  }

  function cone() {
    if (window.Assets && Assets.props["traffic-cone"]) {
      const c = Assets.cloneProp("traffic-cone");
      c.userData.radius = 0.4;
      return c;
    }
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

  function parkedCar(color, index) {
    const m = Cars.createMesh(color, { model: Cars.TRAFFIC[(index || 0) % Cars.TRAFFIC.length], low: false, traffic: true });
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

  function asphaltMat(rx, ry) {
    const mat = window.Assets && Assets.ready
      ? Assets.makeAsphaltMaterial(rx, ry)
      : new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide });
    if (wetRoads) {
      mat.roughness = 0.22;
      mat.metalness = 0.52;
      mat.envMapIntensity = 1.72;
      if (mat.clearcoat != null) {
        mat.clearcoat = 0.88;
        mat.clearcoatRoughness = 0.12;
      }
    }
    return mat;
  }

  function buildRoad(scene, samples, width, theme) {
    const positions = [];
    const uvs = [];
    const indices = [];
    let dist = 0;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      if (i > 0) dist += p.distanceTo(samples[i - 1]);
      const n = samples[Math.min(samples.length - 1, i + 1)].clone().sub(samples[Math.max(0, i - 1)]);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const l = p.clone().addScaledVector(side, width / 2);
      const r = p.clone().addScaledVector(side, -width / 2);
      positions.push(l.x, 0.03, l.z, r.x, 0.03, r.z);
      uvs.push(0, dist / 4, width / 4, dist / 4);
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
    const road = new THREE.Mesh(geo, asphaltMat(1, 1));
    road.receiveShadow = true;
    scene.add(road);

    const shoulder = new THREE.MeshStandardMaterial({
      color: theme.night ? 0x1c1a16 : theme.skyMap === "desert-haze" ? 0x8a7044 : 0x4a4638,
      roughness: 0.97,
      metalness: 0.02,
    });
    scene.add(buildRibbon(samples, width + 2.8, 0, 0.01, shoulder));
    const verge = new THREE.MeshStandardMaterial({
      color: theme.night ? 0x161410 : theme.skyMap === "desert-haze" ? 0x6f5a36 : 0x3d4a30,
      roughness: 1,
      metalness: 0,
    });
    scene.add(buildRibbon(samples, width + 5.2, 0, 0.006, verge));

    const curbMat = new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.78, metalness: 0.06 });
    scene.add(buildRibbon(samples, 0.34, width * 0.52, 0.07, curbMat));
    scene.add(buildRibbon(samples, 0.34, -width * 0.52, 0.07, curbMat));

    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xf3efe4,
      roughness: 0.38,
      emissive: theme.night ? 0x4a4334 : 0x000000,
      emissiveIntensity: theme.night ? 0.55 : 0,
    });
    scene.add(buildRibbon(samples, 0.12, width * 0.46, 0.058, edgeMat));
    scene.add(buildRibbon(samples, 0.12, -width * 0.46, 0.058, edgeMat));

    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xf7f2e4,
      roughness: 0.4,
      emissive: theme.night ? 0x3a3428 : 0x000000,
      emissiveIntensity: theme.night ? 0.42 : 0,
    });
    for (let i = 0; i < samples.length - 1; i += 4) {
      const p = samples[i];
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 1.85), lineMat);
      mark.position.set(p.x, 0.058, p.z);
      const nxt = samples[Math.min(samples.length - 1, i + 1)];
      if (!alignAlongTrack(mark, p, nxt)) continue;
      scene.add(mark);
    }

    if (wetRoads) {
      const puddleMat = new THREE.MeshPhysicalMaterial({
        color: 0x18212a,
        roughness: 0.06,
        metalness: 0.72,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      for (let i = 18; i < samples.length - 10; i += 34) {
        const p = samples[i];
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.2 + (i % 5) * 0.22, 24), puddleMat);
        puddle.rotation.x = -Math.PI / 2;
        puddle.scale.set(1.8, 0.48, 1);
        puddle.position.set(p.x + ((i % 3) - 1) * 1.8, 0.072, p.z);
        puddle.receiveShadow = true;
        scene.add(puddle);
      }
    }

    const seamMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.78, metalness: 0.1 });
    for (let i = 20; i < samples.length - 10; i += 38) {
      const p = samples[i];
      const seam = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.018, 0.06), seamMat);
      seam.position.set(p.x, 0.069, p.z);
      const nxt = samples[Math.min(samples.length - 1, i + 1)];
      if (!alignAlongTrack(seam, p, nxt)) continue;
      scene.add(seam);
    }
    return road;
  }

  function buildRibbon(samples, ribbonWidth, offset, y, mat) {
    const positions = [];
    const uvs = [];
    const indices = [];
    let dist = 0;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      if (i > 0) dist += p.distanceTo(samples[i - 1]);
      const n = samples[Math.min(samples.length - 1, i + 1)].clone().sub(samples[Math.max(0, i - 1)]);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const mid = p.clone().addScaledVector(side, offset);
      const l = mid.clone().addScaledVector(side, ribbonWidth / 2);
      const r = mid.clone().addScaledVector(side, -ribbonWidth / 2);
      positions.push(l.x, y, l.z, r.x, y, r.z);
      uvs.push(0, dist / 4, 1, dist / 4);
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
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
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

  function placeGuardrails(scene, samples, width) {
    const hasRail = window.Assets && Assets.props.guardrail;
    for (let i = 16; i < samples.length - 8; i += hasRail ? 4 : 5) {
      const p = samples[i];
      const n = samples[(i + 1) % samples.length].clone().sub(samples[i]);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const yaw = Math.atan2(n.x, n.z);
      [-1, 1].forEach((dir) => {
        if (hasRail) {
          const rail = Assets.cloneProp("guardrail");
          rail.position.set(p.x + side.x * dir * (width * 0.64), 0, p.z + side.z * dir * (width * 0.64));
          rail.rotation.y = yaw + (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
          scene.add(rail);
        } else {
          const b = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.55, 1.5),
            new THREE.MeshStandardMaterial({ color: dir > 0 ? 0xf2f2f2 : 0xd7263d, roughness: 0.45 })
          );
          b.position.set(p.x + side.x * dir * (width * 0.62), 0.28, p.z + side.z * dir * (width * 0.62));
          b.rotation.y = yaw;
          scene.add(b);
        }
      });
    }
  }

  function placeRoadside(scene, samples, width, rng, theme, quality) {
    const lampStep = quality === "low" ? 24 : quality === "medium" ? 18 : 12;
    for (let i = 10; i < samples.length - 6; i += lampStep) {
      const p = samples[i];
      const n = samples[(i + 1) % samples.length].clone().sub(p);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const post = lamp();
      const dir = i % (lampStep * 2) === 10 ? 1 : -1;
      post.position.set(p.x + side.x * dir * (width * 0.78), 0, p.z + side.z * dir * (width * 0.78));
      post.rotation.y = Math.atan2(-side.x * dir, -side.z * dir);
      scene.add(post);
      if (theme.night) {
        const light = new THREE.PointLight(0xffe2b0, 3.4, 34);
        light.position.set(post.position.x, 7.2, post.position.z);
        light.castShadow = quality === "high";
        if (light.castShadow) {
          light.shadow.mapSize.set(512, 512);
          light.shadow.bias = -0.001;
        }
        scene.add(light);
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.16, 16),
          new THREE.MeshBasicMaterial({ color: 0xffe7bd, toneMapped: false })
        );
        lens.position.set(post.position.x, 7.05, post.position.z);
        lens.lookAt(post.position.x, 0, post.position.z + 20);
        scene.add(lens);
      }
    }

    const desert = theme.skyMap === "desert-haze";
    const treeCount = desert ? (quality === "low" ? 6 : quality === "medium" ? 10 : 16) : quality === "low" ? 24 : quality === "medium" ? 36 : 52;
    for (let i = 0; i < treeCount; i++) {
      const idx = Math.floor(rng() * samples.length);
      const p = samples[idx];
      const n = samples[(idx + 1) % samples.length].clone().sub(p);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const dir = rng() > 0.5 ? 1 : -1;
      const t = tree(rng);
      t.position.set(p.x + side.x * dir * (width * 0.95 + 6 + rng() * 10), 0, p.z + side.z * dir * (width * 0.95 + 6 + rng() * 10));
      scene.add(t);
    }
  }

  function buildRacing(scene, level, rng, quality) {
    const theme = level.theme;
    applyAtmosphere(scene, theme, window.GameRenderer);
    const lights = addLights(scene, theme, quality);
    ground(scene, theme, 180);

    const pts = makeTrackPoints(level, rng);
    const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.35);
    const samples = sampleCurve(curve, 240);
    const width = 11 - level.difficulty * 1.6;
    buildRoad(scene, samples, width, theme);
    placeGuardrails(scene, samples, width);
    placeRoadside(scene, samples, width, rng, theme, quality);

    const obstacles = [];
    const checkpoints = [];
    const cpCount = 6 + Math.floor(level.difficulty * 4);
    for (let i = 0; i < cpCount; i++) {
      const idx = Math.floor(((i + 1) / (cpCount + 1)) * (samples.length - 1));
      const p = samples[idx];
      const nxt = samples[Math.min(samples.length - 1, idx + 2)];
      const gateR = Math.min(2.28, width * 0.3);
      const gateMat = new THREE.MeshStandardMaterial({
        color: 0xd4a054, emissive: 0xd4a054, emissiveIntensity: 0.82, metalness: 0.45, roughness: 0.22,
      });
      const gateGroup = new THREE.Group();
      gateGroup.position.set(p.x, 0, p.z);
      alignAlongTrack(gateGroup, p, nxt);
      const gate = new THREE.Mesh(new THREE.TorusGeometry(gateR, 0.048, 10, 40), gateMat);
      gate.position.y = 1.92;
      gateGroup.add(gate);
      [-1, 1].forEach((dir) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.92, 8), gateMat);
        post.position.set(dir * gateR, 0.96, 0);
        gateGroup.add(post);
      });
      scene.add(gateGroup);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(width * 0.13, width * 0.19, 36),
        new THREE.MeshStandardMaterial({
          color: 0xd4a054, emissive: 0xc4923e, emissiveIntensity: 0.55,
          transparent: true, opacity: 0.42, side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.07, p.z);
      scene.add(ring);
      checkpoints.push({ x: p.x, z: p.z, r: width * 0.7, mesh: gate, ring, gate: gateGroup, hit: false });
    }

    const finish = samples[0];
    const finishNext = samples[2];
    const finishMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, 0.06, 1.1),
      new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.45, metalness: 0.08 })
    );
    finishMesh.position.set(finish.x, 0.06, finish.z);
    finishMesh.rotation.y = Math.atan2(finishNext.x - finish.x, finishNext.z - finish.z);
    scene.add(finishMesh);

    let maxR = 0;
    samples.forEach((p) => { maxR = Math.max(maxR, Math.hypot(p.x, p.z)); });
    const blockers = [];
    const bCount = quality === "low" ? 18 : quality === "medium" ? 28 : 38;
    for (let i = 0; i < bCount; i++) {
      const b = building(rng, theme);
      const a = (i / bCount) * Math.PI * 2 + rng() * 0.18;
      const r = maxR + 42 + rng() * 38;
      b.position.x = Math.cos(a) * r;
      b.position.z = Math.sin(a) * r;
      scene.add(b);
      const scale = b.scale && b.scale.x ? b.scale.x : 1;
      blockers.push({ x: b.position.x, z: b.position.z, r: 8.5 + scale * 5.5 });
    }

    for (let i = 0; i < level.obstacles; i++) {
      let idx = 32 + Math.floor(rng() * Math.max(1, samples.length - 48));
      const p = samples[idx];
      const n = samples[(idx + 1) % samples.length].clone().sub(p);
      const side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const c = cone();
      const offset = (rng() > 0.5 ? 1 : -1) * (width * 0.28);
      c.position.set(p.x + side.x * offset, 0, p.z + side.z * offset);
      scene.add(c);
      obstacles.push({ type: "circle", x: c.position.x, z: c.position.z, r: 0.55, mesh: c });
    }

    const start = samples[18];
    const next = samples[24];
    const heading = Math.atan2(next.x - start.x, next.z - start.z);

    const traffic = [];
    for (let i = 0; i < level.traffic; i++) {
      const mesh = Cars.trafficMesh(i + 3);
      scene.add(mesh);
      const car = {
        mesh,
        t: 0.22 + ((i + 0.35) / Math.max(1, level.traffic)) * 0.5 + rng() * 0.04,
        speed: 0.016 + rng() * 0.016 + level.difficulty * 0.008,
        lane: (i % 2 === 0 ? -1 : 1) * (width * 0.16 + rng() * width * 0.08),
      };
      traffic.push(car);
    }
    traffic.forEach((car) => placeTraffic({ curve }, car));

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
      blockers,
      sun: lights.sun,
      fill: lights.fill,
      rim: lights.rim,
      sunDir: lights.sunDir,
      night: theme.night,
    };
  }

  function buildParking(scene, level, rng, quality) {
    const theme = level.theme;
    applyAtmosphere(scene, theme, window.GameRenderer);
    const lights = addLights(scene, theme, quality);
    ground(scene, theme, 110);

    const lotTex = concreteTexture();
    lotTex.repeat.set(10, 8);
    const lot = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 50),
      asphaltMat(22, 16)
    );
    lot.rotation.x = -Math.PI / 2;
    lot.position.y = 0.02;
    lot.receiveShadow = true;
    scene.add(lot);

    const wallMat = new THREE.MeshStandardMaterial({ map: lotTex, color: 0x626a72, roughness: 0.72, metalness: 0.08 });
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
    const targetZ = level.parallel ? -12 : -9;
    const heading = level.parallel ? Math.PI / 2 : (level.reversePark ? Math.PI : 0);

    const bay = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshStandardMaterial({
        color: 0xff5a2a, emissive: 0xff3d18, emissiveIntensity: 0.78, transparent: true, opacity: 0.58,
      })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.rotation.z = level.parallel ? Math.PI / 2 : 0;
    bay.position.set(targetX, 0.04, targetZ);
    scene.add(bay);
    addBayMarkers(scene, targetX, targetZ, bayW, bayD, level.parallel ? Math.PI / 2 : 0);

    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2c45c, roughness: 0.42, emissive: 0x5a3d12, emissiveIntensity: 0.08 });
    for (let i = 0; i < 9; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 5.2), lineMat);
      line.position.set(-21 + i * 6, 0.04, targetZ);
      scene.add(line);
    }

    bayCenters.forEach((cx, i) => {
      const isTarget = !level.parallel && Math.abs(cx - targetX) < 0.1;
      if (isTarget) return;
      if (level.n <= 8 && Math.abs(cx - targetX) < 6.1 && rng() > 0.55) return;
      if (rng() < 0.18) return;
      const pc = parkedCar([0xcfd8e3, 0xc44536, 0x2f6f4e, 0x2b4c7e, 0xd4a017][i % 5], i);
      pc.position.set(cx, 0, targetZ);
      pc.rotation.y = Math.PI;
      scene.add(pc);
      obstacles.push({
        type: "car",
        x: cx,
        z: targetZ,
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

    const blockers = [];
    for (let i = 0; i < 8; i++) {
      const b = building(rng, theme);
      b.position.set(-50 + i * 14, 0, -46 - rng() * 8);
      scene.add(b);
      const scale = b.scale && b.scale.x ? b.scale.x : 1;
      blockers.push({ x: b.position.x, z: b.position.z, r: 8.5 + scale * 5.5 });
    }
    for (let x = -32; x <= 32; x += 8) {
      blockers.push({ x, z: -25, r: 2.8 });
      blockers.push({ x, z: 25, r: 2.8 });
    }
    for (let z = -20; z <= 20; z += 8) {
      blockers.push({ x: -35, z, r: 2.8 });
      blockers.push({ x: 35, z, r: 2.8 });
    }

    for (let i = 0; i < 6; i++) {
      const post = lamp();
      post.position.set(-24 + i * 10, 0, -22.6);
      scene.add(post);
      if (theme.night && i % 2 === 0) {
        const lampLight = new THREE.PointLight(0xfff1c9, 2.4, 22);
        lampLight.position.set(-24 + i * 10, 7.1, -22.6);
        scene.add(lampLight);
      }
    }

    for (let i = 0; i < 10; i++) {
      const t = tree(rng);
      t.position.set(-48 + i * 10, 0, 34 + rng() * 6);
      scene.add(t);
    }

    return {
      kind: "parking",
      samples: [],
      width: 8,
      checkpoints: [],
      obstacles,
      traffic: [],
      finish: null,
      start: { x: 0, z: 10, heading: Math.PI },
      parking: {
        x: targetX, z: targetZ, w: bayW, d: bayD, heading, mesh: bay,
        parallel: level.parallel, reverse: level.reversePark,
      },
      blockers,
      sun: lights.sun,
      fill: lights.fill,
      rim: lights.rim,
      sunDir: lights.sunDir,
      night: theme.night,
    };
  }

  function buildMixed(scene, level, rng, quality) {
    const race = buildRacing(scene, level, rng, quality);
    const finish = race.samples[0];
    const olen = Math.hypot(finish.x, finish.z) || 1;
    const ox = finish.x / olen;
    const oz = finish.z / olen;
    const bayW = 2.9;
    const bayD = 5.4;
    const targetX = finish.x + ox * 18;
    const targetZ = finish.z + oz * 18;
    const heading = Math.atan2(ox, oz);
    const roadMat = asphaltMat(4, 6);

    const link = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 20), roadMat);
    link.rotation.x = -Math.PI / 2;
    link.rotation.z = -heading;
    link.position.set(finish.x + ox * 9, 0.035, finish.z + oz * 9);
    scene.add(link);

    const pad = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), asphaltMat(6, 5));
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -heading;
    pad.position.set(targetX, 0.03, targetZ);
    scene.add(pad);

    const bay = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshStandardMaterial({ color: 0xd4a054, emissive: 0xc4923e, emissiveIntensity: 0.7, transparent: true, opacity: 0.55 })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.rotation.z = -heading;
    bay.position.set(targetX, 0.055, targetZ);
    scene.add(bay);
    addBayMarkers(scene, targetX, targetZ, bayW, bayD, heading);

    const sideX = Math.cos(heading);
    const sideZ = -Math.sin(heading);
    const pc = parkedCar(0xd4a017, 4);
    pc.position.set(targetX + sideX * 4.4, 0, targetZ + sideZ * 4.4);
    pc.rotation.y = heading;
    scene.add(pc);

    race.kind = "mixed";
    race.parking = {
      x: targetX, z: targetZ, w: bayW, d: bayD, heading, mesh: bay,
      parallel: false, reverse: level.reversePark,
      padR: 16,
    };
    race.obstacles.push({
      type: "car",
      x: pc.position.x,
      z: pc.position.z,
      heading,
      hw: 0.98,
      hl: 2.2,
      r: 1.55,
    });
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
    if (world.parking && Math.hypot(x - world.parking.x, z - world.parking.z) < (world.parking.padR || 14)) {
      return true;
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

  function placeTraffic(world, t) {
    const p = world.curve.getPointAt(((t.t % 1) + 1) % 1);
    const tan = world.curve.getTangentAt(((t.t % 1) + 1) % 1);
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    t.mesh.position.set(p.x + side.x * t.lane, Math.sin(t.t * 40) * 0.012, p.z + side.z * t.lane);
    t.mesh.rotation.y = Math.atan2(tan.x, tan.z);
  }

  function updateTraffic(world, dt, player) {
    if (!world.curve) return;
    world.traffic.forEach((t) => {
      let next = (t.t + t.speed * dt) % 1;
      if (player) {
        const look = world.curve.getPointAt(next);
        const dist = Math.hypot(look.x - player.x, look.z - player.z);
        const closing = Math.abs(player.speed || 0) < 9;
        if (dist < 12 && closing) next = t.t;
        else if (dist < 7.5) next = t.t;
      }
      t.t = next;
      placeTraffic(world, t);
      const held = player && Math.hypot(t.mesh.position.x - player.x, t.mesh.position.z - player.z) < 12 && Math.abs(player.speed || 0) < 9;
      Cars.spinRig(t.mesh, held ? 0 : 12 + t.speed * 180, 0, dt);
      if (t.mesh.userData.body) t.mesh.userData.body.rotation.z = Math.sin(t.t * 28) * 0.012;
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
    const inside = Math.abs(localX) < Math.max(1.2, b.w * 0.5) && Math.abs(localZ) < Math.max(2.2, b.d * 0.5);
    let dh = Math.abs(((p.heading - b.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const aligned = dh < 0.42 || Math.abs(dh - Math.PI) < 0.42;
    const stopped = Math.abs(p.speed) < 0.8;
    return inside && aligned && stopped;
  }

  function checkerTex() {
    return canvasTex((ctx, s) => {
      const n = 8;
      const cell = s / n;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          ctx.fillStyle = (x + y) % 2 ? "#111111" : "#f4f1e6";
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }, 128);
  }

  function addBayMarkers(scene, x, z, w, d, heading) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd4a054, emissive: 0xd4a054, emissiveIntensity: 0.85, roughness: 0.3, metalness: 0.25,
    });
    const hw = w * 0.5;
    const hd = d * 0.5;
    [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach((p) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), mat);
      const lx = Math.cos(heading) * p[0] + Math.sin(heading) * p[1];
      const lz = -Math.sin(heading) * p[0] + Math.cos(heading) * p[1];
      post.position.set(x + lx, 0.28, z + lz);
      scene.add(post);
    });
  }

  function cameraClear(world, carX, carZ, cam) {
    if (!world || !world.blockers || !cam) return cam;
    const dx = cam.x - carX;
    const dz = cam.z - carZ;
    const a = dx * dx + dz * dz;
    if (a < 0.001) return cam;
    let bestT = 1;
    world.blockers.forEach((b) => {
      const fx = carX - b.x;
      const fz = carZ - b.z;
      const rad = b.r + 1.8;
      const bdot = 2 * (fx * dx + fz * dz);
      const c = fx * fx + fz * fz - rad * rad;
      const disc = bdot * bdot - 4 * a * c;
      if (disc < 0) return;
      const t = (-bdot - Math.sqrt(disc)) / (2 * a);
      if (t > 0.12 && t < bestT) bestT = t;
    });
    if (bestT < 1) {
      const t = Math.max(0.62, bestT - 0.04);
      cam.x = carX + dx * t;
      cam.z = carZ + dz * t;
      if (world.kind !== "parking") cam.y = Math.max(cam.y, 4.6);
    }
    return cam;
  }

  function followSun(world, x, z) {
    if (!world || !world.sun) return;
    const dir = world.sunDir || [0.35, 0.85, 0.25];
    world.sun.target.position.set(x, 0, z);
    world.sun.position.set(x + dir[0] * 70, dir[1] * 70, z + dir[2] * 70);
    world.sun.target.updateMatrixWorld();
    if (world.fill) world.fill.position.set(x - dir[0] * 28, 22, z - dir[2] * 28);
    if (world.rim) world.rim.position.set(x - dir[2] * 26, 12, z + dir[0] * 26);
  }

  return { build, onRoad, hitObstacle, resolveCollisions, updateTraffic, parkedOk, closestOnSamples, followSun, cameraClear };
})();
