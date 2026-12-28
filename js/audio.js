const AudioSys = (() => {
  let ctx = null;
  let musicGain, sfxGain, engineGain, engineFilter, engineOscA, engineOscB, engineOscC, noiseSrc, noiseGain;
  let screechGain, windGain, rainGain, tireGain, brakeGain, offGain, musicTimer = null;
  let screechSrc, windSrc, rainSrc, tireSrc, brakeSrc, offSrc;
  let musicStep = 0;
  let nextNote = 0;
  let lastGear = 1;
  let ambience = "none";

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    musicGain.connect(compressor);
    sfxGain.connect(compressor);
    compressor.connect(ctx.destination);
    applyVolumes();
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = Save.settings();
    musicGain.gain.value = s.music * 0.18;
    sfxGain.gain.value = s.sfx * 0.46;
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

  function tone(freq, dur, type, gain, dest, when) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(dest);
    const t = when || ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function scheduleMusic() {
    if (!ctx || !musicTimer) return;
    const now = ctx.currentTime;
    while (nextNote < now + 0.18) {
      const step = musicStep % 16;
      const bass = [55, 55, 65.4, 55, 73.4, 65.4, 49, 55][Math.floor(step / 2) % 8];
      const lead = [220, 261.6, 329.6, 293.7, 261.6, 246.9, 220, 196][step % 8];
      if (step % 2 === 0) tone(bass, 0.34, "sine", 0.09, musicGain, nextNote);
      if (step % 4 === 0) tone(bass * 2, 0.22, "triangle", 0.035, musicGain, nextNote);
      if (step % 2 === 1) tone(lead, 0.16, "triangle", 0.028, musicGain, nextNote);
      if (step % 4 === 2) {
        const hat = ctx.createBufferSource();
        hat.buffer = noiseBuffer(0.05);
        const hf = ctx.createBiquadFilter();
        hf.type = "highpass";
        hf.frequency.value = 6000;
        const hg = ctx.createGain();
        hg.gain.value = 0.03;
        hat.connect(hf);
        hf.connect(hg);
        hg.connect(musicGain);
        hat.start(nextNote);
        hg.gain.exponentialRampToValueAtTime(0.0001, nextNote + 0.05);
      }
      nextNote += 0.22;
      musicStep++;
    }
  }

  function startMusic() {
    ensure();
    if (musicTimer) return;
    nextNote = ctx.currentTime + 0.05;
    musicStep = 0;
    musicTimer = setInterval(scheduleMusic, 80);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function makeNoise(seconds, filterType, freq, gainVal) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = gainVal;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    src.start();
    return { src, gain, filter };
  }

  function startEngine() {
    ensure();
    if (engineOscA) return;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 860;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;
    engineOscA = ctx.createOscillator();
    engineOscB = ctx.createOscillator();
    engineOscC = ctx.createOscillator();
    engineOscA.type = "sawtooth";
    engineOscB.type = "square";
    engineOscC.type = "triangle";
    engineOscA.frequency.value = 52;
    engineOscB.frequency.value = 26;
    engineOscC.frequency.value = 104;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineOscC.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(sfxGain);
    engineOscA.start();
    engineOscB.start();
    engineOscC.start();

    const rumble = makeNoise(2, "bandpass", 340, 0.0001);
    noiseSrc = rumble.src;
    noiseGain = rumble.gain;
    const screech = makeNoise(1.4, "highpass", 1900, 0.0001);
    screechSrc = screech.src;
    screechGain = screech.gain;
    const wind = makeNoise(2, "lowpass", 640, 0.0001);
    windSrc = wind.src;
    windGain = wind.gain;
    const rain = makeNoise(2.2, "bandpass", 2400, 0.0001);
    rainSrc = rain.src;
    rainGain = rain.gain;
    const tire = makeNoise(1.8, "bandpass", 720, 0.0001);
    tireSrc = tire.src;
    tireGain = tire.gain;
    const brake = makeNoise(1.2, "highpass", 2400, 0.0001);
    brakeSrc = brake.src;
    brakeGain = brake.gain;
    const off = makeNoise(1.6, "lowpass", 280, 0.0001);
    offSrc = off.src;
    offGain = off.gain;
    lastGear = 1;
  }

  function gearFromSpeed(speed) {
    const kmh = Math.abs(speed) * 3.6;
    if (speed < -0.4) return 0;
    if (kmh < 4) return 1;
    if (kmh < 28) return 1;
    if (kmh < 52) return 2;
    if (kmh < 82) return 3;
    if (kmh < 118) return 4;
    if (kmh < 155) return 5;
    return 6;
  }

  function setEngine(speed, throttle, extras) {
    if (!engineOscA) return;
    extras = extras || {};
    const gear = gearFromSpeed(speed);
    if (gear !== lastGear && gear > 0) {
      beep(118 + gear * 28, 0.06, "triangle", 0.05);
      beep(64, 0.05, "sine", 0.04);
      burst(180, 0.05, 0.06);
      lastGear = gear;
    }
    const rpmBand = gear <= 1 ? 0 : (Math.abs(speed) * 3.6) % 34;
    const idle = Math.abs(speed) < 1.2 ? 8 + Math.sin((ctx.currentTime || 0) * 38) * 2.4 : 0;
    const rpm = 42 + idle + Math.abs(speed) * 4.8 + throttle * 32 + rpmBand * 0.62 + gear * 3.4;
    engineOscA.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.03);
    engineOscB.frequency.setTargetAtTime(rpm * 0.5, ctx.currentTime, 0.03);
    engineOscC.frequency.setTargetAtTime(rpm * 2.04, ctx.currentTime, 0.035);
    engineFilter.frequency.setTargetAtTime(540 + Math.abs(speed) * 34 + throttle * 560, ctx.currentTime, 0.05);
    engineGain.gain.setTargetAtTime(0.028 + Math.min(0.11, Math.abs(speed) * 0.0036) + throttle * 0.038, ctx.currentTime, 0.05);
    if (noiseGain) noiseGain.gain.setTargetAtTime(0.01 + throttle * 0.036 + Math.min(0.032, Math.abs(speed) * 0.0012), ctx.currentTime, 0.08);
    if (windGain) windGain.gain.setTargetAtTime(Math.min(0.07, Math.abs(speed) * 0.0022), ctx.currentTime, 0.1);
    if (tireGain) tireGain.gain.setTargetAtTime(Math.min(0.05, Math.abs(speed) * 0.0018) * (extras.onRoad === false ? 0.4 : 1), ctx.currentTime, 0.08);
    if (offGain) offGain.gain.setTargetAtTime(extras.onRoad === false ? Math.min(0.07, 0.02 + Math.abs(speed) * 0.002) : 0.0001, ctx.currentTime, 0.08);
    if (brakeGain) brakeGain.gain.setTargetAtTime(extras.braking && Math.abs(speed) > 4 ? Math.min(0.05, Math.abs(speed) * 0.0016) : 0.0001, ctx.currentTime, 0.05);
    if (screechGain) {
      const slip = extras.slip || 0;
      screechGain.gain.setTargetAtTime(slip > 0.18 ? Math.min(0.1, slip * 0.09) : 0.0001, ctx.currentTime, 0.05);
    }
    if (rainGain) rainGain.gain.setTargetAtTime(ambience === "rain" ? 0.045 : ambience === "snow" ? 0.012 : 0.0001, ctx.currentTime, 0.2);
  }

  function stopEngine() {
    [engineOscA, engineOscB, engineOscC, noiseSrc, screechSrc, windSrc, rainSrc, tireSrc, brakeSrc, offSrc].forEach((n) => {
      if (!n) return;
      try { n.stop(); } catch (e) {}
    });
    engineOscA = engineOscB = engineOscC = noiseSrc = screechSrc = windSrc = rainSrc = tireSrc = brakeSrc = offSrc = null;
    rainGain = tireGain = brakeGain = offGain = screechGain = windGain = null;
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
      applyVolumes();
    },
    applyVolumes,
    startMusic,
    stopMusic,
    startEngine,
    setEngine,
    stopEngine,
    setAmbience(kind) { ambience = kind || "none"; },
    gearFromSpeed,
    click() { ensure(); beep(720, 0.06, "triangle", 0.06); beep(420, 0.05, "sine", 0.03); },
    checkpoint() { ensure(); beep(880, 0.1, "triangle", 0.14); beep(1320, 0.16, "sine", 0.1); },
    crash() { ensure(); burst(220, 0.36, 0.34); burst(90, 0.18, 0.16); beep(58, 0.24, "sawtooth", 0.18); beep(140, 0.1, "square", 0.08); },
    parkTick() { ensure(); beep(980, 0.04, "sine", 0.05); },
    win() {
      ensure();
      [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.24, "triangle", 0.15), i * 95));
    },
    fail() {
      ensure();
      [311, 247, 196, 147].forEach((f, i) => setTimeout(() => beep(f, 0.24, "sawtooth", 0.11), i * 130));
    },
    count() { ensure(); beep(480, 0.1, "triangle", 0.12); },
    go() { ensure(); beep(740, 0.18, "triangle", 0.16); beep(980, 0.22, "sine", 0.1); },
  };
})();
