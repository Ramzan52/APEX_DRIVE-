const Cars = (() => {
  const LIST = [
    { id: "coupe", name: "Hot Hatch", model: "hot-hatchback", color: 0xc41e3a, unlock: 0, speed: 1.00, accel: 1.00, grip: 1.00, desc: "Compact performance hatch with sharp city manners" },
    { id: "sport", name: "V8 Muscle", model: "muscle-coupe", color: 0xff6a00, unlock: 30, speed: 1.08, accel: 1.10, grip: 0.98, desc: "Long-hood muscle with heavy throttle" },
    { id: "gt", name: "Executive Sedan", model: "executive-sedan", color: 0x1c3d66, unlock: 80, speed: 1.14, accel: 1.06, grip: 1.08, desc: "Luxury four-door built for fast roads" },
    { id: "super", name: "Grand Tourer", model: "grand-tourer", color: 0x7a1020, unlock: 150, speed: 1.20, accel: 1.16, grip: 1.02, desc: "Long-bonnet coupe with grand touring pace" },
    { id: "hyper", name: "Mid-Engine Supercar", model: "mid-engine-supercar", color: 0xffc107, unlock: 300, speed: 1.28, accel: 1.22, grip: 1.10, desc: "Low exotic with championship pace" },
  ];

  const TRAFFIC = ["sport-sedan", "luxury-suv", "electric-fastback", "rear-engine-sports-coupe", "executive-sedan", "hot-hatchback", "muscle-coupe"];
  const TRAFFIC_COLORS = [0xf2f2f2, 0x1f1f1f, 0xb42318, 0x1d4e89, 0xc0c6ce, 0x2f6f4e, 0xd4a017, 0x6b7280];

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
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      reflectivity: 0.7,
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
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.42, 4.2), paintMat);
    chassis.position.y = 0.5;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.46, 1.6), paintMat);
    cabin.position.set(0, 0.92, -0.1);
    const wheels = [];
    [[-0.84, 0.38, 1.28], [0.84, 0.38, 1.28], [-0.84, 0.38, -1.32], [0.84, 0.38, -1.32]].forEach((p) => {
      const w = wheel();
      w.position.set(p[0], p[1], p[2]);
      body.add(w);
      wheels.push(w);
    });
    body.add(chassis, cabin);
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
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        const n = (m.name || "").toLowerCase();
        if (n === "paint" || n === "paint_body" || n.indexOf("paint") === 0) {
          m.color.copy(c);
          if (m.metalness != null) m.metalness = Math.max(m.metalness, 0.62);
          if (m.roughness != null) m.roughness = Math.min(m.roughness, 0.22);
          if (m.clearcoat != null) {
            m.clearcoat = 1;
            m.clearcoatRoughness = 0.06;
          }
          m.envMapIntensity = 1.7;
          m.needsUpdate = true;
        } else if (m.envMapIntensity != null) {
          m.envMapIntensity = Math.max(m.envMapIntensity || 1, 1.15);
        }
      });
    });
  }

  function collectRig(root) {
    const wheels = [];
    const steers = [];
    ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR", "wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"].forEach((name) => {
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
    ["steer_FL", "steer_FR"].forEach((name) => {
      const node = root.getObjectByName(name);
      if (node) {
        node.userData.restY = node.rotation.y;
        steers.push(node);
      }
    });
    return { wheels, steers };
  }

  function addHeadlights(car) {
    const left = new THREE.SpotLight(0xfff1c9, 0, 38, 0.55, 0.45, 1.2);
    left.position.set(-0.55, 0.55, 1.9);
    left.target.position.set(-0.55, 0.2, 12);
    const right = left.clone();
    right.position.x = 0.55;
    right.target.position.x = 0.55;
    car.add(left, left.target, right, right.target);
    car.userData.lights = [left, right];
  }

  function createMesh(color, opts) {
    opts = opts || {};
    const model = opts.model || "hatchback";
    const low = !!opts.low;
    let root = null;
    if (window.Assets && Assets.ready) root = Assets.cloneCar(model, low);
    if (!root) return createFallback(color);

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
    if (opts.lights) addHeadlights(car);
    return car;
  }

  function trafficMesh(index) {
    const model = TRAFFIC[index % TRAFFIC.length];
    const color = TRAFFIC_COLORS[index % TRAFFIC_COLORS.length];
    return createMesh(color, { model, low: false });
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
    };
  }

  function applyInput(p, input, dt, onRoad) {
    const spec = p.spec;
    const maxF = 32 * spec.speed;
    const maxR = 11;
    const accel = 28 * spec.accel;
    const brake = 32;
    const drag = onRoad ? 0.48 : 1.25;
    const grip = (onRoad ? 9.2 : 3.4) * spec.grip;
    const prev = p.speed;

    if (input.up) p.speed += accel * dt;
    if (input.down) p.speed -= (p.speed > 0.4 ? brake : accel * 0.7) * dt;
    if (!input.up && !input.down) p.speed *= Math.pow(0.16, dt * drag);
    if (input.brake) p.speed *= Math.pow(0.035, dt);
    p.speed = Math.max(-maxR, Math.min(maxF, p.speed));

    const steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    p.steer += (steerTarget - p.steer) * Math.min(1, dt * 8.5);

    const speedFactor = Math.min(1, Math.abs(p.speed) / 8);
    const turn = p.steer * (input.brake ? 2.5 : 1.75) * speedFactor * Math.sign(p.speed || 1);
    p.heading += turn * dt * (0.92 + (1 - Math.min(1, Math.abs(p.speed) / maxF)) * 0.38);

    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    p.vx += (fx * p.speed - p.vx) * Math.min(1, grip * dt);
    p.vz += (fz * p.speed - p.vz) * Math.min(1, grip * dt);
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    const accelNow = (p.speed - prev) / Math.max(dt, 0.001);
    p.pitch += ((-accelNow * 0.012) - p.pitch) * Math.min(1, dt * 8);
    p.roll += ((-p.steer * Math.min(0.09, Math.abs(p.speed) * 0.0045)) - p.roll) * Math.min(1, dt * 8);
    p.wheelSpin += p.speed * dt * 2.55;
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
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.heading;
    spinRig(mesh, p.speed, p.steer, dt);
    if (mesh.userData.body) {
      mesh.userData.body.rotation.z = p.roll;
      mesh.userData.body.rotation.x = p.pitch;
    }
  }

  function setHeadlights(mesh, on) {
    (mesh.userData.lights || []).forEach((l) => {
      l.intensity = on ? 10 : 0;
    });
  }

  function byId(id) {
    return LIST.find((c) => c.id === id) || LIST[0];
  }

  return { LIST, TRAFFIC, createMesh, trafficMesh, createPhysics, applyInput, syncMesh, spinRig, setHeadlights, byId };
})();
