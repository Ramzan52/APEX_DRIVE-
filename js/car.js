const Cars = (() => {
  const LIST = [
    { id: "coupe", name: "Apex Coupe", color: 0x00d4ff, unlock: 0, speed: 1.00, accel: 1.00, grip: 1.00, desc: "Balanced starter machine" },
    { id: "sport", name: "Volt Sport", color: 0xff2d6a, unlock: 30, speed: 1.08, accel: 1.10, grip: 0.98, desc: "Sharper throttle response" },
    { id: "gt", name: "Night GT", color: 0xffd166, unlock: 80, speed: 1.14, accel: 1.06, grip: 1.08, desc: "Stable high-speed grip" },
    { id: "super", name: "Neon Super", color: 0x7cff6b, unlock: 150, speed: 1.20, accel: 1.16, grip: 1.02, desc: "Championship pace" },
    { id: "hyper", name: "Apex Hyper", color: 0xc084ff, unlock: 300, speed: 1.28, accel: 1.22, grip: 1.10, desc: "Top-tier hypercar" },
  ];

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
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10),
      mat(0x222831, 0.8, 0.3)
    );
    hub.rotation.z = Math.PI / 2;
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.06), mat(0xc5d0dc, 0.9, 0.2));
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.x = (i / 5) * Math.PI;
      g.add(spoke);
    }
    g.add(tire, rim, hub);
    return g;
  }

  function createMesh(color) {
    const car = new THREE.Group();
    const body = new THREE.Group();
    const paintMat = paint(color);
    const dark = mat(0x11151c, 0.4, 0.35);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x8ec8ee, metalness: 0.15, roughness: 0.06, transparent: true, opacity: 0.5,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.34, 4.2), paintMat);
    chassis.position.y = 0.46;
    chassis.castShadow = true;

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.7), paintMat);
    nose.position.set(0, 0.5, 1.85);
    nose.rotation.x = 0.12;

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.25), paintMat);
    hood.position.set(0, 0.68, 1.12);
    hood.rotation.x = -0.1;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 1.55), paintMat);
    cabin.position.set(0, 0.9, -0.12);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.28), dark);
    roof.position.set(0, 1.16, -0.16);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.4, 0.05), glassMat);
    windshield.position.set(0, 0.96, 0.62);
    windshield.rotation.x = -0.48;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.34, 0.05), glassMat);
    rearGlass.position.set(0, 0.96, -0.92);
    rearGlass.rotation.x = 0.42;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 1.2), glassMat);
    sideL.position.set(-0.77, 0.96, -0.12);
    const sideR = sideL.clone();
    sideR.position.x = 0.77;

    const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.4), dark);
    skirtL.position.set(-0.92, 0.32, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.92;

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.26), dark);
    splitter.position.set(0, 0.24, 2.08);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 0.26), dark);
    spoiler.position.set(0, 1.02, -1.95);

    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), paintMat);
    mirrorL.position.set(-0.98, 0.8, 0.4);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 0.98;

    const lightF = mat(0xfff6cc, 0.15, 0.18, 0xfff1b0);
    const lightR = mat(0xff2244, 0.2, 0.28, 0xff1133);
    const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), lightF);
    hl1.position.set(-0.55, 0.5, 2.12);
    const hl2 = hl1.clone(); hl2.position.x = 0.55;
    const tl1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.07), lightR);
    tl1.position.set(-0.52, 0.52, -2.12);
    const tl2 = tl1.clone(); tl2.position.x = 0.52;

    const wheels = [];
    [[-0.84, 0.38, 1.28], [0.84, 0.38, 1.28], [-0.84, 0.38, -1.32], [0.84, 0.38, -1.32]].forEach((p) => {
      const w = wheel();
      w.position.set(p[0], p[1], p[2]);
      body.add(w);
      wheels.push(w);
    });

    body.add(
      chassis, nose, hood, cabin, roof, windshield, rearGlass, sideL, sideR,
      skirtL, skirtR, splitter, spoiler, mirrorL, mirrorR, hl1, hl2, tl1, tl2
    );
    car.add(body);
    car.userData.wheels = wheels;
    car.userData.body = body;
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
    };
  }

  function applyInput(p, input, dt, onRoad) {
    const spec = p.spec;
    const maxF = 28 * spec.speed;
    const maxR = 10;
    const accel = 26 * spec.accel;
    const brake = 28;
    const drag = onRoad ? 0.55 : 1.35;
    const grip = (onRoad ? 8.5 : 3.2) * spec.grip;

    if (input.up) p.speed += accel * dt;
    if (input.down) p.speed -= (p.speed > 0.4 ? brake : accel * 0.7) * dt;
    if (!input.up && !input.down) p.speed *= Math.pow(0.18, dt * drag);

    if (input.brake) p.speed *= Math.pow(0.04, dt);

    p.speed = Math.max(-maxR, Math.min(maxF, p.speed));

    const steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    p.steer += (steerTarget - p.steer) * Math.min(1, dt * 10);

    const speedFactor = Math.min(1, Math.abs(p.speed) / 8);
    const turn = p.steer * (input.brake ? 2.4 : 1.7) * speedFactor * Math.sign(p.speed || 1);
    p.heading += turn * dt * (0.9 + (1 - Math.min(1, Math.abs(p.speed) / maxF)) * 0.4);

    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const targetVx = fx * p.speed;
    const targetVz = fz * p.speed;
    p.vx += (targetVx - p.vx) * Math.min(1, grip * dt);
    p.vz += (targetVz - p.vz) * Math.min(1, grip * dt);
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    if (p.invuln > 0) p.invuln -= dt;
  }

  function syncMesh(mesh, p, dt) {
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.heading;
    const wheels = mesh.userData.wheels || [];
    wheels.forEach((w, i) => {
      w.rotation.x += p.speed * dt * 2.4;
      if (i < 2) w.rotation.y = p.steer * 0.45;
    });
    if (mesh.userData.body) {
      mesh.userData.body.rotation.z = -p.steer * Math.min(0.08, Math.abs(p.speed) * 0.004);
    }
  }

  function byId(id) {
    return LIST.find((c) => c.id === id) || LIST[0];
  }

  return { LIST, createMesh, createPhysics, applyInput, syncMesh, byId };
})();
