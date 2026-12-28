const AudioSys = (() => {
  let ctx = null;
  let musicGain, sfxGain, engineGain, engineFilter, engineOscA, engineOscB, noiseSrc, noiseGain;
  let screechGain, windGain, musicTimer = null;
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
    musicGain.gain.value = s.music * 0.16;
    sfxGain.gain.value = s.sfx * 0.42;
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

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startMusic() {
    ensure();
    if (musicTimer) return;
    const notes = [110, 146.8, 164.8, 196, 164.8, 146.8, 130.8, 110];
    let i = 0;
    musicTimer = setInterval(() => {
      if (!ctx) return;
      beep(notes[i % notes.length], 0.42, "triangle", 0.07, musicGain);
      if (i % 2 === 0) beep(notes[i % notes.length] / 2, 0.5, "sine", 0.05, musicGain);
      if (i % 4 === 0) beep(55, 0.18, "sine", 0.08, musicGain);
      i++;
    }, 360);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function startEngine() {
    ensure();
    if (engineOscA) return;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;
    engineOscA = ctx.createOscillator();
    engineOscB = ctx.createOscillator();
    engineOscA.type = "sawtooth";
    engineOscB.type = "square";
    engineOscA.frequency.value = 58;
    engineOscB.frequency.value = 29;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(sfxGain);
    engineOscA.start();
    engineOscB.start();

    noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer(2);
    noiseSrc.loop = true;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.0001;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 420;
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(sfxGain);
    noiseSrc.start();

    screechGain = ctx.createGain();
    screechGain.gain.value = 0.0001;
    const screech = ctx.createBufferSource();
    screech.buffer = noiseBuffer(1.5);
    screech.loop = true;
    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = "highpass";
    screechFilter.frequency.value = 1800;
    screech.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(sfxGain);
    screech.start();

    windGain = ctx.createGain();
    windGain.gain.value = 0.0001;
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(2);
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 700;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(sfxGain);
    wind.start();
  }

  function setEngine(speed, throttle, extras) {
    if (!engineOscA) return;
    extras = extras || {};
    const rpm = 58 + Math.abs(speed) * 5.4 + throttle * 26;
    engineOscA.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.04);
    engineOscB.frequency.setTargetAtTime(rpm * 0.5, ctx.currentTime, 0.04);
    engineFilter.frequency.setTargetAtTime(700 + Math.abs(speed) * 28 + throttle * 400, ctx.currentTime, 0.06);
    engineGain.gain.setTargetAtTime(0.035 + Math.min(0.09, Math.abs(speed) * 0.0032) + throttle * 0.03, ctx.currentTime, 0.07);
    if (noiseGain) noiseGain.gain.setTargetAtTime(0.01 + throttle * 0.03 + Math.min(0.03, Math.abs(speed) * 0.001), ctx.currentTime, 0.08);
    if (windGain) windGain.gain.setTargetAtTime(Math.min(0.05, Math.abs(speed) * 0.0018), ctx.currentTime, 0.1);
    if (screechGain) {
      const slip = extras.slip || 0;
      screechGain.gain.setTargetAtTime(slip > 0.15 ? Math.min(0.08, slip * 0.07) : 0.0001, ctx.currentTime, 0.05);
    }
  }

  function stopEngine() {
    [engineOscA, engineOscB, noiseSrc].forEach((n) => {
      if (!n) return;
      try { n.stop(); } catch (e) {}
    });
    engineOscA = engineOscB = noiseSrc = null;
  }

  function burst(freq, dur, gain) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    src.start();
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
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
    crash() { ensure(); burst(280, 0.28, 0.28); beep(70, 0.2, "sawtooth", 0.16); },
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
