(() => {
  "use strict";

  const FART_VARIANTS = [
    "fart-ripper",
    "fart-squeaker",
    "fart-cannon",
    "fart-machinegun",
    "fart-question",
  ];

  const BARK_VARIANTS = [
    "bark-woof",
    "bark-yip",
    "bark-double",
    "bark-growl",
  ];

  const FART_BUBBLES = ["moommmy i need milk", "BRAAAP!", "POOT!", "TOOT!", "SQUEAK!", "PFFFT!"];
  const BARK_BUBBLES = ["hdhehehehehhheh boiii", "BORK!", "WOOF!", "ARF!", "RUFF!"];

  const state = {
    ctx: null,
    masterGain: null,
    dryGain: null,
    wetGain: null,
    convolver: null,
    noiseBuffer: null,
    distortionCurve: null,
    pitch: 1.0,
    volume: 0.85,
    echoEnabled: false,
    fartCount: 0,
    barkCount: 0,
  };

  // DOM references
  const fartCountEl = document.getElementById("fart-count");
  const barkCountEl = document.getElementById("bark-count");
  const rankTextEl = document.getElementById("rank-text");
  const triggerDog = document.getElementById("trigger-dog");
  const triggerBaby = document.getElementById("trigger-baby");
  const triggerTeeth = document.getElementById("trigger-teeth");
  const triggerLip = document.getElementById("trigger-lip");
  const triggerMonkey = document.getElementById("trigger-monkey");
  const bubbleDog = document.getElementById("bubble-dog");
  const bubbleBaby = document.getElementById("bubble-baby");
  const bubbleTeeth = document.getElementById("bubble-teeth");
  const bubbleLip = document.getElementById("bubble-lip");
  const bubbleMonkey = document.getElementById("bubble-monkey");
  const lookForm = document.getElementById("look-form");
  const lookInput = document.getElementById("look-input");
  const lookList = document.getElementById("look-list");
  const volumeSlider = document.getElementById("volume-slider");
  const volValEl = document.getElementById("vol-val");
  const echoToggleBtn = document.getElementById("echo-toggle");
  const chaosBtn = document.getElementById("chaos-btn");
  const particleLayer = document.getElementById("particle-layer");

  const bubbleTimers = new WeakMap();
  const animTimers = new WeakMap();

  function ensureAudio() {
    if (!state.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      state.ctx = new AudioCtx();

      state.masterGain = state.ctx.createGain();
      state.masterGain.gain.value = state.volume;

      state.dryGain = state.ctx.createGain();
      state.dryGain.gain.value = 1;

      state.wetGain = state.ctx.createGain();
      state.wetGain.gain.value = state.echoEnabled ? 0.55 : 0;

      state.convolver = state.ctx.createConvolver();
      state.convolver.buffer = buildBathroomImpulse(state.ctx, 0.85);

      state.dryGain.connect(state.masterGain);
      state.convolver.connect(state.wetGain);
      state.wetGain.connect(state.masterGain);
      state.masterGain.connect(state.ctx.destination);

      state.noiseBuffer = buildNoiseBuffer(state.ctx, 1.5);
      state.distortionCurve = buildDistortionCurve(28);
    }

    if (state.ctx.state === "suspended") {
      state.ctx.resume();
    }

    return state.ctx;
  }

  function connectOut(node) {
    node.connect(state.dryGain);
    node.connect(state.convolver);
  }

  function buildNoiseBuffer(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function buildDistortionCurve(amount) {
    const samples = 2048;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function buildBathroomImpulse(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 2.8);
        data[i] = (Math.random() * 2 - 1) * decay;
      }
    }
    return impulse;
  }

  function p(freq) {
    return freq * state.pitch;
  }

  // ---- FART SYNTHESIZER ----
  function synthFartBurst(startTime, opts) {
    const ctx = state.ctx;
    const {
      startFreq,
      endFreq,
      duration,
      flutterRate,
      flutterDepth,
      filterStart,
      filterEnd,
      filterQ = 3.2,
      gainLevel = 0.72,
      noiseLevel = 0.25,
      wave = "sawtooth",
      midFreq = null,
    } = opts;

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(p(startFreq), startTime);
    if (midFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, p(midFreq)),
        startTime + duration * 0.45
      );
    }
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, p(endFreq)),
      startTime + duration
    );

    // Cheek-flap LFO modulating filter & oscillator frequency
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(flutterRate, startTime);
    lfo.frequency.linearRampToValueAtTime(flutterRate * 0.65, startTime + duration);

    const lfoPitchGain = ctx.createGain();
    lfoPitchGain.gain.value = flutterDepth;
    lfo.connect(lfoPitchGain);
    lfoPitchGain.connect(osc.frequency);

    const shaper = ctx.createWaveShaper();
    shaper.curve = state.distortionCurve;
    shaper.oversample = "2x";

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = filterQ;
    filter.frequency.setValueAtTime(Math.min(4800, p(filterStart)), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, Math.min(4800, p(filterEnd))),
      startTime + duration
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(gainLevel, startTime + 0.025);
    env.gain.setValueAtTime(gainLevel * 0.85, startTime + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(shaper);
    shaper.connect(filter);
    filter.connect(env);
    connectOut(env);

    // Airy puff noise layer
    if (noiseLevel > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = state.noiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.setValueAtTime(Math.min(3500, p(filterStart * 0.9)), startTime);
      noiseFilter.Q.value = 1.6;

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.001, startTime);
      noiseEnv.gain.linearRampToValueAtTime(noiseLevel, startTime + 0.02);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 0.95);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseEnv);
      connectOut(noiseEnv);

      noise.start(startTime);
      noise.stop(startTime + duration + 0.02);
    }

    osc.start(startTime);
    lfo.start(startTime);
    osc.stop(startTime + duration + 0.02);
    lfo.stop(startTime + duration + 0.02);
  }

  function playFart(variant, originEl) {
    const ctx = ensureAudio();
    const now = ctx.currentTime;

    switch (variant) {
      case "fart-squeaker":
        synthFartBurst(now, {
          startFreq: 290,
          midFreq: 440,
          endFreq: 185,
          duration: 0.34,
          flutterRate: 44,
          flutterDepth: 32,
          filterStart: 1350,
          filterEnd: 650,
          filterQ: 5.5,
          gainLevel: 0.65,
          noiseLevel: 0.14,
          wave: "triangle",
        });
        break;

      case "fart-cannon":
        synthFartBurst(now, {
          startFreq: 68,
          midFreq: 52,
          endFreq: 31,
          duration: 0.92,
          flutterRate: 17,
          flutterDepth: 14,
          filterStart: 380,
          filterEnd: 150,
          filterQ: 3.0,
          gainLevel: 0.95,
          noiseLevel: 0.34,
          wave: "sawtooth",
        });
        triggerScreenShake();
        break;

      case "fart-machinegun": {
        const bursts = [115, 102, 94, 84, 68];
        bursts.forEach((freq, idx) => {
          synthFartBurst(now + idx * 0.105, {
            startFreq: freq,
            endFreq: freq * 0.72,
            duration: 0.088,
            flutterRate: 30,
            flutterDepth: 18,
            filterStart: 560,
            filterEnd: 260,
            filterQ: 3.4,
            gainLevel: 0.7,
            noiseLevel: 0.22,
          });
        });
        break;
      }

      case "fart-question":
        synthFartBurst(now, {
          startFreq: 72,
          midFreq: 88,
          endFreq: 215,
          duration: 0.48,
          flutterRate: 24,
          flutterDepth: 16,
          filterStart: 420,
          filterEnd: 1100,
          filterQ: 4.0,
          gainLevel: 0.72,
          noiseLevel: 0.2,
        });
        break;

      case "fart-ripper":
      default:
        synthFartBurst(now, {
          startFreq: 96,
          midFreq: 74,
          endFreq: 48,
          duration: 0.56,
          flutterRate: 27,
          flutterDepth: 20,
          filterStart: 540,
          filterEnd: 210,
          filterQ: 3.6,
          gainLevel: 0.82,
          noiseLevel: 0.28,
        });
        break;
    }

    state.fartCount += 1;
    updateScoreboard();
    animateBaby();
    spawnParticles(originEl || triggerBaby, "fart");
  }

  // ---- BARK SYNTHESIZER ----
  function synthBarkBurst(startTime, opts) {
    const ctx = state.ctx;
    const {
      startFreq,
      peakFreq,
      endFreq,
      duration,
      formant1,
      formant2,
      gainLevel = 0.85,
    } = opts;

    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(p(startFreq), startTime);
    osc1.frequency.exponentialRampToValueAtTime(p(peakFreq), startTime + duration * 0.22);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(45, p(endFreq)), startTime + duration);

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(p(startFreq * 0.5), startTime);
    osc2.frequency.exponentialRampToValueAtTime(p(peakFreq * 0.5), startTime + duration * 0.22);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(30, p(endFreq * 0.5)), startTime + duration);

    const shaper = ctx.createWaveShaper();
    shaper.curve = state.distortionCurve;

    // Two parallel vocal-tract formant filters for realistic dog bark
    const f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.setValueAtTime(Math.min(4500, p(formant1)), startTime);
    f1.frequency.exponentialRampToValueAtTime(
      Math.max(180, p(formant1 * 0.68)),
      startTime + duration
    );
    f1.Q.value = 3.2;

    const f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.setValueAtTime(Math.min(5500, p(formant2)), startTime);
    f2.frequency.exponentialRampToValueAtTime(
      Math.max(350, p(formant2 * 0.72)),
      startTime + duration
    );
    f2.Q.value = 4.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(gainLevel, startTime + 0.015);
    env.gain.exponentialRampToValueAtTime(gainLevel * 0.45, startTime + duration * 0.48);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc1.connect(shaper);
    osc2.connect(shaper);
    shaper.connect(f1);
    shaper.connect(f2);
    f1.connect(env);
    f2.connect(env);
    connectOut(env);

    // Snout/breath transient at the start of the bark
    const noise = ctx.createBufferSource();
    noise.buffer = state.noiseBuffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(Math.min(4200, p(formant1 * 1.4)), startTime);
    noiseFilter.Q.value = 1.5;

    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.001, startTime);
    noiseEnv.gain.linearRampToValueAtTime(0.35, startTime + 0.01);
    noiseEnv.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.09, duration * 0.55));

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseEnv);
    connectOut(noiseEnv);

    osc1.start(startTime);
    osc2.start(startTime);
    noise.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
    noise.stop(startTime + duration + 0.02);
  }

  function synthGrowl(startTime, duration) {
    const ctx = state.ctx;
    const carrier = ctx.createOscillator();
    carrier.type = "sawtooth";
    carrier.frequency.setValueAtTime(p(78), startTime);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(30, startTime);

    const modGain = ctx.createGain();
    modGain.gain.value = 28;
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(1800, p(460)), startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(0.55, startTime + 0.05);
    env.gain.linearRampToValueAtTime(0.65, startTime + duration * 0.85);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    carrier.connect(filter);
    filter.connect(env);
    connectOut(env);

    carrier.start(startTime);
    mod.start(startTime);
    carrier.stop(startTime + duration + 0.02);
    mod.stop(startTime + duration + 0.02);
  }

  function playBark(variant, originEl) {
    const ctx = ensureAudio();
    const now = ctx.currentTime;

    switch (variant) {
      case "bark-yip":
        synthBarkBurst(now, {
          startFreq: 420,
          peakFreq: 690,
          endFreq: 290,
          duration: 0.13,
          formant1: 980,
          formant2: 2150,
          gainLevel: 0.78,
        });
        break;

      case "bark-double":
        synthBarkBurst(now, {
          startFreq: 220,
          peakFreq: 315,
          endFreq: 118,
          duration: 0.17,
          formant1: 580,
          formant2: 1280,
          gainLevel: 0.85,
        });
        synthBarkBurst(now + 0.19, {
          startFreq: 245,
          peakFreq: 350,
          endFreq: 130,
          duration: 0.18,
          formant1: 640,
          formant2: 1380,
          gainLevel: 0.9,
        });
        break;

      case "bark-growl":
        synthGrowl(now, 0.25);
        synthBarkBurst(now + 0.24, {
          startFreq: 185,
          peakFreq: 270,
          endFreq: 95,
          duration: 0.2,
          formant1: 490,
          formant2: 1120,
          gainLevel: 0.92,
        });
        break;

      case "bark-woof":
      default:
        synthBarkBurst(now, {
          startFreq: 190,
          peakFreq: 280,
          endFreq: 98,
          duration: 0.21,
          formant1: 520,
          formant2: 1180,
          gainLevel: 0.92,
        });
        break;
    }

    state.barkCount += 1;
    updateScoreboard();
    animateDog();
    spawnParticles(originEl || triggerDog, "bark");
  }

  // ---- VISUAL FX ----
  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function showBubble(bubbleEl, text) {
    bubbleEl.textContent = text;
    bubbleEl.classList.add("show");
    clearTimeout(bubbleTimers.get(bubbleEl));
    bubbleTimers.set(
      bubbleEl,
      setTimeout(() => bubbleEl.classList.remove("show"), 700)
    );
  }

  function animateTrigger(triggerEl, animClass, bubbleEl, text, durationMs) {
    triggerEl.classList.remove(animClass);
    void triggerEl.offsetWidth;
    triggerEl.classList.add(animClass);
    clearTimeout(animTimers.get(triggerEl));
    animTimers.set(
      triggerEl,
      setTimeout(() => triggerEl.classList.remove(animClass), durationMs)
    );
    showBubble(bubbleEl, text);
  }

  function animateDog() {
    animateTrigger(triggerDog, "is-borking", bubbleDog, pickRandom(BARK_BUBBLES), 450);
  }

  function animateBaby() {
    animateTrigger(triggerBaby, "is-farting", bubbleBaby, pickRandom(FART_BUBBLES), 520);
  }

  // ---- "HOW DOES HE LOOK?" NOTES ----
  const LOOK_STORAGE_KEY = "didddddyyy_looks_v1";
  let lookNotes = [];
  try {
    const saved = localStorage.getItem(LOOK_STORAGE_KEY);
    if (saved) lookNotes = JSON.parse(saved);
  } catch {
    lookNotes = [];
  }

  function saveLookNotes() {
    try {
      localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify(lookNotes));
    } catch {
      // ignore storage errors
    }
  }

  function renderLookNotes() {
    lookList.innerHTML = "";
    lookNotes.forEach((text, idx) => {
      const li = document.createElement("li");
      li.className = "look-item";

      const span = document.createElement("span");
      span.textContent = text;

      const del = document.createElement("button");
      del.type = "button";
      del.className = "look-del";
      del.setAttribute("aria-label", "Remove note");
      del.textContent = "×";
      del.addEventListener("click", () => {
        lookNotes.splice(idx, 1);
        saveLookNotes();
        renderLookNotes();
      });

      li.appendChild(span);
      li.appendChild(del);
      lookList.appendChild(li);
    });
  }

  function addLookNote(rawText) {
    const clean = rawText.trim();
    if (!clean) return;
    lookNotes.unshift(clean);
    if (lookNotes.length > 20) lookNotes.pop();
    saveLookNotes();
    renderLookNotes();
  }

  renderLookNotes();

  function triggerScreenShake() {
    document.body.classList.remove("screen-shake");
    void document.body.offsetWidth;
    document.body.classList.add("screen-shake");
    setTimeout(() => document.body.classList.remove("screen-shake"), 340);
  }

  function spawnParticles(originEl, kind) {
    const rect = originEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const emojis = kind === "fart" ? ["💨", "🤢", "☁️", "💚"] : ["🐶", "🦴", "🐾", "💥"];

    for (let i = 0; i < 7; i++) {
      const span = document.createElement("span");
      span.className = "particle";
      span.textContent = emojis[i % emojis.length];
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 110;
      span.style.left = `${cx}px`;
      span.style.top = `${cy}px`;
      span.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      span.style.setProperty("--dy", `${Math.sin(angle) * dist - 35}px`);
      span.style.setProperty("--rot", `${(Math.random() - 0.5) * 90}deg`);
      particleLayer.appendChild(span);
      setTimeout(() => span.remove(), 960);
    }
  }

  function updateScoreboard() {
    fartCountEl.textContent = String(state.fartCount);
    barkCountEl.textContent = String(state.barkCount);

    const total = state.fartCount + state.barkCount;
    let rank = "Silent Room";
    if (total >= 50) rank = "Supreme Poot & Bork Legend";
    else if (total >= 25) rank = "Certified Chaos Agent";
    else if (total >= 12) rank = "Bathroom Symphony";
    else if (total >= 5) rank = "Giggle Squad";
    else if (total >= 1) rank = "First Toot / Bork!";
    rankTextEl.textContent = rank;
  }

  function flashButton(btn) {
    if (!btn) return;
    btn.classList.add("is-active");
    setTimeout(() => btn.classList.remove("is-active"), 180);
  }

  function triggerDuet(originEl) {
    playBark(pickRandom(BARK_VARIANTS), originEl || triggerDog);
    setTimeout(() => {
      playFart(pickRandom(FART_VARIANTS), originEl || triggerBaby);
    }, 220);
  }

  function triggerMegaChaos() {
    triggerScreenShake();
    const steps = [0, 140, 290, 440, 620];
    steps.forEach((delay, i) => {
      setTimeout(() => {
        if (i % 2 === 0) {
          playFart(pickRandom(FART_VARIANTS), triggerBaby);
        } else {
          playBark(pickRandom(BARK_VARIANTS), triggerDog);
        }
      }, delay);
    });
  }

  // ---- EVENT LISTENERS ----
  triggerDog.addEventListener("click", () => {
    playBark(pickRandom(BARK_VARIANTS), triggerDog);
  });

  triggerBaby.addEventListener("click", () => {
    playFart(pickRandom(FART_VARIANTS), triggerBaby);
  });

  triggerTeeth.addEventListener("click", () => {
    playBark(pickRandom(BARK_VARIANTS), triggerTeeth);
    animateTrigger(triggerTeeth, "is-borking", bubbleTeeth, "how do i look", 450);
  });

  triggerLip.addEventListener("click", () => {
    playFart(pickRandom(FART_VARIANTS), triggerLip);
    animateTrigger(triggerLip, "is-farting", bubbleLip, "i am pregnet", 520);
  });

  triggerMonkey.addEventListener("click", () => {
    triggerDuet(triggerMonkey);
    animateTrigger(triggerMonkey, "is-borking", bubbleMonkey, "my reaction after seeing ur gyaat", 520);
  });

  lookForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addLookNote(lookInput.value);
    lookInput.value = "";
    playBark("bark-yip", lookForm);
    animateTrigger(triggerTeeth, "is-borking", bubbleTeeth, "how do i look", 450);
  });

  document.querySelectorAll(".chip-btn[data-look]").forEach((chip) => {
    chip.addEventListener("click", () => {
      addLookNote(chip.dataset.look);
      playBark("bark-yip", chip);
      animateTrigger(triggerTeeth, "is-borking", bubbleTeeth, "how do i look", 450);
    });
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sound], [data-action]");
    if (!btn) return;

    flashButton(btn);
    const sound = btn.dataset.sound;
    const action = btn.dataset.action;

    if (sound && sound.startsWith("fart-")) {
      playFart(sound, btn);
    } else if (sound && sound.startsWith("bark-")) {
      playBark(sound, btn);
    } else if (action === "random-fart") {
      playFart(pickRandom(FART_VARIANTS), btn);
    } else if (action === "random-bark") {
      playBark(pickRandom(BARK_VARIANTS), btn);
    } else if (action === "combo-duet") {
      triggerDuet(btn);
    }
  });

  volumeSlider.addEventListener("input", () => {
    state.volume = Number(volumeSlider.value) / 100;
    volValEl.textContent = `${volumeSlider.value}%`;
    if (state.masterGain) {
      state.masterGain.gain.setTargetAtTime(state.volume, state.ctx.currentTime, 0.02);
    }
  });

  echoToggleBtn.addEventListener("click", () => {
    ensureAudio();
    state.echoEnabled = !state.echoEnabled;
    echoToggleBtn.setAttribute("aria-pressed", String(state.echoEnabled));
    echoToggleBtn.textContent = state.echoEnabled
      ? "🚽 Bathroom Echo: ON"
      : "🚽 Bathroom Echo: OFF";
    state.wetGain.gain.setTargetAtTime(
      state.echoEnabled ? 0.55 : 0,
      state.ctx.currentTime,
      0.03
    );
  });

  chaosBtn.addEventListener("click", () => {
    flashButton(chaosBtn);
    triggerMegaChaos();
  });

  // Keyboard shortcuts: 1-5 for farts, Q-R for barks, Space for Chaos
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && e.target.tagName === "INPUT") return;

    if (e.code === "Space") {
      e.preventDefault();
      flashButton(chaosBtn);
      triggerMegaChaos();
      return;
    }

    const key = e.key.toLowerCase();
    const pad = document.querySelector(`.sound-pad[data-key="${key}"]`);
    if (pad) {
      e.preventDefault();
      pad.click();
    }
  });
})();
