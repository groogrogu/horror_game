// All sound is made in code, so there are no audio files.
const Sound = (() => {
  let ac, out, amb, fx, noise, wind, whisper;
  const level = { main: 0.7, amb: 1, fx: 1 };

  function start() {
    if (ac) { ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    out = ac.createGain(); amb = ac.createGain(); fx = ac.createGain();
    amb.connect(out); fx.connect(out); levels();
    const lim = ac.createDynamicsCompressor();
    out.connect(lim).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    wind = loop('lowpass', 320, 1, 0.13, amb);
    whisper = loop('bandpass', 1500, 5, 0, fx);
    wobble(wind.filter.frequency, 0.11, 140);
    wobble(whisper.filter.frequency, 3.1, 650);
    [49, 52.2].forEach(f => {            // two notes that rub against each other
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f; g.gain.value = 0.05; o.connect(g).connect(amb); o.start();
    });
  }
  function levels() { if (ac) { out.gain.value = level.main; amb.gain.value = level.amb; fx.gain.value = level.fx; } }
  function loop(type, freq, q, gain, bus) {
    const s = ac.createBufferSource(), filter = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true;
    filter.type = type; filter.frequency.value = freq; filter.Q.value = q; g.gain.value = gain;
    s.connect(filter).connect(g).connect(bus); s.start();
    return { filter, g };
  }
  function wobble(param, rate, depth) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start();
  }
  function env(g, peak, attack, len) {
    const t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }
  function hiss(freq, q, peak, len, type = 'bandpass', attack = 0.005) {
    if (!ac) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    env(g, peak, attack, len);
    s.connect(f).connect(g).connect(fx);
    s.start(0, Math.random() * 2); s.stop(ac.currentTime + len);
  }
  function tone(type, a, b, peak, len, attack = 0.005) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
    env(g, peak, attack, len); o.connect(g).connect(fx); o.start(); o.stop(t + len);
  }
  return {
    start,
    pause: () => ac && ac.suspend(),
    volume(bus, v) { level[bus] = v; levels(); },
    ghostNear(v) { if (ac) whisper.g.gain.setTargetAtTime(v * 0.5, ac.currentTime, 0.2); },
    step: run => hiss(run ? 700 : 500, 1, run ? 0.16 : 0.09, 0.09),
    crackle: v => hiss(1800 + Math.random() * 2500, 3, v * 0.35, 0.04),
    heart() { tone('sine', 70, 38, 0.5, 0.16); setTimeout(() => tone('sine', 60, 34, 0.35, 0.18), 190); },
    click: () => hiss(3000, 2, 0.25, 0.03),
    pickup() { tone('square', 330, 340, 0.05, 0.08); setTimeout(() => tone('square', 495, 500, 0.05, 0.13), 80); },
    feed() { hiss(900, 0.7, 0.4, 0.7, 'lowpass'); tone('triangle', 130, 60, 0.3, 0.2); },
    door() { tone('sawtooth', 95, 150, 0.08, 0.5, 0.1); setTimeout(() => tone('sine', 90, 40, 0.5, 0.2), 420); },
    knock() { [0, 260, 520].forEach(t => setTimeout(() => { tone('sine', 120, 55, 0.7, 0.14); hiss(400, 1, 0.25, 0.06); }, t)); },
    moan() { tone('sine', 420, 250, 0.09, 2.6, 0.8); tone('sine', 431, 243, 0.09, 2.6, 0.9); },
    shriek() { tone('sawtooth', 700, 1500, 0.09, 0.9, 0.05); hiss(2300, 4, 0.35, 0.9, 'bandpass', 0.1); },
    flee() { tone('sawtooth', 1500, 180, 0.11, 1.3); hiss(1800, 3, 0.4, 1.2); },
    scare() { [311, 466, 622, 659, 933].forEach(f => tone('sawtooth', f * 1.3, f * 0.8, 0.13, 1)); hiss(1500, 0.5, 0.7, 0.9); },
    chop() { hiss(600, 1, 0.8, 0.09); tone('triangle', 210, 70, 0.5, 0.12); },
    fall() { hiss(260, 0.6, 0.9, 1.1, 'lowpass', 0.25); setTimeout(() => tone('sine', 80, 30, 0.8, 0.4), 750); },
    rustle: () => hiss(1000 + Math.random() * 1600, 1.5, 0.22, 0.16, 'bandpass', 0.04),
    eat() { [0, 150, 320].forEach(t => setTimeout(() => hiss(1500, 1.5, 0.35, 0.07), t)); },
    baa() { [0, 90, 180, 270, 360].forEach((t, i) => setTimeout(() => tone('sawtooth', 390 - i * 14, 330 - i * 14, 0.06, 0.11, 0.02), t)); },
    hit() { hiss(420, 1, 0.6, 0.08); tone('triangle', 160, 80, 0.3, 0.09); },
    place() { hiss(500, 1, 0.5, 0.1); tone('sine', 110, 60, 0.5, 0.14); },
    craft() { [0, 110].forEach(t => setTimeout(() => { hiss(1200, 2, 0.35, 0.05); tone('triangle', 260, 180, 0.2, 0.07); }, t)); },
    sleep() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone('sine', f, f, 0.12, 1.2, 0.2), i * 350)); },
    call(kind) {
      if (kind === 'cow') tone('sawtooth', 150, 105, 0.12, 1, 0.15);
      else if (kind === 'pig') [0, 130].forEach(t => setTimeout(() => { tone('sawtooth', 170, 120, 0.09, 0.1); hiss(700, 3, 0.12, 0.08); }, t));
      else if (kind === 'chicken') [0, 110, 210, 360].forEach((t, i) => setTimeout(() => tone('square', i === 3 ? 900 : 620, i === 3 ? 520 : 560, 0.04, 0.07), t));
      else if (kind === 'deer') tone('triangle', 520, 330, 0.12, 0.35, 0.04);
      else this.baa();
    },
    dig: rock => { hiss(rock ? 2400 : 480, rock ? 4 : 1, 0.55, 0.07); tone(rock ? 'square' : 'triangle', rock ? 880 : 130, rock ? 620 : 70, rock ? 0.07 : 0.35, 0.07); },
    jump: () => hiss(620, 1, 0.12, 0.08),
    award() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone('square', f, f, 0.05, i === 3 ? 0.5 : 0.14), i * 90)); },
    engine: () => { tone('sawtooth', 62 + Math.random() * 8, 55, 0.09, 0.16, 0.03); hiss(180, 1, 0.12, 0.14, 'lowpass', 0.03); },
    skid: () => hiss(2600, 6, 0.5, 1.3, 'bandpass', 0.05),
    greet: () => { const f = 130 + Math.random() * 60; tone('triangle', f, f * .75, 0.35, 0.28, 0.04); },
    deal: () => { tone('square', 660, 660, 0.12, 0.08); tone('triangle', 990, 990, 0.25, 0.22, 0.02); },
    twig: () => hiss(1300, 2, 0.4, 0.05),
    dawn() { [262, 330, 392, 523].forEach((f, i) => setTimeout(() => tone('triangle', f, f, 0.13, 2.4, 0.3), i * 260)); },
  };
})();
