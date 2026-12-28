const Cars = (() => {
  const LIST = [
    { id: "coupe", name: "Hot Hatch", model: "hot-hatchback", color: 0xc41e3a, unlock: 0, speed: 1.00, accel: 1.00, grip: 1.00, desc: "Compact performance hatch with sharp city manners" },
    { id: "sport", name: "V8 Muscle", model: "muscle-coupe", color: 0xff6a00, unlock: 30, speed: 1.08, accel: 1.10, grip: 0.98, desc: "Long-hood muscle with heavy throttle" },
    { id: "gt", name: "Executive Sedan", model: "executive-sedan", color: 0x1c3d66, unlock: 80, speed: 1.14, accel: 1.06, grip: 1.08, desc: "Luxury four-door built for fast roads" },
    { id: "super", name: "Grand Tourer", model: "grand-tourer", color: 0x7a1020, unlock: 150, speed: 1.20, accel: 1.16, grip: 1.02, desc: "Long-bonnet coupe with grand touring pace" },
    { id: "hyper", name: "458 Italia", model: "ferrari", color: 0xd81616, unlock: 300, speed: 1.28, accel: 1.22, grip: 1.10, desc: "Mid-engine Italian supercar with championship pace" },
  ];

  const TRAFFIC = ["muscle-coupe", "rear-engine-sports-coupe", "mid-engine-supercar", "ferrari", "hot-hatchback"];
  const TRAFFIC_COLORS = [0xff4a2d, 0x19a6a0, 0xf0c43a, 0xd81616, 0x2f6fda];

  function mat(color, metal, rough, emissive) {
    return new THREE.MeshStandardMaterial({
      color,
      metalness: metal == null ? 0.55 : metal,
      roughness: rough == null ? 0.32 : rough,
      emissive: emissive || 0x000000,
      emissiveIntensity: emissive ? 0.9 : 0,
    });
  }

  function paint(color) {
    return new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.58,
      roughness: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.09,
      reflectivity: 0.54,
    });
  }

  function wheel() {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.3, 22),
      mat(0x0d0d0d, 0.15, 0.85)
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.32, 16),
      mat(0xd9e2ec, 0.95, 0.18)
    );
    rim.rotation.z = Math.PI / 2;
    g.add(tire, rim);
    return g;
  }

  function createFallback(color) {
    const car = new THREE.Group();
    const body = new THREE.Group();
    const paintMat = paint(color);
    const chassis = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.05, 4.35, 8), paintMat);
    chassis.rotation.z = Math.PI / 2;
    chassis.position.set(0, 0.62, 0);
    chassis.scale.set(1, 0.38, 1);
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.72, 8), paintMat);
    cabin.rotation.z = Math.PI / 2;
    cabin.position.set(0, 1.02, -0.18);
    cabin.scale.set(1, 0.48, 0.72);
    const wheels = [];
    [[-0.84, 0.38, 1.28], [0.84, 0.38, 1.28], [-0.84, 0.38, -1.32], [0.84, 0.38, -1.32]].forEach((p) => {
      const w = wheel();
      w.position.set(p[0], p[1], p[2]);
      body.add(w);
      wheels.push(w);
    });
    body.add(chassis, cabin);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 0.34), mat(0x15171a, 0.7, 0.24));
    spoiler.position.set(0, 1.18, -1.72);
    body.add(spoiler);
    [-0.78, 0.78].forEach((x) => {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.72), mat(0x08090b, 0.2, 0.72));
      intake.position.set(x, 0.48, -0.42);
      body.add(intake);
    });
    car.add(body);
    car.userData.wheels = wheels;
    car.userData.steers = [];
    car.userData.body = body;
    car.userData.fallback = true;
    return car;
  }

  function tintPaint(root, color) {
    const c = new THREE.Color(color);
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const sourceMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const mats = sourceMats.map((source) => {
        const n = (source.name || "").toLowerCase();
        if (!(n === "body" || n === "paint" || n === "paint_body" || n.startsWith("paint_"))) return source;
        const m = source.isMeshPhysicalMaterial ? source : new THREE.MeshPhysicalMaterial().copy(source);
        m.color.copy(c);
        m.metalness = Math.max(m.metalness || 0, 0.52);
        m.roughness = Math.min(m.roughness == null ? 0.32 : m.roughness, 0.25);
        m.clearcoat = 1;
        m.clearcoatRoughness = 0.08;
        m.envMapIntensity = 2.2;
        m.needsUpdate = true;
        return m;
      });
      obj.material = Array.isArray(obj.material) ? mats : mats[0];
      mats.forEach((m) => {
        const n = (m.name || "").toLowerCase();
        if (!(n === "body" || n === "paint" || n === "paint_body" || n.startsWith("paint_")) && m.envMapIntensity != null) {
          m.envMapIntensity = Math.max(m.envMapIntensity || 1, 1.35);
        }
      });
    });
  }

  function collectRig(root) {
    const wheels = [];
    const steers = [];
    ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR", "wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].forEach((name) => {
      const node = root.getObjectByName(name);
      if (node && wheels.indexOf(node) < 0) {
        node.rotation.reorder("YXZ");
        node.userData.restX = node.rotation.x;
        node.userData.restY = node.rotation.y;
        node.userData.restZ = node.rotation.z;
        node.userData.facingY = node.rotation.y;
        node.userData.hero = name.indexOf("Wheel_") === 0;
        node.userData.spin = 0;
        wheels.push(node);
      }
    });
    ["steer_FL", "steer_FR", "wheel_fl", "wheel_fr"].forEach((name) => {
      const node = root.getObjectByName(name);
      if (node) {
        node.userData.restY = node.rotation.y;
        steers.push(node);
      }
    });
    return { wheels, steers };
  }

  function addHeadlights(car) {
    const left = new THREE.SpotLight(0xfff4d2, 0, 52, 0.52, 0.42, 1.05);
    left.position.set(-0.55, 0.55, 1.9);
    left.target.position.set(-0.7, 0.12, 16);
    const right = left.clone();
    right.position.x = 0.55;
    right.target.position.x = 0.7;
    const glowL = new THREE.Mesh(
      new THREE.CircleGeometry(0.09, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0 })
    );
    glowL.position.set(-0.58, 0.52, 2.02);
    const glowR = glowL.clone();
    glowR.position.x = 0.58;
    const fill = new THREE.PointLight(0xfff1c4, 0, 18);
    fill.position.set(0, 0.55, 5.4);
    car.add(left, left.target, right, right.target, glowL, glowR, fill);
    left.shadow.mapSize.set(512, 512);
    right.shadow.mapSize.set(512, 512);
    left.shadow.bias = -0.0002;
    right.shadow.bias = -0.0002;
    car.userData.lights = [left, right];
    car.userData.headGlow = [glowL, glowR];
    car.userData.headFill = fill;
  }

  function glowSprite(color, size) {
    const mesh = new THREE.Sprite(new THREE.SpriteMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    mesh.scale.set(size, size * 0.55, 1);
    return mesh;
  }

  function addBrakeLights(car) {
    const glowL = glowSprite(0xff2a22, 0.38);
    glowL.position.set(-0.62, 0.62, -2.08);
    const glowR = glowSprite(0xff2a22, 0.38);
    glowR.position.set(0.62, 0.62, -2.08);
    const lamp = new THREE.PointLight(0xff2a22, 0.12, 4.2);
    lamp.position.set(0, 0.55, -2.28);
    car.add(glowL, glowR, lamp);
    car.userData.brakeLights = [];
    car.userData.brakeGlow = [glowL, glowR];
    car.userData.brakeLamp = lamp;
    const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x7ca8b8, transparent: true, opacity: 0.16, blending: THREE.NormalBlending });
    [-0.34, 0.34].forEach((x) => {
      const exhaust = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16), exhaustMat.clone());
      exhaust.position.set(x, 0.28, -2.18);
      exhaust.rotation.y = Math.PI / 2;
      car.add(exhaust);
    });
    car.userData.runLights = [];
  }

  function addHeadlightBeams(car) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,241,196,0)");
    g.addColorStop(0.22, "rgba(255,241,196,0.7)");
    g.addColorStop(1, "rgba(255,241,196,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    const fade = ctx.createLinearGradient(0, 0, 64, 0);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.5, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0,1)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, color: 0xfff1c4, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const make = (x) => {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 9.2), mat.clone());
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.052, 6.1);
      return pool;
    };
    const left = make(-0.52);
    const right = make(0.52);
    car.add(left, right);
    car.userData.beams = [left, right];
  }

  function addContactShadow(car) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "rgba(0,0,0,0.62)");
    g.addColorStop(0.42, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 5.1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.92 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.026;
    car.add(mesh);
    car.userData.contactShadow = mesh;
  }

  function createMesh(color, opts) {
    opts = opts || {};
    const model = opts.model || "hatchback";
    const low = !!opts.low;
    let root = null;
    if (window.Assets && Assets.ready) root = Assets.cloneCar(model, low, !opts.traffic);
    if (!root) {
      const fallback = createFallback(color);
      addBrakeLights(fallback);
      addContactShadow(fallback);
      if (opts.lights) {
        addHeadlights(fallback);
        addHeadlightBeams(fallback);
      }
      return fallback;
    }

    const car = new THREE.Group();
    const body = new THREE.Group();
    body.add(root);
    car.add(body);
    tintPaint(root, color);
    const rig = collectRig(root);
    car.userData.wheels = rig.wheels;
    car.userData.steers = rig.steers;
    car.userData.body = body;
    car.userData.model = model;
    car.userData.heroRig = rig.wheels.some((w) => w.userData.hero);
    car.userData.roll = 0;
    const steerWheel = root.getObjectByName("Steering_Wheel") || root.getObjectByName("steering_wheel");
    if (steerWheel) {
      steerWheel.userData.restZ = steerWheel.rotation.z;
      car.userData.steerWheel = steerWheel;
    }
    addBrakeLights(car);
    addContactShadow(car);
    if (opts.lights) {
      addHeadlights(car);
      addHeadlightBeams(car);
    }
    return car;
  }

  function trafficMesh(index) {
    const model = TRAFFIC[index % TRAFFIC.length];
    const color = TRAFFIC_COLORS[index % TRAFFIC_COLORS.length];
    const car = createMesh(color, { model, low: false, traffic: true });
    car.userData.trafficModel = model;
    return car;
  }

  function createPhysics(spec) {
    return {
      x: 0, z: 0, y: 0,
      heading: 0,
      speed: 0,
      steer: 0,
      vx: 0, vz: 0,
      spec,
      radius: 1.35,
      crashes: 0,
      invuln: 0,
      pitch: 0,
      roll: 0,
      wheelSpin: 0,
      bob: 0,
      rpm: 0,
      gear: "N",
      braking: false,
      throttle: 0,
      slip: 0,
      idle: 0,
      suspension: 0,
      wheelGrip: 1,
    };
  }

  function gearLabel(speed) {
    const kmh = Math.abs(speed) * 3.6;
    if (speed < -0.4) return "R";
    if (kmh < 3) return "N";
    if (kmh < 28) return "1";
    if (kmh < 52) return "2";
    if (kmh < 82) return "3";
    if (kmh < 118) return "4";
    if (kmh < 155) return "5";
    return "6";
  }

  function applyInput(p, input, dt, onRoad) {
    const spec = p.spec;
    const maxF = 34 * spec.speed;
    const maxR = 11.5;
    const accel = 30 * spec.accel;
    const brake = 36;
    const drag = onRoad ? 0.36 : 1.28;
    const prev = p.speed;
    const throttleIn = input.throttle != null ? input.throttle : (input.up ? 1 : 0);
    const reverseIn = input.reverse != null ? input.reverse : (input.down ? 1 : 0);
    if (p.throttle == null) p.throttle = 0;
    if (p.idle == null) p.idle = 0;
    p.throttle += (throttleIn - p.throttle) * Math.min(1, dt * 6.4);
    const throttle = p.throttle;
    const reverse = reverseIn;
    p.wheelGrip += (((onRoad ? 1 : 0.62) * spec.grip) - p.wheelGrip) * Math.min(1, dt * 5.5);

    if (throttle > 0.03) p.speed += accel * (0.2 + 0.8 * throttle) * dt * (onRoad ? 1 : 0.68);
    if (reverse > 0.04) p.speed -= (p.speed > 0.4 ? brake * reverse : accel * 0.64 * reverse) * dt;
    if (throttle < 0.03 && reverse < 0.04) p.speed *= Math.pow(0.22, dt * drag);
    if (input.brake) p.speed *= Math.pow(0.03, dt);
    p.speed = Math.max(-maxR, Math.min(maxF, p.speed));

    let steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    if (input.steerAnalog != null && Math.abs(input.steerAnalog) > 0.06) steerTarget = -input.steerAnalog;
    const high = Math.min(1, Math.abs(p.speed) / maxF);
    const steerResponse = input.brake ? 11.8 : 9.6 - high * 4.8;
    p.steer += (steerTarget - p.steer) * Math.min(1, dt * steerResponse);

    const speedFactor = Math.min(1, Math.abs(p.speed) / 4.4);
    const lock = input.brake ? 2.05 : 1.7 - high * 0.68;
    const turn = p.steer * lock * speedFactor * Math.sign(p.speed || 1);
    p.heading += turn * dt * (0.94 + (1 - high) * 0.48);

    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const lat = Math.abs(p.vx * fz - p.vz * fx);
    const along = Math.abs(p.vx * fx + p.vz * fz);
    const slide = along > 1.2 ? Math.min(1, lat / Math.max(2.4, along)) : 0;
    p.slip = Math.min(1, Math.abs(p.steer) * high * 0.72 + slide * 0.85 + (onRoad ? 0 : 0.42) + (input.brake ? 0.22 : 0));
    const grip = ((onRoad ? 10.6 : 3.1) * spec.grip) * (1 - p.slip * 0.38);
    p.vx += (fx * p.speed - p.vx) * Math.min(1, grip * dt);
    p.vz += (fz * p.speed - p.vz) * Math.min(1, grip * dt);
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    const accelNow = (p.speed - prev) / Math.max(dt, 0.001);
    const pitchTarget = Math.max(-0.032, Math.min(0.032, -accelNow * 0.0048));
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 6.4);
    const rollTarget = Math.max(-0.026, Math.min(0.026, -p.steer * Math.min(0.026, Math.abs(p.speed) * 0.0009)));
    p.roll += (rollTarget - p.roll) * Math.min(1, dt * 7.2);
    p.suspension += ((Math.sin(p.bob * 1.25) * Math.min(0.012, Math.abs(p.speed) * 0.00042) - p.suspension) * Math.min(1, dt * 10));
    p.bob += dt * (7.2 + Math.abs(p.speed) * 0.58);
    p.idle += dt * 14;
    const roadBob = Math.sin(p.bob) * Math.min(0.014, Math.abs(p.speed) * 0.0008);
    const idleBob = Math.abs(p.speed) < 1.1 ? Math.sin(p.idle) * 0.005 : 0;
    p.y = roadBob + idleBob;
    p.wheelSpin += p.speed * dt * 2.55;
    p.braking = reverse > 0.08 || !!input.brake || p.speed < -0.3;
    p.gear = gearLabel(p.speed);
    const kmh = Math.abs(p.speed) * 3.6;
    const bands = [0, 28, 52, 82, 118, 155, 240];
    const gi = p.gear === "R" || p.gear === "N" ? 0 : Number(p.gear);
    const lo = bands[Math.max(0, gi - 1)] || 0;
    const hi = bands[gi] || 240;
    const inGear = gi > 0 ? Math.max(0, Math.min(1, (kmh - lo) / Math.max(8, hi - lo))) : 0.12;
    p.rpm = Math.min(1, (p.gear === "N" ? 0.16 : 0.22 + inGear * 0.66) + throttle * 0.15);
    if (p.invuln > 0) p.invuln -= dt;
  }

  function spinRig(mesh, speed, steer, dt) {
    const wheels = mesh.userData.wheels || [];
    const steers = mesh.userData.steers || [];
    if (mesh.userData.heroRig) {
      mesh.userData.roll = (mesh.userData.roll || 0) + speed * dt / 0.34;
      wheels.forEach((w, i) => {
        w.rotation.order = "YXZ";
        const face = w.userData.facingY || 0;
        w.rotation.set(i % 2 ? -mesh.userData.roll : mesh.userData.roll, face + (i < 2 ? steer * 0.42 : 0), 0);
      });
      return;
    }
    wheels.forEach((w, i) => {
      w.rotateX(speed * dt * 2.55);
      if (!steers.length && i < 2) w.rotation.y = (w.userData.restY || 0) + steer * 0.42;
    });
    steers.forEach((s) => {
      s.rotation.y = (s.userData.restY || 0) + steer * 0.42;
    });
  }

  function syncMesh(mesh, p, dt) {
    mesh.position.set(p.x, p.y + (p.suspension || 0), p.z);
    mesh.rotation.y = p.heading;
    spinRig(mesh, p.speed, p.steer, dt);
    if (mesh.userData.body) {
      mesh.userData.body.rotation.z = p.roll * 0.72;
      mesh.userData.body.rotation.x = p.pitch * 0.72;
    }
    if (mesh.userData.steerWheel) {
      mesh.userData.steerWheel.rotation.z = (mesh.userData.steerWheel.userData.restZ || 0) + p.steer * 0.85;
    }
    setBrakeLights(mesh, !!p.braking);
  }

  function setHeadlights(mesh, on) {
    (mesh.userData.lights || []).forEach((l) => {
      l.intensity = on ? 32 : 0;
    });
    (mesh.userData.headGlow || []).forEach((g) => {
      g.material.opacity = on ? 0.9 : 0;
    });
    if (mesh.userData.headFill) mesh.userData.headFill.intensity = on ? 2.4 : 0;
    (mesh.userData.beams || []).forEach((b) => {
      b.material.opacity = on ? 0.42 : 0;
    });
  }

  function setRunningLights(mesh, on) {
    (mesh.userData.runLights || []).forEach((m) => {
      m.material.emissiveIntensity = on ? 0.55 : 0.1;
    });
  }

  function setBrakeLights(mesh, on) {
    (mesh.userData.brakeLights || []).forEach((m) => {
      m.material.emissiveIntensity = on ? 1.85 : 0.42;
      m.material.color.set(on ? 0xff2a22 : 0x4a1010);
    });
    (mesh.userData.brakeGlow || []).forEach((g) => {
      g.material.opacity = on ? 0.48 : 0.08;
    });
    if (mesh.userData.brakeLamp) mesh.userData.brakeLamp.intensity = on ? 0.95 : 0.04;
  }

  function byId(id) {
    return LIST.find((c) => c.id === id) || LIST[0];
  }

  return { LIST, TRAFFIC, createMesh, trafficMesh, createPhysics, applyInput, syncMesh, spinRig, setHeadlights, setRunningLights, setBrakeLights, byId, gearLabel };
})();
