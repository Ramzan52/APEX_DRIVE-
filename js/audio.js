const AudioSys = (() => {
  let ctx = null;
  let musicGain, sfxGain, engineOsc, engineGain, musicTimer = null;
  let started = false;

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(ctx.destination);
    sfxGain.connect(ctx.destination);
    applyVolumes();
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = Save.settings();
    musicGain.gain.value = s.music * 0.18;
    sfxGain.gain.value = s.sfx * 0.35;
  }

  function beep(freq, dur, type, gain, dest) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.value = freq;
    g.gain.value = gain || 0.2;
    o.connect(g);
    g.connect(dest || sfxGain);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.stop(ctx.currentTime + dur + 0.02);
  }

  function startMusic() {
    ensure();
    if (musicTimer) return;
    const notes = [196, 247, 294, 330, 294, 247, 220, 196];
    let i = 0;
    musicTimer = setInterval(() => {
      if (!ctx) return;
      beep(notes[i % notes.length], 0.28, "triangle", 0.12, musicGain);
      if (i % 2 === 0) beep(notes[i % notes.length] / 2, 0.32, "sine", 0.08, musicGain);
      i++;
    }, 320);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function startEngine() {
    ensure();
    if (engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineGain = ctx.createGain();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 70;
    engineGain.gain.value = 0.0001;
    engineOsc.connect(engineGain);
    engineGain.connect(sfxGain);
    engineOsc.start();
  }

  function setEngine(speed, throttle) {
    if (!engineOsc) return;
    const f = 62 + Math.abs(speed) * 4.2 + throttle * 18;
    engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
    engineGain.gain.setTargetAtTime(0.03 + Math.min(0.08, Math.abs(speed) * 0.003), ctx.currentTime, 0.08);
  }

  function stopEngine() {
    if (!engineOsc) return;
    try { engineOsc.stop(); } catch (e) {}
    engineOsc = null;
  }

  return {
    unlock() {
      ensure();
      if (ctx.state === "suspended") ctx.resume();
      started = true;
      applyVolumes();
    },
    applyVolumes,
    startMusic,
    stopMusic,
    startEngine,
    setEngine,
    stopEngine,
    click() { ensure(); beep(640, 0.08, "square", 0.08); },
    checkpoint() { ensure(); beep(880, 0.12, "triangle", 0.16); beep(1174, 0.16, "sine", 0.1); },
    crash() { ensure(); beep(90, 0.18, "sawtooth", 0.2); },
    win() {
      ensure();
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, "triangle", 0.16), i * 110));
    },
    fail() {
      ensure();
      [330, 247, 196].forEach((f, i) => setTimeout(() => beep(f, 0.22, "sawtooth", 0.12), i * 140));
    },
    count() { ensure(); beep(520, 0.12, "square", 0.12); },
    go() { ensure(); beep(880, 0.2, "square", 0.16); },
  };
})();
