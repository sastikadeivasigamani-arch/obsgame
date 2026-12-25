(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Screens & HUD
  const hud = document.getElementById("hud");
  const mainMenu = document.getElementById("mainMenu");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const levelOverlay = document.getElementById("levelOverlay");
  const exitOverlay = document.getElementById("exitOverlay");
  const goodbyeOverlay = document.getElementById("goodbyeOverlay");
  const victoryOverlay = document.getElementById("victoryOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const allOverlays = [
    mainMenu,
    instructionsOverlay,
    levelOverlay,
    exitOverlay,
    goodbyeOverlay,
    victoryOverlay,
    gameOverOverlay,
  ];

  // HUD elements
  const scoreVal = document.getElementById("scoreVal");
  const bestVal = document.getElementById("bestVal");
  const timerVal = document.getElementById("timerVal");
  const pressureHudVal = document.getElementById("pressureHudVal");
  const stabilityFill = document.getElementById("stabilityFill");
  const stabilityVal = document.getElementById("stabilityVal");
  const dangerBanner = document.getElementById("dangerBanner");
  const startBest = document.getElementById("startBest");
  const levelBadge = document.getElementById("levelBadge");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");
  const comboBadge = document.getElementById("comboBadge");
  const sealsContainer = document.getElementById("seals");
  const muteBtn = document.getElementById("muteBtn");
  const hudMenuBtn = document.getElementById("hudMenuBtn");

  // Menu buttons
  const playBtn = document.getElementById("playBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const exitBtn = document.getElementById("exitBtn");

  const instBackBtn = document.getElementById("instBackBtn");
  const instPlayBtn = document.getElementById("instPlayBtn");
  const levelBackBtn = document.getElementById("levelBackBtn");
  const levelPlayBtn = document.getElementById("levelPlayBtn");
  const levelCards = Array.from(document.querySelectorAll(".level-card"));

  const exitCancelBtn = document.getElementById("exitCancelBtn");
  const exitConfirmBtn = document.getElementById("exitConfirmBtn");
  const reopenMenuBtn = document.getElementById("reopenMenuBtn");

  const overMenuBtn = document.getElementById("overMenuBtn");
  const restartBtn = document.getElementById("restartBtn");
  const winRestartBtn = document.getElementById("winRestartBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");

  const winScore = document.getElementById("winScore");
  const winTime = document.getElementById("winTime");
  const winBridges = document.getElementById("winBridges");

  const finalScore = document.getElementById("finalScore");
  const finalBest = document.getElementById("finalBest");
  const finalCombo = document.getElementById("finalCombo");

  const STORAGE_KEY = "obsidian_manometer_best";
  const MAX_SEALS = 3;

  // Levels / chambers
  const LEVELS = [
    { name: "I. CALDERA", baseSpeed: 0.52, maxSpeed: 1.35, startZone: 0.22, minZone: 0.1, scoreScale: 1 },
    { name: "II. MAGMA CONDUIT", baseSpeed: 0.72, maxSpeed: 1.65, startZone: 0.18, minZone: 0.08, scoreScale: 1.5 },
    { name: "III. CORE BREACH", baseSpeed: 0.94, maxSpeed: 1.95, startZone: 0.14, minZone: 0.065, scoreScale: 2 },
  ];

  // Dial sweep geometry (135° to 405°)
  const START_ANGLE = (135 * Math.PI) / 180;
  const END_ANGLE = (405 * Math.PI) / 180;
  const ARC_SPAN = END_ANGLE - START_ANGLE;

  // State
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastTime = 0;

  let mode = "menu"; // "menu" | "instructions" | "levels" | "exit" | "goodbye" | "playing" | "gameover"
  let selectedLevel = 0;
  let score = 0;
  let best = parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10) || 0;
  let combo = 0;
  let maxCombo = 1;
  let seals = MAX_SEALS;
  let elapsedTime = 0;
  let winHoldTimer = 0;
  let muted = false;

  // Needle / pressure
  let pressure = 0.12;
  let direction = 1;
  let speed = LEVELS[0].baseSpeed;
  let zoneCenter = 0.58;
  let zoneWidth = LEVELS[0].startZone;

  // VFX
  let shake = 0;
  let flashAlpha = 0;
  let flashColor = "#ff9f2e";
  let pulse = 0;
  let particles = [];
  let floatingTexts = [];
  let ambientEmbers = [];
  let steamPuffs = [];
  let lavaCracks = [];
  let quarryRocks = [];
  let glassShards = [];
  let pipes = [];

  // U-shaped vitric-edge manometer state
  // leftLevel + rightLevel = 1.0 (conserved liquid volume)
  const manometer = {
    offset: 0.24, // -0.42 to +0.42 (positive = right higher, left lower)
    targetOffset: 0.24,
    dragging: false,
    dragSide: null, // "left" | "right"
    bubbles: [],
    balanced: false,
    balanceProgress: 0, // 0 to 1 hold meter
    balanceFlash: 0,
    driftDir: 1,
  };

  // Interactive tutorial progress flags for Level 1
  const tutorial = {
    moved: false,
    adjustedTube: false,
    balanced: false,
    touchedBlock: false,
    builtBridge: false,
  };

  function resetTutorial() {
    tutorial.moved = false;
    tutorial.adjustedTube = false;
    tutorial.balanced = false;
    tutorial.touchedBlock = false;
    tutorial.builtBridge = false;
  }

  // Keyboard input state
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    tiltLeft: false,
    tiltRight: false,
  };

  // Multiple linked pressure tanks connected to the manometer
  let pressureTanks = [];

  function initPressureTanks() {
    if (selectedLevel === 0) {
      // Level 1 guided starter: two linked pressure tanks
      pressureTanks = [
        { id: "A", label: "TANK A", pressure: 40, xFrac: 0.13, yFrac: 0.52, w: 70, h: 124 },
        { id: "B", label: "TANK B", pressure: 62, xFrac: 0.87, yFrac: 0.52, w: 70, h: 124 },
      ];
    } else if (selectedLevel === 1) {
      // Level 2 advanced multi-node: four linked pressure tanks
      pressureTanks = [
        { id: "A", label: "TANK A", pressure: 36, xFrac: 0.11, yFrac: 0.44, w: 64, h: 112 },
        { id: "B", label: "TANK B", pressure: 68, xFrac: 0.89, yFrac: 0.44, w: 64, h: 112 },
        { id: "C", label: "CORE TANK", pressure: 58, xFrac: 0.5, yFrac: 0.14, w: 124, h: 40 },
        { id: "D", label: "RESERVE", pressure: 44, xFrac: 0.5, yFrac: 0.84, w: 116, h: 38 },
      ];
    } else {
      // Level 3 extreme: four high-pressure tanks
      pressureTanks = [
        { id: "A", label: "TANK A", pressure: 28, xFrac: 0.11, yFrac: 0.44, w: 64, h: 112 },
        { id: "B", label: "TANK B", pressure: 74, xFrac: 0.89, yFrac: 0.44, w: 64, h: 112 },
        { id: "C", label: "CORE TANK", pressure: 66, xFrac: 0.5, yFrac: 0.14, w: 124, h: 40 },
        { id: "D", label: "RESERVE", pressure: 38, xFrac: 0.5, yFrac: 0.84, w: 116, h: 38 },
      ];
    }
  }

  // Moving volcanic quarry obstacles (Levels 2 & 3)
  let movingObstacles = [];
  let surgeTimer = 9;

  function initMovingObstacles() {
    if (selectedLevel === 0) {
      movingObstacles = [];
      surgeTimer = 999;
      return;
    }
    movingObstacles = [
      { xFrac: 0.34, y: height * 0.42, baseY: height * 0.46, amp: height * 0.2, spd: selectedLevel === 1 ? 1.4 : 2.1, phase: 0, w: 28, h: 64 },
      { xFrac: 0.66, y: height * 0.56, baseY: height * 0.46, amp: height * 0.2, spd: selectedLevel === 1 ? 1.4 : 2.1, phase: Math.PI, w: 28, h: 64 },
    ];
    surgeTimer = selectedLevel === 1 ? 8.5 : 5.5;
  }

  // Active shattering volcanic glass cleavage planes (Levels 2 & 3)
  let cleavagePlanes = [];

  function initCleavagePlanes() {
    if (selectedLevel === 0) {
      cleavagePlanes = [];
      return;
    }
    cleavagePlanes = [
      { xFrac: 0.25, yFrac: 0.62, w: 118, h: 24, timer: 5.5, maxTimer: 6.5, broken: false, respawn: 0 },
      { xFrac: 0.75, yFrac: 0.62, w: 118, h: 24, timer: 3.5, maxTimer: 6.5, broken: false, respawn: 0 },
    ];
  }

  // Positive (+) and Negative (-) polarity blocks
  let polarityBlocks = [];
  let draggedBlock = null;
  const BLOCK_SIZE = 44;

  function initPolarityBlocks() {
    if (selectedLevel === 0) {
      // Level 1 guided starter: one clear + / - pair
      polarityBlocks = [
        { id: 1, polarity: 1, x: Math.max(110, width * 0.24), y: height * 0.3, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 2, polarity: -1, x: Math.min(width - 110, width * 0.76), y: height * 0.3, vx: 0, vy: 0, pairedWith: null, glow: 0 },
      ];
    } else {
      // Level 2 & 3: 6 polarity blocks (3 + / - pairs)
      polarityBlocks = [
        { id: 1, polarity: 1, x: Math.max(95, width * 0.18), y: height * 0.26, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 2, polarity: -1, x: Math.max(95, width * 0.24), y: height * 0.7, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 3, polarity: 1, x: Math.min(width - 95, width * 0.82), y: height * 0.26, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 4, polarity: -1, x: Math.min(width - 95, width * 0.76), y: height * 0.7, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 5, polarity: 1, x: width * 0.31, y: height * 0.48, vx: 0, vy: 0, pairedWith: null, glow: 0 },
        { id: 6, polarity: -1, x: width * 0.69, y: height * 0.48, vx: 0, vy: 0, pairedWith: null, glow: 0 },
      ];
    }
    draggedBlock = null;
  }

  // 2D Player character (Obsidian Quarry Operator)
  const player = {
    x: 200,
    y: 300,
    vx: 0,
    vy: 0,
    r: 18,
    maxSpeed: 310,
    accel: 1900,
    friction: 11,
    facing: 1, // 1 = right, -1 = left
    walkPhase: 0,
    hitGlow: 0,
  };

  // Web Audio soundscape
  let audioCtx = null;
  let ambientGain = null;
  let ambientStarted = false;

  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    if (audioCtx && !ambientStarted) {
      startVolcanicAmbient();
    }
  }

  function startVolcanicAmbient() {
    if (!audioCtx || ambientStarted) return;
    ambientStarted = true;
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    ambientGain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 46;
    filter.type = "lowpass";
    filter.frequency.value = 95;
    ambientGain.gain.value = muted ? 0 : 0.035;
    osc.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(audioCtx.destination);
    osc.start();
  }

  function playGlassCrack() {
    if (muted || !audioCtx) return;
    playTone(1900, 420, 0.14, "sawtooth", 0.09);
    playTone(1400, 260, 0.18, "triangle", 0.07);
  }

  function playVictorySound() {
    if (muted || !audioCtx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, n * 1.02, 0.35, "triangle", 0.12), idx * 105);
    });
  }

  function playAlarmBeep() {
    if (muted || !audioCtx) return;
    playTone(760, 580, 0.12, "square", 0.045);
  }

  function playTone(freq, endFreq, duration, type = "sine", volume = 0.12) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playUiClick() {
    ensureAudio();
    playTone(320, 480, 0.06, "triangle", 0.07);
  }

  function playVentSuccess(comboCount) {
    const base = 320 + Math.min(comboCount, 12) * 35;
    playTone(base, base * 1.5, 0.14, "triangle", 0.16);
    playTone(base * 2, base * 2.2, 0.1, "sine", 0.07);
  }

  function playPerfect() {
    playTone(580, 980, 0.22, "triangle", 0.18);
    playTone(880, 1320, 0.18, "sine", 0.09);
  }

  function playMiss() {
    playTone(170, 62, 0.28, "sawtooth", 0.16);
  }

  // Helpers
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function valueToAngle(val) {
    return START_ANGLE + clamp(val, 0, 1) * ARC_SPAN;
  }

  function showScreen(name) {
    mode = name;
    for (const el of allOverlays) {
      el.classList.toggle("active", el.dataset.screen === name);
    }
    hud.classList.toggle("hidden", name !== "playing");
  }

  function initVolcanicScene() {
    ambientEmbers = [];
    for (let i = 0; i < 68; i++) {
      ambientEmbers.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.8,
        vy: 18 + Math.random() * 44,
        vx: (Math.random() - 0.5) * 20,
        alpha: 0.22 + Math.random() * 0.65,
        hue: 12 + Math.random() * 34,
        driftPhase: Math.random() * Math.PI * 2,
      });
    }

    // Subtle rising steam puffs from industrial pipes
    steamPuffs = [];
    for (let i = 0; i < 16; i++) {
      const leftSide = i % 2 === 0;
      steamPuffs.push({
        x: leftSide ? width * 0.08 + Math.random() * 40 : width * 0.92 - Math.random() * 40,
        y: height * (0.28 + Math.random() * 0.5),
        r: 14 + Math.random() * 24,
        vy: 18 + Math.random() * 22,
        vx: (leftSide ? 1 : -1) * (10 + Math.random() * 16),
        life: Math.random(),
        side: leftSide ? 0 : 1,
      });
    }

    // Distant & midground obsidian quarry ridges
    quarryRocks = [];
    const layerCount = 2;
    for (let layer = 0; layer < layerCount; layer++) {
      const pts = [];
      const steps = layer === 0 ? 12 : 10;
      const baseY = layer === 0 ? height * 0.72 : height * 0.84;
      const amp = layer === 0 ? height * 0.14 : height * 0.09;
      pts.push({ x: -20, y: height + 20 });
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * (width + 40) - 20;
        const edgeBoost = Math.abs(i / steps - 0.5) * 2; // higher toward sides (quarry bowl)
        const y = baseY - (0.35 + edgeBoost * 0.9) * amp - Math.random() * amp * 0.45;
        pts.push({ x, y });
      }
      pts.push({ x: width + 20, y: height + 20 });
      quarryRocks.push({ pts, layer });
    }

    // Faceted volcanic glass monoliths flanking the quarry
    glassShards = [];
    const shardSpecs = [
      { x: 0.09, y: 0.82, w: 0.055, h: 0.34, tilt: -0.14, hue: 195 },
      { x: 0.15, y: 0.86, w: 0.04, h: 0.24, tilt: 0.12, hue: 28 },
      { x: 0.22, y: 0.9, w: 0.032, h: 0.17, tilt: -0.08, hue: 190 },
      { x: 0.91, y: 0.82, w: 0.058, h: 0.36, tilt: 0.16, hue: 195 },
      { x: 0.84, y: 0.87, w: 0.042, h: 0.25, tilt: -0.11, hue: 24 },
      { x: 0.78, y: 0.9, w: 0.032, h: 0.16, tilt: 0.09, hue: 192 },
    ];
    for (const s of shardSpecs) {
      glassShards.push({
        x: s.x * width,
        y: s.y * height,
        w: Math.max(24, s.w * width),
        h: Math.max(80, s.h * height),
        tilt: s.tilt,
        hue: s.hue,
      });
    }

    // Industrial pipes along left and right quarry walls
    pipes = [
      { side: "left", y: height * 0.36, len: Math.min(width * 0.18, 220), r: 12 },
      { side: "left", y: height * 0.62, len: Math.min(width * 0.14, 175), r: 10 },
      { side: "right", y: height * 0.32, len: Math.min(width * 0.16, 200), r: 12 },
      { side: "right", y: height * 0.58, len: Math.min(width * 0.15, 190), r: 10 },
    ];

    // Subtle ambient bubbles inside the manometer liquid
    manometer.bubbles = [];
    for (let i = 0; i < 18; i++) {
      manometer.bubbles.push({
        side: i % 2 === 0 ? "left" : "right",
        t: Math.random(), // 0 = bottom, 1 = surface
        xOff: (Math.random() - 0.5) * 0.65,
        r: 1.5 + Math.random() * 2.8,
        spd: 0.18 + Math.random() * 0.28,
      });
    }

    // Glowing magma fissures near bottom
    lavaCracks = [];
    const crackCount = 8;
    for (let i = 0; i < crackCount; i++) {
      const startX = (i / (crackCount - 1)) * width + (Math.random() - 0.5) * 80;
      const startY = height + 10;
      const pts = [{ x: startX, y: startY }];
      let x = startX;
      let y = startY;
      const segments = 5 + Math.floor(Math.random() * 4);
      for (let s = 0; s < segments; s++) {
        x += (Math.random() - 0.5) * 110;
        y -= 28 + Math.random() * 55;
        pts.push({ x, y });
      }
      lavaCracks.push({
        pts,
        width: 1.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function spawnParticles(x, y, count, color, speedMin = 60, speedMax = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speedMin + Math.random() * (speedMax - speedMin);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: 2 + Math.random() * 4,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        color,
      });
    }
  }

  function spawnText(text, x, y, color = "#ffd166", size = 24) {
    floatingTexts.push({
      text,
      x,
      y,
      vy: -65,
      life: 0.85,
      maxLife: 0.85,
      color,
      size,
    });
  }

  function randomizeZone() {
    const lvl = LEVELS[selectedLevel];
    zoneWidth = clamp(lvl.startZone - score * 0.0018, lvl.minZone, lvl.startZone);
    const margin = zoneWidth * 0.5 + 0.08;
    let next = margin + Math.random() * (1 - margin * 2);
    if (Math.abs(next - pressure) < 0.18) {
      next = pressure > 0.5 ? margin + Math.random() * 0.25 : 0.72 + Math.random() * (1 - margin - 0.72);
    }
    zoneCenter = clamp(next, margin, 1 - margin);
  }

  function updateHUD() {
    scoreVal.textContent = score;
    bestVal.textContent = best;
    startBest.textContent = best;
    levelBadge.textContent = LEVELS[selectedLevel].name;
    selectedLevelLabel.textContent = LEVELS[selectedLevel].name;

    if (timerVal) {
      const mins = Math.floor(elapsedTime / 60);
      const secs = Math.floor(elapsedTime % 60);
      timerVal.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }

    if (pressureHudVal) {
      const leftPSI = Math.round(clamp(0.5 - manometer.offset, 0.08, 0.92) * 100);
      const rightPSI = Math.round(clamp(0.5 + manometer.offset, 0.08, 0.92) * 100);
      pressureHudVal.textContent = `${leftPSI} / ${rightPSI} PSI`;
      const inDanger = leftPSI > 72 || rightPSI > 72 || pressureTanks.some((t) => t.pressure > 72);
      pressureHudVal.style.color = inDanger ? "#ff5c77" : manometer.balanced ? "#4ade80" : "#e2e8f0";
      if (dangerBanner) {
        dangerBanner.classList.toggle("hidden", !(mode === "playing" && inDanger));
      }

      if (stabilityFill && stabilityVal) {
        const avgDev = pressureTanks.length
          ? pressureTanks.reduce((acc, t) => acc + Math.abs(t.pressure - 50), 0) / pressureTanks.length
          : 0;
        const stability = Math.round(clamp(100 - avgDev * 2.1, 0, 100));
        stabilityFill.style.width = `${stability}%`;
        stabilityVal.textContent = `${stability}%`;
        const stabColor = stability > 65 ? "#4ade80" : stability > 35 ? "#ffb347" : "#ff5c77";
        stabilityFill.style.backgroundColor = stabColor;
        stabilityVal.style.color = stabColor;
      }
    }

    if (combo >= 2) {
      comboBadge.textContent = `x${combo}`;
      comboBadge.classList.remove("hidden");
    } else {
      comboBadge.classList.add("hidden");
    }

    sealsContainer.innerHTML = "";
    for (let i = 0; i < MAX_SEALS; i++) {
      const el = document.createElement("span");
      el.className = "seal" + (i >= seals ? " broken" : "");
      sealsContainer.appendChild(el);
    }
  }

  function selectLevel(index) {
    selectedLevel = clamp(index, 0, LEVELS.length - 1);
    levelCards.forEach((card, i) => {
      card.classList.toggle("selected", i === selectedLevel);
    });
    updateHUD();
  }

  function startGame() {
    ensureAudio();
    const lvl = LEVELS[selectedLevel];
    score = 0;
    combo = 0;
    maxCombo = 1;
    seals = MAX_SEALS;
    elapsedTime = 0;
    winHoldTimer = 0;
    pressure = 0.12;
    direction = 1;
    speed = lvl.baseSpeed;
    // Reset manometer and input state cleanly for reliable restarts
    manometer.offset = selectedLevel === 0 ? 0.18 : 0.24;
    manometer.targetOffset = manometer.offset;
    manometer.dragging = false;
    manometer.dragSide = null;
    manometer.balanceProgress = 0;
    manometer.balanceFlash = 0;
    manometer.balanced = false;
    keys.up = keys.down = keys.left = keys.right = false;
    keys.tiltLeft = keys.tiltRight = false;
    particles = [];
    floatingTexts = [];
    shake = 0;
    flashAlpha = 0;
    // Place player on the left quarry floor area
    player.x = Math.max(80, width * 0.16);
    player.y = height * 0.56;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.hitGlow = 0;
    initPressureTanks();
    initCleavagePlanes();
    initMovingObstacles();
    initPolarityBlocks();
    resetTutorial();
    randomizeZone();
    updateHUD();
    showScreen("playing");
  }

  function triggerVictory() {
    if (mode !== "playing") return;
    if (score > best) {
      best = score;
      localStorage.setItem(STORAGE_KEY, String(best));
    }
    const mins = Math.floor(elapsedTime / 60);
    const secs = Math.floor(elapsedTime % 60);
    if (winScore) winScore.textContent = score;
    if (winTime) winTime.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    if (winBridges) winBridges.textContent = getActiveBridgeCount();
    if (nextLevelBtn) {
      const label = nextLevelBtn.querySelector(".btn-label");
      if (label) label.textContent = selectedLevel < LEVELS.length - 1 ? "NEXT LEVEL" : "PLAY AGAIN";
    }
    flashColor = "#4ade80";
    flashAlpha = 0.3;
    spawnParticles(width * 0.5, height * 0.5, 42, "#4ade80", 90, 320);
    playVictorySound();
    updateHUD();
    showScreen("victory");
  }

  function endGame() {
    if (score > best) {
      best = score;
      localStorage.setItem(STORAGE_KEY, String(best));
    }
    finalScore.textContent = score;
    finalBest.textContent = best;
    finalCombo.textContent = `x${maxCombo}`;
    updateHUD();
    showScreen("gameover");
  }

  function handleVent() {
    if (mode !== "playing") return;
    ensureAudio();

    const cx = width / 2;
    const cy = height / 2 + 16;
    const radius = Math.min(width, height) * 0.34;
    const angle = valueToAngle(pressure);
    const tipX = cx + Math.cos(angle) * (radius * 0.86);
    const tipY = cy + Math.sin(angle) * (radius * 0.86);

    const dist = Math.abs(pressure - zoneCenter);
    const halfZone = zoneWidth * 0.5;
    const perfectBand = halfZone * 0.34;
    const lvl = LEVELS[selectedLevel];

    if (dist <= halfZone) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      const isPerfect = dist <= perfectBand;
      const gained = Math.round((isPerfect ? 2 : 1) * Math.max(1, Math.min(combo, 10)) * lvl.scoreScale);
      score += gained;

      if (score > best) {
        best = score;
        localStorage.setItem(STORAGE_KEY, String(best));
      }

      speed = clamp(lvl.baseSpeed + score * 0.0065, lvl.baseSpeed, lvl.maxSpeed);
      direction *= -1;
      pulse = isPerfect ? 1.0 : 0.65;
      shake = isPerfect ? 7 : 4;
      flashColor = isPerfect ? "#ffd166" : "#ff9f2e";
      flashAlpha = isPerfect ? 0.22 : 0.12;

      spawnParticles(tipX, tipY, isPerfect ? 26 : 16, isPerfect ? "#ffe599" : "#ff9f2e");
      spawnText(
        isPerfect ? `PERFECT +${gained}` : `VENT +${gained}`,
        tipX,
        tipY - 12,
        isPerfect ? "#ffe599" : "#ff9f2e",
        isPerfect ? 26 : 21
      );

      if (isPerfect) playPerfect();
      else playVentSuccess(combo);

      randomizeZone();
      updateHUD();
    } else {
      triggerDamage(tipX, tipY, "MISS!");
    }
  }

  function triggerDamage(x, y, label) {
    combo = 0;
    seals -= 1;
    shake = 14;
    flashColor = "#ff3b5c";
    flashAlpha = 0.28;
    spawnParticles(x, y, 22, "#ff3b5c", 90, 300);
    spawnText(label, x, y - 16, "#ff5c77", 26);
    playMiss();
    updateHUD();

    if (seals <= 0) {
      endGame();
    } else {
      pressure = clamp(pressure > 0.5 ? 0.2 : 0.35, 0.1, 0.8);
      direction = 1;
      randomizeZone();
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initVolcanicScene();
  }

  // Reusable circle vs axis-aligned rectangle collision resolver
  function resolveCircleRect(entity, rx, ry, rw, rh, bounce = 0) {
    const nearestX = clamp(entity.x, rx, rx + rw);
    const nearestY = clamp(entity.y, ry, ry + rh);
    const dx = entity.x - nearestX;
    const dy = entity.y - nearestY;
    const dist = Math.hypot(dx, dy);
    if (dist < entity.r && dist > 0.0001) {
      const push = entity.r - dist;
      const nx = dx / dist;
      const ny = dy / dist;
      entity.x += nx * push;
      entity.y += ny * push;
      const dot = entity.vx * nx + entity.vy * ny;
      if (dot < 0) {
        entity.vx -= (1 + bounce) * dot * nx;
        entity.vy -= (1 + bounce) * dot * ny;
      }
      return true;
    }
    return false;
  }

  // Reusable circle vs line segment collision (for locked stable bridges)
  function resolveCircleSegment(entity, x1, y1, x2, y2, thickness) {
    const abx = x2 - x1;
    const aby = y2 - y1;
    const abLenSq = abx * abx + aby * aby || 1;
    const t = clamp(((entity.x - x1) * abx + (entity.y - y1) * aby) / abLenSq, 0, 1);
    const cx = x1 + abx * t;
    const cy = y1 + aby * t;
    const dx = entity.x - cx;
    const dy = entity.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = entity.r + thickness * 0.5;
    if (dist < minDist && dist > 0.0001) {
      const push = minDist - dist;
      const nx = dx / dist;
      const ny = dy / dist;
      entity.x += nx * push;
      entity.y += ny * push;
      const dot = entity.vx * nx + entity.vy * ny;
      if (dot < 0) {
        entity.vx -= dot * nx;
        entity.vy -= dot * ny;
      }
      return true;
    }
    return false;
  }

  function updatePlayer(dt) {
    let ix = 0;
    let iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      player.vx += ix * player.accel * dt;
      player.vy += iy * player.accel * dt;
      if (ix !== 0) player.facing = ix > 0 ? 1 : -1;
      player.walkPhase += dt * 11;
    } else {
      const damp = Math.exp(-player.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
      if (Math.hypot(player.vx, player.vy) < 4) {
        player.vx = 0;
        player.vy = 0;
      }
    }

    const spd = Math.hypot(player.vx, player.vy);
    if (spd > player.maxSpeed) {
      player.vx = (player.vx / spd) * player.maxSpeed;
      player.vy = (player.vy / spd) * player.maxSpeed;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.hitGlow = Math.max(0, player.hitGlow - dt * 3.5);

    // Subtle ember trail when moving fast
    if (spd > 120 && Math.random() < 0.25) {
      particles.push({
        x: player.x - player.facing * 8,
        y: player.y + player.r * 0.7,
        vx: -player.vx * 0.15 + (Math.random() - 0.5) * 30,
        vy: 10 + Math.random() * 25,
        r: 2 + Math.random() * 2,
        life: 0.25,
        maxLife: 0.25,
        color: "#ff9f2e",
      });
    }

    // 1. Screen boundary clamping (keep above lava river at bottom)
    const minX = player.r + 14;
    const maxX = width - player.r - 14;
    const minY = player.r + 74;
    const maxY = height * 0.91 - player.r;
    if (player.x < minX) { player.x = minX; player.vx = 0; }
    if (player.x > maxX) { player.x = maxX; player.vx = 0; }
    if (player.y < minY) { player.y = minY; player.vy = 0; }
    if (player.y > maxY) { player.y = maxY; player.vy = 0; }

    // 2. Circle collision against the central Obsidian Manometer dial
    const cx = width / 2;
    const cy = height / 2 + 16;
    const dialR = Math.min(width, height) * 0.34 * 1.06;
    const dx = player.x - cx;
    const dy = player.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = dialR + player.r + 4;
    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = cx + nx * minDist;
      player.y = cy + ny * minDist;
      const dot = player.vx * nx + player.vy * ny;
      if (dot < 0) {
        player.vx -= dot * nx;
        player.vy -= dot * ny;
      }
      player.hitGlow = 1;
    }

    // 3. AABB collision against industrial pipes
    for (const pipe of pipes) {
      const isLeft = pipe.side === "left";
      const rx = isLeft ? 0 : width - pipe.len;
      const ry = pipe.y - pipe.r;
      if (resolveCircleRect(player, rx, ry, pipe.len, pipe.r * 2, 0.1)) {
        player.hitGlow = 0.6;
      }
    }

    // 4. AABB collision against linked pressure tanks
    for (const t of pressureTanks) {
      const rx = t.xFrac * width - t.w * 0.5;
      const ry = t.yFrac * height - t.h * 0.5;
      if (resolveCircleRect(player, rx, ry, t.w, t.h, 0.12)) {
        player.hitGlow = 0.8;
      }
    }

    // 5. Collision against locked stable bridge girders
    for (let i = 0; i < polarityBlocks.length; i++) {
      const a = polarityBlocks[i];
      if (a.pairedWith === null) continue;
      for (let j = i + 1; j < polarityBlocks.length; j++) {
        const b = polarityBlocks[j];
        if (a.pairedWith === b.id) {
          if (resolveCircleSegment(player, a.x, a.y, b.x, b.y, 14)) {
            player.hitGlow = 0.7;
          }
        }
      }
    }
  }

  function getManometerGeom() {
    const cx = width / 2;
    const cy = height / 2 + 12;
    const span = clamp(Math.min(width, height) * 0.24, 110, 185);
    const tubeW = clamp(span * 0.3, 32, 52);
    const topY = cy - span * 0.85;
    const botY = cy + span * 0.62;
    const colH = botY - topY;
    return {
      cx,
      cy,
      leftX: cx - span * 0.56,
      rightX: cx + span * 0.56,
      topY,
      botY,
      colH,
      tubeW,
      bendR: span * 0.56,
    };
  }

  function getActiveBridgeCount() {
    let paired = 0;
    for (const b of polarityBlocks) {
      if (b.pairedWith !== null) paired += 1;
    }
    return Math.floor(paired / 2);
  }

  function updateManometer(dt) {
    // Keyboard adjustment with Q / E
    if (keys.tiltLeft) manometer.targetOffset -= dt * 0.75;
    if (keys.tiltRight) manometer.targetOffset += dt * 0.75;

    const bridges = getActiveBridgeCount();
    const driftDamp = Math.max(0.25, 1 - bridges * 0.35);

    // Gentle volcanic pressure drift during active gameplay when not dragging
    if (mode === "playing" && !manometer.dragging && !keys.tiltLeft && !keys.tiltRight) {
      manometer.targetOffset += manometer.driftDir * (0.045 + selectedLevel * 0.025) * driftDamp * dt;
      if (Math.abs(manometer.targetOffset) > 0.36) {
        manometer.driftDir *= -1;
      }
      // Active stable bridges gently pull extreme pressure away from blowout danger
      if (bridges > 0 && Math.abs(manometer.targetOffset) > 0.22) {
        manometer.targetOffset -= Math.sign(manometer.targetOffset) * bridges * 0.04 * dt;
      }
    }

    manometer.targetOffset = clamp(manometer.targetOffset, -0.42, 0.42);

    // Smooth liquid inertia
    const lerpRate = 1 - Math.exp(-10 * dt);
    manometer.offset += (manometer.targetOffset - manometer.offset) * lerpRate;
    manometer.balanceFlash = Math.max(0, manometer.balanceFlash - dt * 1.8);

    // Equalization check (within ±6 PSI)
    const leftPSI = Math.round(clamp(0.5 - manometer.offset, 0.08, 0.92) * 100);
    const rightPSI = Math.round(clamp(0.5 + manometer.offset, 0.08, 0.92) * 100);
    const delta = Math.abs(rightPSI - leftPSI);
    manometer.balanced = delta <= 6;

    if (mode === "playing") {
      if (manometer.balanced) {
        manometer.balanceProgress = Math.min(1, manometer.balanceProgress + dt * 0.9);
        if (manometer.balanceProgress >= 1) {
          const g = getManometerGeom();
          const lvl = LEVELS[selectedLevel];
          combo += 1;
          maxCombo = Math.max(maxCombo, combo);
          const gained = Math.round(10 * Math.max(1, Math.min(combo, 5)) * lvl.scoreScale);
          score += gained;
          if (score > best) {
            best = score;
            localStorage.setItem(STORAGE_KEY, String(best));
          }
          manometer.balanceProgress = 0;
          manometer.balanceFlash = 1;
          flashColor = "#4ade80";
          flashAlpha = 0.2;
          shake = 6;
          spawnParticles(g.cx, g.cy, 28, "#4ade80", 70, 240);
          spawnText(`EQUALIZED +${gained}`, g.cx, g.topY - 62, "#86efac", 26);
          playPerfect();

          // Introduce next volcanic pressure shift
          manometer.driftDir = Math.random() > 0.5 ? 1 : -1;
          manometer.targetOffset = manometer.driftDir * (0.2 + Math.random() * 0.16);
          updateHUD();
        }
      } else {
        manometer.balanceProgress = Math.max(0, manometer.balanceProgress - dt * 1.2);
      }
    }

    // Rising micro-bubbles in both columns
    for (const b of manometer.bubbles) {
      b.t += b.spd * dt;
      if (b.t > 1) {
        b.t = 0;
        b.xOff = (Math.random() - 0.5) * 0.65;
      }
    }
  }

  function updatePolarityBlocks(dt) {
    const magnetRange = 175;
    const snapDist = BLOCK_SIZE + 4;

    // Pairwise attraction (opposite polarity) & gentle repulsion (same polarity)
    for (let i = 0; i < polarityBlocks.length; i++) {
      const a = polarityBlocks[i];
      for (let j = i + 1; j < polarityBlocks.length; j++) {
        const b = polarityBlocks[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const nx = dx / dist;
        const ny = dy / dist;

        if (a.polarity !== b.polarity) {
          // Opposite polarity attracts
          if (dist < magnetRange && a.pairedWith === null && b.pairedWith === null) {
            const pull = (1 - dist / magnetRange) * 620 * dt;
            if (draggedBlock !== a) { a.vx += nx * pull; a.vy += ny * pull; }
            if (draggedBlock !== b) { b.vx -= nx * pull; b.vy -= ny * pull; }
            a.glow = Math.max(a.glow, 1 - dist / magnetRange);
            b.glow = Math.max(b.glow, 1 - dist / magnetRange);

            if (dist <= snapDist) {
              a.pairedWith = b.id;
              b.pairedWith = a.id;
              const mx = (a.x + b.x) * 0.5;
              const my = (a.y + b.y) * 0.5;
              a.x = mx - nx * (BLOCK_SIZE * 0.52);
              a.y = my - ny * (BLOCK_SIZE * 0.52);
              b.x = mx + nx * (BLOCK_SIZE * 0.52);
              b.y = my + ny * (BLOCK_SIZE * 0.52);
              a.vx = b.vx = a.vy = b.vy = 0;

              score += 25;
              if (score > best) {
                best = score;
                localStorage.setItem(STORAGE_KEY, String(best));
              }
              spawnParticles(mx, my, 22, "#a78bfa", 60, 220);
              spawnText("PAIRED +25", mx, my - 28, "#e9d5ff", 22);
              playPerfect();
              updateHUD();
            }
          }
        } else if (dist < snapDist * 1.35) {
          // Same polarity gently repels
          const push = (1 - dist / (snapDist * 1.35)) * 280 * dt;
          if (draggedBlock !== a) { a.vx -= nx * push; a.vy -= ny * push; }
          if (draggedBlock !== b) { b.vx += nx * push; b.vy += ny * push; }
        }
      }
    }

    // Player pushing & physics integration
    const half = BLOCK_SIZE * 0.5;
    for (const b of polarityBlocks) {
      b.glow = Math.max(0, b.glow - dt * 2.5);

      if (draggedBlock !== b) {
        // Player can push blocks smoothly
        const pdx = b.x - player.x;
        const pdy = b.y - player.y;
        const pDist = Math.hypot(pdx, pdy) || 0.001;
        const touch = player.r + half;
        if (pDist < touch) {
          const nx = pdx / pDist;
          const ny = pdy / pDist;
          const overlap = touch - pDist;
          b.x += nx * overlap * 0.85;
          b.y += ny * overlap * 0.85;
          b.vx += player.vx * 0.45;
          b.vy += player.vy * 0.45;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const damp = Math.exp(-6.5 * dt);
        b.vx *= damp;
        b.vy *= damp;
      }

      // Clamp to screen bounds above lava river
      b.x = clamp(b.x, half + 10, width - half - 10);
      b.y = clamp(b.y, half + 74, height * 0.9 - half);

      // Keep polarity blocks from overlapping industrial pipes
      const bProxy = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: half };
      for (const pipe of pipes) {
        const isLeft = pipe.side === "left";
        const rx = isLeft ? 0 : width - pipe.len;
        resolveCircleRect(bProxy, rx, pipe.y - pipe.r, pipe.len, pipe.r * 2, 0.2);
      }

      // Keep polarity blocks from overlapping linked pressure tanks
      for (const t of pressureTanks) {
        const rx = t.xFrac * width - t.w * 0.5;
        const ry = t.yFrac * height - t.h * 0.5;
        resolveCircleRect(bProxy, rx, ry, t.w, t.h, 0.2);
      }

      b.x = bProxy.x;
      b.y = bProxy.y;
      b.vx = bProxy.vx;
      b.vy = bProxy.vy;
    }

    // Solid block-to-block separation to prevent overlapping
    for (let i = 0; i < polarityBlocks.length; i++) {
      const a = polarityBlocks[i];
      for (let j = i + 1; j < polarityBlocks.length; j++) {
        const b = polarityBlocks[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minSep = BLOCK_SIZE;
        if (dist < minSep) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minSep - dist) * 0.5;
          if (draggedBlock !== a) { a.x -= nx * overlap; a.y -= ny * overlap; }
          if (draggedBlock !== b) { b.x += nx * overlap; b.y += ny * overlap; }
        }
      }
    }
  }

  function updatePressureTanks(dt) {
    if (pressureTanks.length < 2) return;
    const leftManoPSI = clamp(0.5 - manometer.offset, 0.08, 0.92) * 100;
    const rightManoPSI = clamp(0.5 + manometer.offset, 0.08, 0.92) * 100;
    const bridges = getActiveBridgeCount();
    const relief = bridges * 2.2; // stable bridges help bleed excess pressure

    const tankA = pressureTanks[0];
    const tankB = pressureTanks[1];
    const tankC = pressureTanks[2] || null;
    const tankD = pressureTanks[3] || null;

    // Tank A tracks left arm pressure, Tank B tracks right arm pressure
    tankA.pressure += ((leftManoPSI - tankA.pressure) * 1.4 - relief * 0.4) * dt;
    tankB.pressure += ((rightManoPSI - tankB.pressure) * 1.4 - relief * 0.4) * dt;

    // Core tank receives average linked pressure minus stabilization relief
    if (tankC) {
      const avg = (tankA.pressure + tankB.pressure) * 0.5;
      tankC.pressure += ((avg - tankC.pressure) * 0.9 + (manometer.balanced ? -6 : 2.5) - relief * 0.6) * dt;
    }

    // Reserve tank (Levels 2 & 3) mirrors pressure differential stress
    if (tankD) {
      const diff = Math.abs(tankB.pressure - tankA.pressure);
      const targetD = 48 + diff * 0.65;
      tankD.pressure += ((targetD - tankD.pressure) * 1.1 - relief * 0.5) * dt;
    }

    for (const t of pressureTanks) {
      t.pressure = clamp(t.pressure, 8, 100);
    }

    // Lose condition: any tank hits critical pressure (blowout)
    if (pressureTanks.some((t) => t.pressure >= 99)) {
      shake = 18;
      flashColor = "#ff3b5c";
      flashAlpha = 0.4;
      playMiss();
      endGame();
      return;
    }

    // Win condition: manometer balanced + all tanks in NORMAL range + at least 1 bridge built
    const allNormal = pressureTanks.every((t) => t.pressure >= 30 && t.pressure <= 72);
    const neededBridges = selectedLevel === 0 ? 1 : 2;
    if (manometer.balanced && allNormal && bridges >= neededBridges) {
      winHoldTimer += dt;
      if (winHoldTimer >= 1.4) {
        triggerVictory();
      }
    } else {
      winHoldTimer = Math.max(0, winHoldTimer - dt * 0.8);
    }
  }

  function updateCleavagePlanes(dt) {
    for (const p of cleavagePlanes) {
      const px = p.xFrac * width;
      const py = p.yFrac * height;
      if (p.broken) {
        p.respawn -= dt;
        if (p.respawn <= 0) {
          p.broken = false;
          p.timer = p.maxTimer;
        }
        continue;
      }

      p.timer -= dt;
      if (p.timer <= 0) {
        p.broken = true;
        p.respawn = 4.2;
        shake = Math.max(shake, 8);
        spawnParticles(px, py, 20, "#7dd3fc", 70, 240);
        spawnText("SHATTER!", px, py - 18, "#bae6fd", 16);
        playGlassCrack();

        // Nudge any unlocked polarity blocks resting near the shattered plane
        for (const b of polarityBlocks) {
          if (b.pairedWith !== null || draggedBlock === b) continue;
          if (Math.abs(b.x - px) < p.w * 0.65 && Math.abs(b.y - py) < 52) {
            b.vx += (b.x < px ? -1 : 1) * 140;
            b.vy -= 90;
          }
        }
      }
    }
  }

  function updateMovingObstacles(dt, nowSec) {
    if (movingObstacles.length === 0) return;

    for (const o of movingObstacles) {
      o.y = o.baseY + Math.sin(nowSec * o.spd + o.phase) * o.amp;
      const rx = o.xFrac * width - o.w * 0.5;
      const ry = o.y - o.h * 0.5;

      // Collide with player
      if (resolveCircleRect(player, rx, ry, o.w, o.h, 0.25)) {
        player.hitGlow = 1;
      }

      // Collide with unlocked polarity blocks
      for (const b of polarityBlocks) {
        if (b.pairedWith !== null || draggedBlock === b) continue;
        const bp = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: BLOCK_SIZE * 0.5 };
        if (resolveCircleRect(bp, rx, ry, o.w, o.h, 0.3)) {
          b.x = bp.x;
          b.y = bp.y;
          b.vx = bp.vx;
          b.vy = bp.vy;
        }
      }
    }

    // Periodic fair pressure surge in Levels 2 & 3
    surgeTimer -= dt;
    if (surgeTimer <= 0) {
      surgeTimer = selectedLevel === 1 ? 8.5 : 5.5;
      const dir = Math.random() > 0.5 ? 1 : -1;
      manometer.targetOffset = clamp(manometer.targetOffset + dir * 0.14, -0.4, 0.4);
      spawnText("PRESSURE SURGE!", width * 0.5, height * 0.22, "#ffb347", 18);
      playTone(220, 140, 0.18, "sawtooth", 0.08);
    }
  }

  function update(dt, nowSec) {
    updateManometer(dt);
    if (mode === "playing") {
      elapsedTime += dt;
      updatePlayer(dt);
      updateCleavagePlanes(dt);
      updateMovingObstacles(dt, nowSec);
      updatePolarityBlocks(dt);
      updatePressureTanks(dt);
      updateHUD();
      pressure += direction * speed * dt;
      if (pressure >= 1) {
        pressure = 1;
        const cx = width / 2;
        const cy = height / 2 + 16;
        const radius = Math.min(width, height) * 0.34;
        const a = valueToAngle(1);
        triggerDamage(cx + Math.cos(a) * radius * 0.85, cy + Math.sin(a) * radius * 0.85, "BLOWOUT!");
      } else if (pressure <= 0) {
        pressure = 0;
        direction = 1;
      }
    } else {
      pressure = 0.5 + Math.sin(nowSec * 1.1) * 0.3;
    }

    shake = Math.max(0, shake - dt * 36);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.1);
    pulse = Math.max(0, pulse - dt * 3.5);

    for (const e of ambientEmbers) {
      e.y -= e.vy * dt;
      e.x += (e.vx + Math.sin(nowSec * 1.8 + e.driftPhase) * 10) * dt;
      if (e.y < -12) {
        e.y = height + 12;
        e.x = Math.random() * width;
      }
      if (e.x < -12) e.x = width + 12;
      if (e.x > width + 12) e.x = -12;
    }

    for (const s of steamPuffs) {
      s.life += dt * 0.35;
      s.y -= s.vy * dt;
      s.x += s.vx * dt;
      if (s.life >= 1) {
        s.life = 0;
        const leftSide = s.side === 0;
        s.x = leftSide ? width * 0.08 + Math.random() * 40 : width * 0.92 - Math.random() * 40;
        s.y = height * (0.34 + Math.random() * 0.3);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const t = floatingTexts[i];
      t.y += t.vy * dt;
      t.vy *= 0.95;
      t.life -= dt;
      if (t.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  function renderVolcanicBackground(nowSec) {
    // 1. Deep volcanic cavern / night sky gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, "#040407");
    bgGrad.addColorStop(0.45, "#0d080c");
    bgGrad.addColorStop(0.78, "#220c08");
    bgGrad.addColorStop(1, "#3d1206");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Overhead subtle atmospheric light shaft
    const shaftGrad = ctx.createRadialGradient(width * 0.5, -height * 0.1, 10, width * 0.5, height * 0.25, Math.max(width, height) * 0.55);
    shaftGrad.addColorStop(0, "rgba(110, 165, 220, 0.09)");
    shaftGrad.addColorStop(0.5, "rgba(255, 130, 50, 0.05)");
    shaftGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(0, 0, width, height);

    // 3. Pulsing magma glow from beneath
    const lavaPulse = 0.8 + Math.sin(nowSec * 1.45) * 0.2;
    const lavaGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 1.04,
      width * 0.04,
      width * 0.5,
      height * 0.94,
      Math.max(width, height) * 0.65
    );
    lavaGrad.addColorStop(0, `rgba(255, 92, 12, ${0.46 * lavaPulse})`);
    lavaGrad.addColorStop(0.42, `rgba(180, 32, 6, ${0.24 * lavaPulse})`);
    lavaGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(0, 0, width, height);

    // 4. Layered obsidian quarry ridges with warm rim light
    for (const rock of quarryRocks) {
      ctx.beginPath();
      rock.pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = rock.layer === 0 ? "#120c10" : "#090608";
      ctx.fill();

      // Subtle glowing lava rim on top edge of ridge
      ctx.beginPath();
      for (let i = 1; i < rock.pts.length - 1; i++) {
        const p = rock.pts[i];
        if (i === 1) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = rock.layer === 0 ? "rgba(255, 110, 32, 0.22)" : "rgba(255, 150, 55, 0.34)";
      ctx.lineWidth = rock.layer === 0 ? 1.5 : 2;
      ctx.stroke();
    }

    // 5. Industrial riveted pipes & valves along quarry walls
    ctx.save();
    for (const pipe of pipes) {
      const isLeft = pipe.side === "left";
      const xStart = isLeft ? -10 : width + 10;
      const xEnd = isLeft ? pipe.len : width - pipe.len;
      const y = pipe.y;
      const h = pipe.r * 2;

      // Pipe body metallic gradient
      const pGrad = ctx.createLinearGradient(0, y - pipe.r, 0, y + pipe.r);
      pGrad.addColorStop(0, "#3b3538");
      pGrad.addColorStop(0.35, "#231e22");
      pGrad.addColorStop(0.8, "#0f0c0e");
      pGrad.addColorStop(1, "#4a2414"); // magma bounce light underneath
      ctx.fillStyle = pGrad;
      ctx.fillRect(Math.min(xStart, xEnd), y - pipe.r, Math.abs(xEnd - xStart), h);

      // Pipe flange / collar at tip
      const flangeX = isLeft ? xEnd - 10 : xEnd - 4;
      ctx.fillStyle = "#2b2529";
      ctx.strokeStyle = "rgba(255, 160, 75, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(flangeX, y - pipe.r - 5, 14, h + 10);
      ctx.strokeRect(flangeX, y - pipe.r - 5, 14, h + 10);

      // Glowing pressure indicator lamp on pipe
      const lampX = isLeft ? xEnd - 34 : xEnd + 34;
      const blink = 0.5 + 0.5 * Math.sin(nowSec * 3.2 + y);
      ctx.beginPath();
      ctx.arc(lampX, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 175, 65, ${0.45 + blink * 0.55})`;
      ctx.fill();
    }
    ctx.restore();

    // 6. Subtle rising steam puffs from pipes
    for (const s of steamPuffs) {
      const fade = Math.sin(s.life * Math.PI) * 0.12;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.7 + s.life * 0.8), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(220, 200, 190, ${fade})`;
      ctx.fill();
    }

    // 7. Faceted obsidian glass crystal structures
    for (const shard of glassShards) {
      ctx.save();
      ctx.translate(shard.x, shard.y);
      ctx.rotate(shard.tilt);

      const hw = shard.w * 0.5;
      const h = shard.h;

      // Left dark glass facet
      const leftGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
      leftGrad.addColorStop(0, `hsla(${shard.hue}, 65%, 52%, 0.42)`);
      leftGrad.addColorStop(0.55, "rgba(18, 22, 32, 0.78)");
      leftGrad.addColorStop(1, "rgba(48, 16, 10, 0.82)");
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(-hw, -h * 0.22);
      ctx.lineTo(-hw * 0.72, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = leftGrad;
      ctx.fill();

      // Right glossy obsidian facet
      const rightGrad = ctx.createLinearGradient(0, -h, hw, 0);
      rightGrad.addColorStop(0, `hsla(${shard.hue}, 75%, 68%, 0.34)`);
      rightGrad.addColorStop(0.45, "rgba(10, 12, 18, 0.88)");
      rightGrad.addColorStop(1, "rgba(255, 110, 32, 0.32)");
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(hw, -h * 0.28);
      ctx.lineTo(hw * 0.75, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = rightGrad;
      ctx.fill();

      // Crisp crystalline rim highlight
      ctx.beginPath();
      ctx.moveTo(-hw, -h * 0.22);
      ctx.lineTo(0, -h);
      ctx.lineTo(hw, -h * 0.28);
      ctx.strokeStyle = `hsla(${shard.hue}, 85%, 72%, 0.45)`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
    }

    // 8. Glowing lava river at bottom of quarry
    const riverY = height * 0.915;
    const riverGrad = ctx.createLinearGradient(0, riverY, 0, height);
    riverGrad.addColorStop(0, "rgba(255, 130, 20, 0.35)");
    riverGrad.addColorStop(0.4, "rgba(255, 72, 8, 0.65)");
    riverGrad.addColorStop(1, "rgba(255, 200, 65, 0.85)");
    ctx.fillStyle = riverGrad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 40; x += 40) {
      const wave = Math.sin(x * 0.015 + nowSec * 1.8) * 5;
      ctx.lineTo(x, riverY + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // 9. Glowing magma fissures
    ctx.save();
    for (const crack of lavaCracks) {
      const glow = 0.35 + (Math.sin(nowSec * 2 + crack.phase) * 0.5 + 0.5) * 0.55;
      ctx.beginPath();
      crack.pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = `rgba(255, 88, 12, ${0.3 * glow})`;
      ctx.lineWidth = crack.width * 3.0;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 198, 92, ${0.65 * glow})`;
      ctx.lineWidth = crack.width * 0.7;
      ctx.stroke();
    }
    ctx.restore();

    // 10. Rising volcanic embers
    for (const e of ambientEmbers) {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${e.hue}, 100%, 62%, ${e.alpha})`;
      ctx.fill();
    }
  }

  function renderDial() {
    const cx = width / 2;
    const cy = height / 2 + 16;
    const radius = Math.min(width, height) * 0.34;
    const ringWidth = Math.max(18, radius * 0.11);
    const isPlaying = mode === "playing";

    ctx.save();
    if (!isPlaying) ctx.globalAlpha = 0.42;

    // Outer bezel glow
    const dangerFactor = isPlaying ? clamp((pressure - 0.78) / 0.22, 0, 1) : 0;
    const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.75, cx, cy, radius * 1.28);
    glowGrad.addColorStop(
      0,
      dangerFactor > 0.2
        ? `rgba(255, 59, 92, ${0.14 + dangerFactor * 0.24})`
        : `rgba(255, 125, 25, ${0.12 + pulse * 0.18})`
    );
    glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2);
    ctx.fill();

    // Obsidian face
    const faceGrad = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.25, radius * 0.05, cx, cy, radius * 1.06);
    faceGrad.addColorStop(0, "#231919");
    faceGrad.addColorStop(0.65, "#100b0c");
    faceGrad.addColorStop(1, "#050405");
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.06, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 165, 70, 0.22)";
    ctx.stroke();

    // Track groove
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, START_ANGLE, END_ANGLE);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.stroke();

    // Redline arc
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, valueToAngle(0.88), END_ANGLE);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(255, 59, 92, 0.4)";
    ctx.stroke();

    // Target vent zone
    const zStart = valueToAngle(zoneCenter - zoneWidth * 0.5);
    const zEnd = valueToAngle(zoneCenter + zoneWidth * 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, zStart, zEnd);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(255, 159, 46, 0.92)";
    ctx.shadowColor = "#ff7b00";
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.restore();

    // Perfect inner core
    const pStart = valueToAngle(zoneCenter - zoneWidth * 0.17);
    const pEnd = valueToAngle(zoneCenter + zoneWidth * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, pStart, pEnd);
    ctx.lineWidth = ringWidth * 0.45;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#fff1c2";
    ctx.stroke();

    // Ticks
    const tickCount = 24;
    for (let i = 0; i <= tickCount; i++) {
      const f = i / tickCount;
      const a = valueToAngle(f);
      const isMajor = i % 4 === 0;
      const rInner = radius * (isMajor ? 0.68 : 0.73);
      const rOuter = radius * 0.78;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
      ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
      ctx.lineWidth = isMajor ? 2.5 : 1.25;
      ctx.strokeStyle = f >= 0.88 ? "rgba(255, 75, 104, 0.85)" : isMajor ? "rgba(255, 225, 185, 0.6)" : "rgba(255, 200, 150, 0.22)";
      ctx.stroke();
    }

    // Center pressure readout
    if (isPlaying) {
      const pct = Math.round(pressure * 100);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 ${Math.max(26, radius * 0.26)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = dangerFactor > 0.35 ? "#ff5c77" : "#fff3e0";
      ctx.fillText(`${pct}%`, cx, cy + radius * 0.36);

      ctx.font = `700 ${Math.max(10, radius * 0.068)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = "rgba(210, 180, 155, 0.75)";
      ctx.fillText("PSI PRESSURE", cx, cy + radius * 0.51);
    }

    // Needle
    const needleAngle = valueToAngle(pressure);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);
    ctx.shadowColor = dangerFactor > 0.35 ? "#ff3b5c" : "#ff9f2e";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.14, 0);
    ctx.lineTo(radius * 0.86, -2.5);
    ctx.lineTo(radius * 0.86, 2.5);
    ctx.closePath();
    ctx.fillStyle = dangerFactor > 0.35 ? "#ff5c77" : "#ffd166";
    ctx.fill();

    ctx.shadowBlur = 0;
    const hubR = Math.max(12, radius * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, hubR, 0, Math.PI * 2);
    const hubGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, hubR);
    hubGrad.addColorStop(0, "#ffe599");
    hubGrad.addColorStop(0.55, "#c45b10");
    hubGrad.addColorStop(1, "#2a1208");
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function renderPlayer() {
    if (mode !== "playing") return;

    const moving = Math.hypot(player.vx, player.vy) > 15;
    const bob = moving ? Math.sin(player.walkPhase) * 3 : Math.sin(performance.now() * 0.004) * 1.2;
    const tilt = clamp(player.vx / player.maxSpeed, -1, 1) * 0.14;

    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.rotate(tilt);

    // Ground/ambient shadow glow
    ctx.beginPath();
    ctx.arc(0, player.r * 0.85, player.r * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fill();

    // Flip horizontally based on facing direction
    ctx.scale(player.facing, 1);

    // Brass/obsidian pressure tank backpack
    ctx.fillStyle = "#4d2f18";
    ctx.strokeStyle = "rgba(255, 195, 95, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-17, -10, 9, 20, 4);
    ctx.fill();
    ctx.stroke();

    // Backpack tiny pressure indicator light
    ctx.beginPath();
    ctx.arc(-12.5, -4, 2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();

    // Armored obsidian suit torso
    const bodyGrad = ctx.createLinearGradient(-10, -14, 12, 16);
    bodyGrad.addColorStop(0, "#2f3342");
    bodyGrad.addColorStop(0.55, "#151720");
    bodyGrad.addColorStop(1, "#0a0a0f");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = player.hitGlow > 0.1 ? `rgba(255, 209, 102, ${0.6 + player.hitGlow * 0.4})` : "rgba(255, 145, 50, 0.48)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -12, 20, 26, 8);
    ctx.fill();
    ctx.stroke();

    // Helmet dome
    ctx.beginPath();
    ctx.arc(0, -12, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#1b1d28";
    ctx.fill();
    ctx.stroke();

    // Glowing molten amber visor
    ctx.save();
    ctx.shadowColor = "#ff9f2e";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.roundRect(1, -16, 10, 7, 3);
    ctx.fill();
    ctx.restore();

    // Articulated boots
    const stride = moving ? Math.sin(player.walkPhase) * 5 : 0;
    ctx.fillStyle = "#2b1d17";
    ctx.fillRect(-7 + stride, 13, 6, 5);
    ctx.fillRect(1 - stride, 13, 6, 5);

    ctx.restore();
  }

  function renderManometer() {
    const g = getManometerGeom();
    const isPlaying = mode === "playing";
    const leftLevel = clamp(0.5 - manometer.offset, 0.08, 0.92);
    const rightLevel = clamp(0.5 + manometer.offset, 0.08, 0.92);
    const leftPSI = Math.round(leftLevel * 100);
    const rightPSI = Math.round(rightLevel * 100);
    const deltaPSI = rightPSI - leftPSI;

    const leftSurfY = g.botY - leftLevel * g.colH;
    const rightSurfY = g.botY - rightLevel * g.colH;

    ctx.save();
    if (!isPlaying) ctx.globalAlpha = 0.55;

    // Soft glass backdrop glow
    const glow = ctx.createRadialGradient(g.cx, g.cy, g.tubeW, g.cx, g.cy, g.bendR * 1.9);
    glow.addColorStop(0, "rgba(56, 189, 248, 0.14)");
    glow.addColorStop(0.55, "rgba(255, 140, 40, 0.1)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, g.bendR * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Helper to trace the U-tube centerline
    const traceUTube = () => {
      ctx.beginPath();
      ctx.moveTo(g.leftX, g.topY);
      ctx.lineTo(g.leftX, g.botY);
      ctx.arc(g.cx, g.botY, g.bendR, Math.PI, 0, true);
      ctx.lineTo(g.rightX, g.topY);
    };

    // 1. Outer obsidian mounting frame behind glass
    ctx.save();
    traceUTube();
    ctx.strokeStyle = "rgba(8, 10, 16, 0.85)";
    ctx.lineWidth = g.tubeW + 12;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();

    // 2. Transparent glass cavity
    ctx.save();
    traceUTube();
    ctx.strokeStyle = "rgba(180, 225, 255, 0.11)";
    ctx.lineWidth = g.tubeW;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();

    // 3. Liquid columns inside clipped U-tube path
    ctx.save();
    traceUTube();
    ctx.lineWidth = g.tubeW - 6;
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0, 0, 0, 0)";
    ctx.stroke();

    // Bottom curved liquid bridge
    const bendGrad = ctx.createLinearGradient(g.leftX, g.botY, g.rightX, g.botY + g.bendR);
    bendGrad.addColorStop(0, "#38bdf8");
    bendGrad.addColorStop(0.5, "#f59e0b");
    bendGrad.addColorStop(1, "#ff5a1f");
    ctx.beginPath();
    ctx.arc(g.cx, g.botY, g.bendR, Math.PI, 0, true);
    ctx.strokeStyle = bendGrad;
    ctx.lineWidth = g.tubeW - 8;
    ctx.lineCap = "round";
    ctx.stroke();

    // Left liquid column (cool cyan vitric fluid)
    const lGrad = ctx.createLinearGradient(g.leftX - g.tubeW * 0.5, 0, g.leftX + g.tubeW * 0.5, 0);
    lGrad.addColorStop(0, "rgba(14, 165, 233, 0.72)");
    lGrad.addColorStop(0.35, "rgba(125, 211, 252, 0.92)");
    lGrad.addColorStop(1, "rgba(2, 132, 199, 0.75)");
    ctx.fillStyle = lGrad;
    ctx.fillRect(g.leftX - (g.tubeW - 8) * 0.5, leftSurfY, g.tubeW - 8, g.botY - leftSurfY + 2);

    // Right liquid column (molten amber fluid)
    const rGrad = ctx.createLinearGradient(g.rightX - g.tubeW * 0.5, 0, g.rightX + g.tubeW * 0.5, 0);
    rGrad.addColorStop(0, "rgba(234, 88, 12, 0.78)");
    rGrad.addColorStop(0.35, "rgba(255, 209, 102, 0.95)");
    rGrad.addColorStop(1, "rgba(194, 65, 12, 0.78)");
    ctx.fillStyle = rGrad;
    ctx.fillRect(g.rightX - (g.tubeW - 8) * 0.5, rightSurfY, g.tubeW - 8, g.botY - rightSurfY + 2);

    // Meniscus bright rims at both liquid surfaces
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(g.leftX - (g.tubeW - 10) * 0.5, leftSurfY - 2, g.tubeW - 10, 4);
    ctx.fillStyle = "#fff1c2";
    ctx.fillRect(g.rightX - (g.tubeW - 10) * 0.5, rightSurfY - 2, g.tubeW - 10, 4);

    // Rising bubbles inside columns
    for (const b of manometer.bubbles) {
      const isLeft = b.side === "left";
      const bx = (isLeft ? g.leftX : g.rightX) + b.xOff * (g.tubeW * 0.42);
      const surfY = isLeft ? leftSurfY : rightSurfY;
      const by = g.botY - b.t * Math.max(8, g.botY - surfY);
      if (by > surfY + 3) {
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = isLeft ? "rgba(224, 242, 254, 0.55)" : "rgba(255, 241, 194, 0.6)";
        ctx.fill();
      }
    }
    ctx.restore();

    // 4. Vitric-edge glass highlight outline
    ctx.save();
    traceUTube();
    ctx.strokeStyle = "rgba(220, 245, 255, 0.45)";
    ctx.lineWidth = g.tubeW + 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    // Inner clear core stroke to create hollow glass edge look
    traceUTube();
    ctx.strokeStyle = "rgba(10, 14, 22, 0.2)";
    ctx.lineWidth = g.tubeW - 4;
    ctx.stroke();
    ctx.restore();

    // 5. Brass top collars
    const drawCollar = (x) => {
      const cg = ctx.createLinearGradient(x - g.tubeW * 0.6, 0, x + g.tubeW * 0.6, 0);
      cg.addColorStop(0, "#7c4a1d");
      cg.addColorStop(0.5, "#ffd166");
      cg.addColorStop(1, "#5c3310");
      ctx.fillStyle = cg;
      ctx.strokeStyle = "rgba(255, 235, 195, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x - g.tubeW * 0.62, g.topY - 12, g.tubeW * 1.24, 16, 4);
      ctx.fill();
      ctx.stroke();
    };
    drawCollar(g.leftX);
    drawCollar(g.rightX);

    // 6. Scale tick marks on both arms
    ctx.strokeStyle = "rgba(255, 240, 220, 0.42)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      const y = g.botY - (i / 10) * g.colH;
      const tickLen = i % 5 === 0 ? 12 : 6;
      // Left arm ticks
      ctx.beginPath();
      ctx.moveTo(g.leftX - g.tubeW * 0.62 - tickLen, y);
      ctx.lineTo(g.leftX - g.tubeW * 0.62 - 2, y);
      ctx.stroke();
      // Right arm ticks
      ctx.beginPath();
      ctx.moveTo(g.rightX + g.tubeW * 0.62 + 2, y);
      ctx.lineTo(g.rightX + g.tubeW * 0.62 + tickLen, y);
      ctx.stroke();
    }

    // 7. Pressure level readouts & LOW / NORMAL / DANGER indicators on both sides
    if (isPlaying) {
      const getStatus = (psi) => {
        if (psi < 30) return { label: "LOW", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.18)" };
        if (psi > 72) return { label: "DANGER", color: "#ff5c77", bg: "rgba(255, 59, 92, 0.24)" };
        return { label: "NORMAL", color: "#4ade80", bg: "rgba(74, 222, 128, 0.18)" };
      };

      const eqY = g.botY - 0.5 * g.colH;
      // Dashed 50 PSI equilibrium target line
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = manometer.balanced ? "rgba(74, 222, 128, 0.85)" : "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = manometer.balanced ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(g.leftX - g.tubeW * 0.65, eqY);
      ctx.lineTo(g.rightX + g.tubeW * 0.65, eqY);
      ctx.stroke();
      ctx.restore();

      const drawStatusPill = (x, y, status) => {
        ctx.save();
        ctx.fillStyle = status.bg;
        ctx.strokeStyle = status.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(x - 34, y - 9, 68, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = status.color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(status.label, x, y + 0.5);
        ctx.restore();
      };

      const leftStatus = getStatus(leftPSI);
      const rightStatus = getStatus(rightPSI);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Left readout + indicator
      ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = leftStatus.color;
      ctx.fillText(`${leftPSI} PSI`, g.leftX, g.topY - 30);
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
      ctx.fillText("LEFT [Q]", g.leftX, g.topY - 46);
      drawStatusPill(g.leftX, g.topY - 64, leftStatus);

      // Right readout + indicator
      ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = rightStatus.color;
      ctx.fillText(`${rightPSI} PSI`, g.rightX, g.topY - 30);
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(255, 224, 150, 0.75)";
      ctx.fillText("RIGHT [E]", g.rightX, g.topY - 46);
      drawStatusPill(g.rightX, g.topY - 64, rightStatus);

      // Equalization progress ring & differential readout in center
      if (manometer.balanced || manometer.balanceProgress > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(g.cx, g.cy - 10, 24, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(74, 222, 128, 0.2)";
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(
          g.cx,
          g.cy - 10,
          24,
          -Math.PI / 2,
          -Math.PI / 2 + manometer.balanceProgress * Math.PI * 2
        );
        ctx.strokeStyle = "#4ade80";
        ctx.shadowColor = "#4ade80";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#86efac";
        ctx.fillText("HOLD", g.cx, g.cy - 10);
        ctx.restore();
      }

      ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = manometer.balanced ? "#4ade80" : Math.abs(deltaPSI) > 40 ? "#ff5c77" : "#fde68a";
      ctx.fillText(
        manometer.balanced ? "BALANCED!" : `ΔP ${deltaPSI > 0 ? "+" : ""}${deltaPSI}`,
        g.cx,
        g.botY + g.bendR * 0.2
      );
      ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(220, 205, 190, 0.65)";
      ctx.fillText("DRAG TUBE OR Q / E", g.cx, g.botY + g.bendR * 0.42);

      const bridgeCount = getActiveBridgeCount();
      ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = bridgeCount > 0 ? "#86efac" : "rgba(255, 209, 102, 0.72)";
      ctx.fillText(
        `STABLE BRIDGES: ${bridgeCount} / 2`,
        g.cx,
        g.botY + g.bendR * 0.62
      );
    }

    ctx.restore();
  }

  function renderPolarityBlocks() {
    if (mode !== "playing") return;

    // Draw glowing magnetic link arcs between attracting or paired blocks
    for (let i = 0; i < polarityBlocks.length; i++) {
      const a = polarityBlocks[i];
      for (let j = i + 1; j < polarityBlocks.length; j++) {
        const b = polarityBlocks[j];
        if (a.polarity === b.polarity) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const isPaired = a.pairedWith === b.id;
        if (isPaired || (a.pairedWith === null && b.pairedWith === null && dist < 175)) {
          ctx.save();
          if (isPaired) {
            const mx = (a.x + b.x) * 0.5;
            const my = (a.y + b.y) * 0.5;
            const g = getManometerGeom();

            // Stabilizing conduit beam connecting the locked bridge to the manometer
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(g.cx, g.cy);
            ctx.setLineDash([8, 6]);
            ctx.strokeStyle = "rgba(74, 222, 128, 0.45)";
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.setLineDash([]);

            // Solid locked bridge girder between paired blocks
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = "#166534";
            ctx.lineWidth = 14;
            ctx.lineCap = "round";
            ctx.stroke();

            ctx.strokeStyle = "#4ade80";
            ctx.lineWidth = 5;
            ctx.shadowColor = "#4ade80";
            ctx.shadowBlur = 16;
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
            ctx.fillStyle = "#dcfce7";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("BRIDGE LOCKED", mx, my - 32);
          } else {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(216, 180, 254, ${0.25 + (1 - dist / 175) * 0.6})`;
            ctx.lineWidth = 2.5;
            ctx.shadowColor = "#c084fc";
            ctx.shadowBlur = 14;
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    const half = BLOCK_SIZE * 0.5;
    for (const b of polarityBlocks) {
      const isPos = b.polarity > 0;
      const baseColor = isPos ? "#ffb347" : "#38bdf8";
      const darkColor = isPos ? "#7c2d12" : "#0c4a6e";
      const symbol = isPos ? "+" : "−";

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.shadowColor = b.pairedWith !== null ? "#4ade80" : baseColor;
      ctx.shadowBlur = b.pairedWith !== null ? 18 : 10 + b.glow * 16;

      // Block body
      const grad = ctx.createLinearGradient(-half, -half, half, half);
      grad.addColorStop(0, baseColor);
      grad.addColorStop(1, darkColor);
      ctx.fillStyle = grad;
      ctx.strokeStyle = b.pairedWith !== null ? "#86efac" : isPos ? "#fff1c2" : "#e0f2fe";
      ctx.lineWidth = draggedBlock === b ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(-half, -half, BLOCK_SIZE, BLOCK_SIZE, 10);
      ctx.fill();
      ctx.stroke();

      // Polarity symbol
      ctx.shadowBlur = 0;
      ctx.font = "900 28px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#0a0a0f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(symbol, 0, 1);

      ctx.restore();
    }
  }

  function renderPressureTanks() {
    if (mode !== "playing" || pressureTanks.length < 2) return;
    const g = getManometerGeom();

    const getTankColor = (psi) => {
      if (psi < 30) return "#38bdf8";
      if (psi > 72) return "#ff5c77";
      return "#4ade80";
    };

    // Draw connecting manifold pipes from tanks to manometer
    ctx.save();
    ctx.strokeStyle = "rgba(95, 78, 68, 0.85)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const ax = pressureTanks[0].xFrac * width;
    const ay = pressureTanks[0].yFrac * height;
    const bx = pressureTanks[1].xFrac * width;
    const by = pressureTanks[1].yFrac * height;

    // Tank A -> Left manometer arm
    ctx.beginPath();
    ctx.moveTo(ax + pressureTanks[0].w * 0.5, ay);
    ctx.lineTo(g.leftX, g.topY + 24);
    ctx.stroke();

    // Tank B -> Right manometer arm
    ctx.beginPath();
    ctx.moveTo(bx - pressureTanks[1].w * 0.5, by);
    ctx.lineTo(g.rightX, g.topY + 24);
    ctx.stroke();

    // Core tank -> Both arms (Levels 2 & 3)
    if (pressureTanks[2]) {
      const cx = pressureTanks[2].xFrac * width;
      const cy = pressureTanks[2].yFrac * height;
      ctx.beginPath();
      ctx.moveTo(cx - 40, cy + pressureTanks[2].h * 0.5);
      ctx.lineTo(g.leftX, g.topY - 4);
      ctx.moveTo(cx + 40, cy + pressureTanks[2].h * 0.5);
      ctx.lineTo(g.rightX, g.topY - 4);
      ctx.stroke();
    }

    // Reserve tank -> Cross-manifold back to both flank tanks (Levels 2 & 3)
    if (pressureTanks[3]) {
      const dx = pressureTanks[3].xFrac * width;
      const dy = pressureTanks[3].yFrac * height;
      ctx.beginPath();
      ctx.moveTo(dx - 46, dy);
      ctx.lineTo(ax, ay + pressureTanks[0].h * 0.5);
      ctx.moveTo(dx + 46, dy);
      ctx.lineTo(bx, by + pressureTanks[1].h * 0.5);
      ctx.stroke();

      // Secondary auxiliary manometer gauge node (NODE β) on right flank
      const auxX = g.rightX + g.tubeW * 1.9;
      const auxY = g.topY + 26;
      const auxPsi = Math.round(pressureTanks[2] ? pressureTanks[2].pressure : 50);
      ctx.save();
      ctx.beginPath();
      ctx.arc(auxX, auxY, 22, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(12, 16, 24, 0.9)";
      ctx.strokeStyle = auxPsi > 72 ? "#ff5c77" : "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();
      ctx.font = "800 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#e0f2fe";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${auxPsi}`, auxX, auxY - 3);
      ctx.font = "700 7px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(186, 230, 253, 0.75)";
      ctx.fillText("NODE β", auxX, auxY + 8);
      ctx.restore();
    }
    ctx.restore();

    // Render each tank body and its overhead pressure meter
    for (const t of pressureTanks) {
      const tx = t.xFrac * width;
      const ty = t.yFrac * height;
      const hw = t.w * 0.5;
      const hh = t.h * 0.5;
      const psi = Math.round(t.pressure);
      const col = getTankColor(psi);
      const frac = clamp(t.pressure / 100, 0.05, 1);

      ctx.save();
      ctx.translate(tx, ty);

      // Tank obsidian metallic shell
      const shell = ctx.createLinearGradient(-hw, -hh, hw, hh);
      shell.addColorStop(0, "#2a2529");
      shell.addColorStop(0.5, "#141216");
      shell.addColorStop(1, "#0b090c");
      ctx.fillStyle = shell;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, t.w, t.h, 14);
      ctx.fill();
      ctx.stroke();

      // Internal glowing liquid window
      const pad = 8;
      const iw = t.w - pad * 2;
      const ih = t.h - pad * 2;
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.beginPath();
      ctx.roundRect(-iw * 0.5, -ih * 0.5, iw, ih, 8);
      ctx.fill();

      const fillH = ih * frac;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.roundRect(-iw * 0.5, ih * 0.5 - fillH, iw, fillH, 6);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Center tank ID label
      ctx.font = "800 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#fff8ee";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.label, 0, 0);

      // Overhead pressure meter bar & readout
      const mw = Math.max(66, t.w);
      const my = -hh - 20;
      ctx.fillStyle = "rgba(10, 12, 18, 0.85)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-mw * 0.5, my, mw, 9, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(-mw * 0.5 + 1.5, my + 1.5, (mw - 3) * frac, 6, 3);
      ctx.fill();

      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = col;
      ctx.fillText(`${psi} PSI`, 0, my - 10);

      ctx.restore();
    }
  }

  function renderLevel1Guide() {
    if (mode !== "playing" || selectedLevel !== 0) return;

    // Update interactive completion flags automatically
    if (Math.hypot(player.vx, player.vy) > 40) tutorial.moved = true;
    if (manometer.dragging || keys.tiltLeft || keys.tiltRight) tutorial.adjustedTube = true;
    if (manometer.balanced) tutorial.balanced = true;
    if (draggedBlock) tutorial.touchedBlock = true;
    if (getActiveBridgeCount() > 0) tutorial.builtBridge = true;

    const pulseRing = 0.65 + 0.35 * Math.sin(performance.now() * 0.008);
    const drawHighlight = (x, y, r, color = "#ffd166") => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r + pulseRing * 8, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45 + pulseRing * 0.45;
      ctx.lineWidth = 3;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.restore();
    };

    const g = getManometerGeom();
    let msg = "";
    let stepNum = 0;

    if (!tutorial.moved) {
      stepNum = 1;
      msg = "1/5 MOVE: Use WASD or Arrow Keys to move your operator";
      drawHighlight(player.x, player.y, player.r + 8, "#ffd166");
    } else if (!tutorial.adjustedTube) {
      stepNum = 2;
      msg = "2/5 MANOMETER: Drag either U-tube arm or hold Q / E";
      drawHighlight(g.leftX, g.topY + g.colH * 0.4, g.tubeW * 0.9, "#38bdf8");
      drawHighlight(g.rightX, g.topY + g.colH * 0.4, g.tubeW * 0.9, "#ffb347");
    } else if (!tutorial.balanced) {
      stepNum = 3;
      msg = "3/5 BALANCE: Match both columns near 50 / 50 PSI";
      drawHighlight(g.cx, g.botY - g.colH * 0.5, 42, "#4ade80");
    } else if (!tutorial.touchedBlock) {
      stepNum = 4;
      msg = "4/5 POLARITY: Click & drag a + or − block";
      for (const b of polarityBlocks) {
        drawHighlight(b.x, b.y, BLOCK_SIZE * 0.72, b.polarity > 0 ? "#ffb347" : "#38bdf8");
      }
    } else if (!tutorial.builtBridge) {
      stepNum = 5;
      msg = "5/5 BRIDGE: Bring + and − blocks together to lock a bridge";
      if (polarityBlocks.length >= 2) {
        const a = polarityBlocks[0];
        const b = polarityBlocks[1];
        drawHighlight(a.x, a.y, BLOCK_SIZE * 0.72, "#ffb347");
        drawHighlight(b.x, b.y, BLOCK_SIZE * 0.72, "#38bdf8");
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = "rgba(134, 239, 172, 0.75)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      msg = "TUTORIAL COMPLETE! Keep pressure balanced & stabilize the quarry";
    }

    ctx.save();
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    const padX = 22;
    const tw = ctx.measureText(msg).width;
    const bw = tw + padX * 2;
    const bx = width * 0.5 - bw * 0.5;
    const by = height - 48;

    ctx.fillStyle = "rgba(12, 10, 14, 0.86)";
    ctx.strokeStyle = stepNum === 0 ? "rgba(74, 222, 128, 0.8)" : "rgba(255, 195, 95, 0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 32, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = stepNum === 0 ? "#86efac" : "#ffe599";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(msg, width * 0.5, by + 16.5);
    ctx.restore();
  }

  function renderCleavagePlanes() {
    if (mode !== "playing" || cleavagePlanes.length === 0) return;

    for (const p of cleavagePlanes) {
      if (p.broken) continue;
      const px = p.xFrac * width;
      const py = p.yFrac * height;
      const hw = p.w * 0.5;
      const hh = p.h * 0.5;
      const warn = clamp(1 - p.timer / 2.6, 0, 1); // 0 = safe, 1 = about to shatter
      const jitter = warn > 0.15 ? (Math.random() - 0.5) * warn * 5 : 0;

      ctx.save();
      ctx.translate(px + jitter, py + jitter * 0.5);

      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, warn > 0.3 ? "rgba(255, 92, 119, 0.55)" : "rgba(56, 189, 248, 0.48)");
      grad.addColorStop(1, "rgba(15, 23, 42, 0.88)");
      ctx.fillStyle = grad;
      ctx.strokeStyle = warn > 0.3 ? "#ff5c77" : "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, p.w, p.h, 6);
      ctx.fill();
      ctx.stroke();

      // Animated fracture crack lines during warning phase
      if (warn > 0.05) {
        ctx.strokeStyle = `rgba(255, 241, 194, ${0.4 + warn * 0.6})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.45, -hh);
        ctx.lineTo(-hw * 0.1, 2);
        ctx.lineTo(hw * 0.25, hh);
        ctx.moveTo(hw * 0.2, -hh);
        ctx.lineTo(-hw * 0.05, 4);
        ctx.stroke();

        ctx.font = "800 9px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#ffe599";
        ctx.textAlign = "center";
        ctx.fillText(`CRACK ${p.timer.toFixed(1)}s`, 0, -hh - 8);
      }

      ctx.restore();
    }
  }

  function renderMovingObstacles() {
    if (mode !== "playing" || movingObstacles.length === 0) return;

    for (const o of movingObstacles) {
      const ox = o.xFrac * width;
      const hw = o.w * 0.5;
      const hh = o.h * 0.5;

      ctx.save();
      ctx.translate(ox, o.y);
      ctx.shadowColor = "#ff5722";
      ctx.shadowBlur = 14;
      const g = ctx.createLinearGradient(-hw, -hh, hw, hh);
      g.addColorStop(0, "#4a1c12");
      g.addColorStop(0.5, "#ff5722");
      g.addColorStop(1, "#2a0e08");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, o.w, o.h, 8);
      ctx.fill();
      ctx.stroke();

      // Hazard stripe ticks
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255, 241, 194, 0.7)";
      ctx.fillRect(-hw + 5, -6, o.w - 10, 4);
      ctx.fillRect(-hw + 5, 4, o.w - 10, 4);
      ctx.restore();
    }
  }

  function render(nowSec) {
    ctx.save();
    renderVolcanicBackground(nowSec);

    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
    }

    renderPressureTanks();
    renderCleavagePlanes();
    renderMovingObstacles();
    renderManometer();
    renderPolarityBlocks();
    renderPlayer();
    renderLevel1Guide();

    // Particles
    for (const p of particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts
    for (const t of floatingTexts) {
      const a = clamp(t.life / t.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `800 ${t.size}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    // Flash
    if (flashAlpha > 0.005) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = flashAlpha;
      ctx.fillRect(-30, -30, width + 60, height + 60);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const nowSec = now / 1000;

    update(dt, nowSec);
    render(nowSec);
    requestAnimationFrame(loop);
  }

  // Event wiring
  window.addEventListener("resize", resize);

  playBtn.addEventListener("click", () => { playUiClick(); startGame(); });
  instructionsBtn.addEventListener("click", () => { playUiClick(); showScreen("instructions"); });
  levelSelectBtn.addEventListener("click", () => { playUiClick(); showScreen("levels"); });
  exitBtn.addEventListener("click", () => { playUiClick(); showScreen("exit"); });

  instBackBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });
  instPlayBtn.addEventListener("click", () => { playUiClick(); startGame(); });

  levelBackBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });
  levelPlayBtn.addEventListener("click", () => { playUiClick(); startGame(); });
  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      playUiClick();
      selectLevel(parseInt(card.dataset.level, 10) || 0);
    });
  });

  exitCancelBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });
  exitConfirmBtn.addEventListener("click", () => {
    playUiClick();
    window.close();
    showScreen("goodbye");
  });
  reopenMenuBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });

  hudMenuBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });
  overMenuBtn.addEventListener("click", () => { playUiClick(); showScreen("menu"); });
  restartBtn.addEventListener("click", () => { playUiClick(); startGame(); });
  if (winRestartBtn) winRestartBtn.addEventListener("click", () => { playUiClick(); startGame(); });
  if (nextLevelBtn) {
    nextLevelBtn.addEventListener("click", () => {
      playUiClick();
      const next = (selectedLevel + 1) % LEVELS.length;
      selectLevel(next);
      startGame();
    });
  }

  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
    if (ambientGain) {
      ambientGain.gain.value = muted ? 0 : 0.035;
    }
  });

  function adjustManometerFromPointer(clientX, clientY) {
    const g = getManometerGeom();
    const frac = clamp((g.botY - clientY) / g.colH, 0.08, 0.92);
    if (manometer.dragSide === "left") {
      manometer.targetOffset = clamp(0.5 - frac, -0.42, 0.42);
    } else if (manometer.dragSide === "right") {
      manometer.targetOffset = clamp(frac - 0.5, -0.42, 0.42);
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (mode !== "playing") return;

    // 1. Check polarity block drag first
    const half = BLOCK_SIZE * 0.5 + 4;
    for (let i = polarityBlocks.length - 1; i >= 0; i--) {
      const b = polarityBlocks[i];
      if (Math.abs(e.clientX - b.x) <= half && Math.abs(e.clientY - b.y) <= half) {
        draggedBlock = b;
        b.vx = 0;
        b.vy = 0;
        return;
      }
    }

    // 2. Check U-tube manometer drag
    const g = getManometerGeom();
    const hitPad = g.tubeW * 0.9;
    const inVert = e.clientY >= g.topY - 24 && e.clientY <= g.botY + 24;
    if (inVert && Math.abs(e.clientX - g.leftX) <= hitPad) {
      manometer.dragging = true;
      manometer.dragSide = "left";
      adjustManometerFromPointer(e.clientX, e.clientY);
      return;
    }
    if (inVert && Math.abs(e.clientX - g.rightX) <= hitPad) {
      manometer.dragging = true;
      manometer.dragSide = "right";
      adjustManometerFromPointer(e.clientX, e.clientY);
      return;
    }
    handleVent();
  });

  window.addEventListener("pointermove", (e) => {
    if (mode !== "playing") return;
    if (draggedBlock) {
      draggedBlock.x = clamp(e.clientX, BLOCK_SIZE * 0.5 + 10, width - BLOCK_SIZE * 0.5 - 10);
      draggedBlock.y = clamp(e.clientY, BLOCK_SIZE * 0.5 + 74, height * 0.9 - BLOCK_SIZE * 0.5);
      return;
    }
    if (!manometer.dragging) return;
    adjustManometerFromPointer(e.clientX, e.clientY);
  });

  window.addEventListener("pointerup", () => {
    draggedBlock = null;
    manometer.dragging = false;
    manometer.dragSide = null;
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") { keys.up = true; if (mode === "playing") e.preventDefault(); }
    if (e.code === "ArrowDown" || e.code === "KeyS") { keys.down = true; if (mode === "playing") e.preventDefault(); }
    if (e.code === "ArrowLeft" || e.code === "KeyA") { keys.left = true; if (mode === "playing") e.preventDefault(); }
    if (e.code === "ArrowRight" || e.code === "KeyD") { keys.right = true; if (mode === "playing") e.preventDefault(); }
    if (e.code === "KeyQ") keys.tiltLeft = true;
    if (e.code === "KeyE") keys.tiltRight = true;

    if (e.code === "Space") {
      if (mode === "playing") {
        e.preventDefault();
        handleVent();
      } else if (mode === "gameover") {
        e.preventDefault();
        startGame();
      }
    } else if (e.code === "Escape" && mode !== "menu" && mode !== "playing") {
      showScreen("menu");
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
    if (e.code === "ArrowDown" || e.code === "KeyS") keys.down = false;
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "KeyQ") keys.tiltLeft = false;
    if (e.code === "KeyE") keys.tiltRight = false;
  });

  // Boot
  resize();
  selectLevel(0);
  updateHUD();
  showScreen("menu");
  requestAnimationFrame(loop);
})();
