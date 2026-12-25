(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hud = document.getElementById("hud");
  const scoreVal = document.getElementById("scoreVal");
  const bestVal = document.getElementById("bestVal");
  const startBest = document.getElementById("startBest");
  const comboBadge = document.getElementById("comboBadge");
  const sealsContainer = document.getElementById("seals");
  const muteBtn = document.getElementById("muteBtn");

  const startOverlay = document.getElementById("startOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");

  const finalScore = document.getElementById("finalScore");
  const finalBest = document.getElementById("finalBest");
  const finalCombo = document.getElementById("finalCombo");

  const STORAGE_KEY = "obsidian_manometer_best";
  const MAX_SEALS = 3;

  // Dial sweep geometry (in radians): 135° to 405° (270° arc)
  const START_ANGLE = (135 * Math.PI) / 180;
  const END_ANGLE = (405 * Math.PI) / 180;
  const ARC_SPAN = END_ANGLE - START_ANGLE;

  // Game state
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastTime = 0;

  let mode = "menu"; // "menu" | "playing" | "gameover"
  let score = 0;
  let best = parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10) || 0;
  let combo = 0;
  let maxCombo = 1;
  let seals = MAX_SEALS;
  let muted = false;

  // Needle / pressure state (0.0 to 1.0)
  let pressure = 0.08;
  let direction = 1; // 1 = rising, -1 = falling
  let speed = 0.55; // fraction of full dial per second

  // Target zone (fraction 0.0 to 1.0)
  let zoneCenter = 0.58;
  let zoneWidth = 0.2;

  // Visual effects
  let shake = 0;
  let flashAlpha = 0;
  let flashColor = "#ffb347";
  let pulse = 0;
  let particles = [];
  let floatingTexts = [];
  let ambientEmbers = [];

  // Web Audio
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, endFreq, duration, type = "sine", volume = 0.14) {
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

  function initAmbientEmbers() {
    ambientEmbers = [];
    for (let i = 0; i < 36; i++) {
      ambientEmbers.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.2,
        vy: 12 + Math.random() * 28,
        vx: (Math.random() - 0.5) * 14,
        alpha: 0.15 + Math.random() * 0.45,
        hue: Math.random() > 0.35 ? 36 : 16,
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
    const minWidth = 0.085;
    zoneWidth = clamp(0.2 - score * 0.0022, minWidth, 0.2);
    const margin = zoneWidth * 0.5 + 0.08;
    let next = margin + Math.random() * (1 - margin * 2);
    // Avoid spawning right on top of the current needle
    if (Math.abs(next - pressure) < 0.18) {
      next = pressure > 0.5 ? margin + Math.random() * 0.25 : 0.72 + Math.random() * (1 - margin - 0.72);
    }
    zoneCenter = clamp(next, margin, 1 - margin);
  }

  function updateHUD() {
    scoreVal.textContent = score;
    bestVal.textContent = best;
    startBest.textContent = best;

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

  function startGame() {
    ensureAudio();
    mode = "playing";
    score = 0;
    combo = 0;
    maxCombo = 1;
    seals = MAX_SEALS;
    pressure = 0.12;
    direction = 1;
    speed = 0.55;
    particles = [];
    floatingTexts = [];
    shake = 0;
    flashAlpha = 0;
    randomizeZone();
    updateHUD();
    startOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
  }

  function endGame() {
    mode = "gameover";
    if (score > best) {
      best = score;
      localStorage.setItem(STORAGE_KEY, String(best));
    }
    finalScore.textContent = score;
    finalBest.textContent = best;
    finalCombo.textContent = `x${maxCombo}`;
    updateHUD();
    gameOverOverlay.classList.remove("hidden");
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

    if (dist <= halfZone) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      const isPerfect = dist <= perfectBand;
      const gained = (isPerfect ? 2 : 1) * Math.max(1, Math.min(combo, 10));
      score += gained;

      if (score > best) {
        best = score;
        localStorage.setItem(STORAGE_KEY, String(best));
      }

      // Ramp speed gently and flip direction for snappy arcade rhythm
      speed = clamp(0.55 + score * 0.0085, 0.55, 1.55);
      direction *= -1;
      pulse = isPerfect ? 1.0 : 0.65;
      shake = isPerfect ? 7 : 4;
      flashColor = isPerfect ? "#ffd166" : "#ffb347";
      flashAlpha = isPerfect ? 0.22 : 0.12;

      spawnParticles(tipX, tipY, isPerfect ? 26 : 16, isPerfect ? "#ffe599" : "#ffb347");
      spawnText(
        isPerfect ? `PERFECT +${gained}` : `VENT +${gained}`,
        tipX,
        tipY - 12,
        isPerfect ? "#ffe599" : "#ffb347",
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
      // Bounce needle safely away from redline
      pressure = clamp(pressure > 0.5 ? 0.2 : 0.35, 0.1, 0.8);
      direction = 1;
      randomizeZone();
    }
  }

  // Resize handling
  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ambientEmbers.length === 0) initAmbientEmbers();
  }

  // Update loop
  function update(dt) {
    if (mode === "playing") {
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
    } else if (mode === "menu") {
      // Gentle idle breathing needle on start screen
      pressure = 0.5 + Math.sin(performance.now() * 0.0012) * 0.28;
    }

    shake = Math.max(0, shake - dt * 36);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.1);
    pulse = Math.max(0, pulse - dt * 3.5);

    // Update ambient embers
    for (const e of ambientEmbers) {
      e.y -= e.vy * dt;
      e.x += e.vx * dt;
      if (e.y < -10) {
        e.y = height + 10;
        e.x = Math.random() * width;
      }
      if (e.x < -10) e.x = width + 10;
      if (e.x > width + 10) e.x = -10;
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const t = floatingTexts[i];
      t.y += t.vy * dt;
      t.vy *= 0.95;
      t.life -= dt;
      if (t.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  // Render loop
  function render() {
    ctx.save();

    // Background obsidian gradient
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.52,
      Math.min(width, height) * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    bgGrad.addColorStop(0, "#151925");
    bgGrad.addColorStop(0.55, "#0b0d14");
    bgGrad.addColorStop(1, "#040508");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Ambient embers
    for (const e of ambientEmbers) {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${e.hue}, 95%, 62%, ${e.alpha})`;
      ctx.fill();
    }

    // Screen shake offset
    if (shake > 0.2) {
      const sx = (Math.random() - 0.5) * shake * 2;
      const sy = (Math.random() - 0.5) * shake * 2;
      ctx.translate(sx, sy);
    }

    const cx = width / 2;
    const cy = height / 2 + 16;
    const radius = Math.min(width, height) * 0.34;
    const ringWidth = Math.max(18, radius * 0.11);

    // Outer obsidian bezel glow
    const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.75, cx, cy, radius * 1.25);
    const dangerFactor = clamp((pressure - 0.78) / 0.22, 0, 1);
    glowGrad.addColorStop(
      0,
      dangerFactor > 0.2
        ? `rgba(255, 59, 92, ${0.12 + dangerFactor * 0.22})`
        : `rgba(255, 179, 71, ${0.08 + pulse * 0.16})`
    );
    glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Obsidian dial face
    const faceGrad = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.25, radius * 0.05, cx, cy, radius * 1.06);
    faceGrad.addColorStop(0, "#1c212f");
    faceGrad.addColorStop(0.65, "#0d1017");
    faceGrad.addColorStop(1, "#05060a");
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.06, 0, Math.PI * 2);
    ctx.fill();

    // Outer metallic ring
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.stroke();

    // Inner track groove
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, START_ANGLE, END_ANGLE);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.stroke();

    // Redline warning arc (last 12%)
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, valueToAngle(0.88), END_ANGLE);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(255, 59, 92, 0.35)";
    ctx.stroke();

    // Target vent zone
    const zStart = valueToAngle(zoneCenter - zoneWidth * 0.5);
    const zEnd = valueToAngle(zoneCenter + zoneWidth * 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, zStart, zEnd);
    ctx.lineWidth = ringWidth;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(255, 179, 71, 0.88)";
    ctx.shadowColor = "#ffb347";
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.restore();

    // Perfect inner core of target zone
    const pStart = valueToAngle(zoneCenter - zoneWidth * 0.17);
    const pEnd = valueToAngle(zoneCenter + zoneWidth * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, pStart, pEnd);
    ctx.lineWidth = ringWidth * 0.45;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#fff1c2";
    ctx.stroke();

    // Dial tick marks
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
      ctx.strokeStyle = f >= 0.88 ? "rgba(255, 75, 104, 0.85)" : isMajor ? "rgba(255, 255, 255, 0.55)" : "rgba(255, 255, 255, 0.22)";
      ctx.stroke();
    }

    // Center pressure readout
    const pct = Math.round(pressure * 100);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.max(26, radius * 0.26)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = dangerFactor > 0.35 ? "#ff5c77" : "#f3f0ea";
    ctx.fillText(`${pct}%`, cx, cy + radius * 0.36);

    ctx.font = `700 ${Math.max(10, radius * 0.068)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = "rgba(180, 188, 204, 0.7)";
    ctx.fillText("PSI PRESSURE", cx, cy + radius * 0.51);

    // Needle
    const needleAngle = valueToAngle(pressure);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);

    ctx.shadowColor = dangerFactor > 0.35 ? "#ff3b5c" : "#ffd166";
    ctx.shadowBlur = 16;

    // Needle blade
    ctx.beginPath();
    ctx.moveTo(-radius * 0.14, 0);
    ctx.lineTo(radius * 0.86, -2.5);
    ctx.lineTo(radius * 0.86, 2.5);
    ctx.closePath();
    ctx.fillStyle = dangerFactor > 0.35 ? "#ff5c77" : "#ffd166";
    ctx.fill();

    // Needle hub
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(12, radius * 0.09), 0, Math.PI * 2);
    const hubGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, Math.max(12, radius * 0.09));
    hubGrad.addColorStop(0, "#ffe599");
    hubGrad.addColorStop(0.55, "#b36b19");
    hubGrad.addColorStop(1, "#2a1a0a");
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.restore();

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

    // Screen flash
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

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener("resize", resize);
  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
  });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleVent();
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      if (mode === "playing") {
        e.preventDefault();
        handleVent();
      } else if (mode === "menu" && e.code === "Space") {
        e.preventDefault();
        startGame();
      } else if (mode === "gameover" && e.code === "Space") {
        e.preventDefault();
        startGame();
      }
    }
  });

  // Boot
  resize();
  updateHUD();
  requestAnimationFrame(loop);
})();
