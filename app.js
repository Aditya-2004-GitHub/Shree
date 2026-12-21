(() => {
  // =========================================================================
  // EDIT YOUR RELATIONSHIP QUESTIONS & 3 OPTIONS HERE
  // Set `correctIndex` to 0, 1, or 2 to match the right option!
  // =========================================================================
  const GATE_STEPS = [
    {
      type: "suspense",
      badge: "A Little Secret ♥",
      title: "Wait... before you look inside",
      subtitle:
        "Someone spent quiet hours turning your favorite memories into something special. Only one person knows the answers to unlock this.",
      buttonText: "Begin ♥",
    },
    {
      type: "mcq",
      badge: "Memory 1 of 2 ♥",
      title: "When did we first meet?",
      subtitle:
        "The day two paths crossed and everything quietly changed forever.",
      options: [
        "14 February 2024",
        "21 March 2024",
        "09 January 2024",
      ],
      correctIndex: 0, // <-- 0 = 1st option, 1 = 2nd option, 2 = 3rd option
      buttonText: "Check Our Date ♥",
      romanticErrors: [
        "Close, my love... my heart still remembers that day differently. Think back to our very first hello ♡",
        "Not quite that one, jaan — close your eyes and picture the first time we met. Try again ♥",
      ],
    },
    {
      type: "mcq",
      badge: "Memory 2 of 2 ♥",
      title: "Which day became our special date?",
      subtitle:
        "One more heartbeat to verify... the day that belongs only to us.",
      options: [
        "12 April 2024",
        "20 May 2024",
        "03 June 2024",
      ],
      correctIndex: 1, // <-- 0 = 1st option, 1 = 2nd option, 2 = 3rd option
      buttonText: "Unlock Surprise ♥",
      romanticErrors: [
        "Almost there, sweetheart... that date is written in my favorite chapter of us. Try again ♡",
        "Hmm, my heart is waiting for the real date — take a breath and remember our favorite day ♥",
      ],
    },
    {
      type: "unlock",
      badge: "Unlocked ♥",
      title: "You remembered every heartbeat",
      subtitle:
        "Every single pixel ahead is made of love—just for you.",
      buttonText: "See What's Inside ♥",
    },
  ];

  // =========================================================================
  // VISUAL & CLARITY SETTINGS (Pink Love Theme)
  // =========================================================================
  // Ordered strictly from darkest to brightest for crisp, recognizable faces
  const ASCII_CHARS = " .,:;+*?%S#@";
  const BG_COLOR = "#12050d";
  const TEXT_COLOR = "#ffd6e0";
  const TILE_BORDER_COLOR = "rgba(255, 143, 171, 0.28)";

  // Subtle photo glow behind ASCII characters so multi-photo frames stay crystal clear
  const PHOTO_UNDERLAY_ALPHA = 0.24;

  const CONVERGE_SECONDS = 1.8;  // Time for particles to form the photo
  const HOLD_SECONDS = 2.6;      // <-- CHANGE THIS: delay before switching to next frame
  const SCATTER_SECONDS = 0.35;  // Quick dissolve between frames

  const ANIMATION_STYLES = [
    "bottom-rise",   // Frame 1: particles rise from bottom & lock top-to-bottom
    "swirl",         // Frame 2: classic vortex swirl
    "center-bloom",  // Frame 3: expands from center outward
    "top-rain",      // Frame 4: falls like stardust & settles bottom-to-top
    "diagonal-wave", // Frame 5: sweeps in as a diagonal wave
  ];

  // DOM Elements
  const canvas = document.getElementById("ascii-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const gateOverlay = document.getElementById("gate-overlay");
  const gateCard = document.getElementById("gate-card");
  const gateBadge = document.getElementById("gate-badge");
  const gateProgress = document.getElementById("gate-progress");
  const gateTitle = document.getElementById("gate-title");
  const gateSubtitle = document.getElementById("gate-subtitle");
  const gateForm = document.getElementById("gate-form");
  const gateOptions = document.getElementById("gate-options");
  const gateError = document.getElementById("gate-error");
  const gateErrorText = document.getElementById("gate-error-text");
  const gateBtn = document.getElementById("gate-btn");
  const floatingHearts = document.getElementById("floating-hearts");

  const hud = document.getElementById("hud");
  const slideIndicator = document.getElementById("slide-indicator");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnReplay = document.getElementById("btn-replay");
  const btnFullscreen = document.getElementById("btn-fullscreen");

  const offscreen = document.createElement("canvas");
  const offCtx = offscreen.getContext("2d", { willReadFrequently: true });

  let loadedPhotos = [];
  let frames = [];
  let currentFrameIdx = 0;
  let currentBoxes = [];

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let cellW = 6;
  let cellH = 10;
  let glyphAtlas = {};
  let particles = [];
  let currentAnimStyle = "swirl";
  let phase = "converge";
  let elapsed = 0;
  let lastTs = 0;
  let hudTimer = null;
  let isUnlocked = false;
  let gateStepIdx = 0;
  let selectedOptionIdx = null;
  let wrongAttempts = 0;

  // =========================================================================
  // FLOATING HEARTS + 3-OPTION GATE FLOW
  // =========================================================================
  function spawnFloatingHearts() {
    const symbols = ["♥", "♡", "✦", "·"];
    for (let i = 0; i < 18; i++) {
      const el = document.createElement("span");
      el.className = "floating-heart";
      el.textContent = symbols[i % symbols.length];
      el.style.left = `${Math.random() * 100}%`;
      el.style.fontSize = `${12 + Math.random() * 16}px`;
      el.style.animationDuration = `${8 + Math.random() * 9}s`;
      el.style.animationDelay = `${-Math.random() * 10}s`;
      floatingHearts.appendChild(el);
    }
  }

  function renderGateStep() {
    const step = GATE_STEPS[gateStepIdx];
    wrongAttempts = 0;
    selectedOptionIdx = null;

    gateBadge.textContent = step.badge;
    gateTitle.textContent = step.title;
    gateSubtitle.textContent = step.subtitle;
    gateBtn.textContent = step.buttonText;
    gateError.hidden = true;

    gateProgress.innerHTML = "";
    GATE_STEPS.forEach((_, idx) => {
      const dot = document.createElement("span");
      dot.className = "gate-dot";
      if (idx === gateStepIdx) dot.classList.add("is-active");
      else if (idx < gateStepIdx) dot.classList.add("is-done");
      gateProgress.appendChild(dot);
    });

    gateOptions.innerHTML = "";
    if (step.type === "mcq" && Array.isArray(step.options)) {
      gateOptions.hidden = false;
      step.options.forEach((optText, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gate-option";
        btn.innerHTML = `<span>${optText}</span><span class="gate-option-heart">♥</span>`;
        btn.addEventListener("click", () => {
          selectedOptionIdx = idx;
          gateError.hidden = true;
          Array.from(gateOptions.children).forEach((child, cIdx) => {
            child.classList.toggle("is-selected", cIdx === idx);
          });
        });
        gateOptions.appendChild(btn);
      });
    } else {
      gateOptions.hidden = true;
    }
  }

  function triggerRomanticError(message) {
    gateErrorText.textContent = message;
    gateError.hidden = false;
    gateCard.classList.remove("is-shaking");
    void gateCard.offsetWidth;
    gateCard.classList.add("is-shaking");
  }

  function unlockExperience() {
    isUnlocked = true;
    gateOverlay.classList.add("is-leaving");
    hud.hidden = false;
    if (frames.length) {
      buildCurrentFrame(true);
      showHudTemporarily();
    }
  }

  gateForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const step = GATE_STEPS[gateStepIdx];

    if (step.type === "suspense") {
      gateStepIdx += 1;
      renderGateStep();
      return;
    }

    if (step.type === "unlock") {
      unlockExperience();
      return;
    }

    if (selectedOptionIdx === null) {
      triggerRomanticError("Pick one of the options first, my love ♡");
      return;
    }

    if (selectedOptionIdx === step.correctIndex) {
      gateStepIdx += 1;
      renderGateStep();
    } else {
      const msgs = step.romanticErrors || [
        "That doesn't look like our memory, sweetheart — try another option ♡",
      ];
      const msg = msgs[wrongAttempts % msgs.length];
      wrongAttempts += 1;
      triggerRomanticError(msg);
    }
  });

  function showHudTemporarily() {
    if (!isUnlocked) return;
    hud.classList.remove("is-hidden");
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      hud.classList.add("is-hidden");
    }, 3200);
  }

  // =========================================================================
  // PHOTO GROUPING & COLLAGE LAYOUT ENGINE
  // =========================================================================
  function groupPhotosIntoFrames(photos) {
    const n = photos.length;
    if (n <= 10) {
      return photos.map((p) => [p]);
    }

    const result = [];
    let i = 0;
    const rem = n % 4;

    if (rem === 0) {
      while (i < n) {
        result.push(photos.slice(i, i + 4));
        i += 4;
      }
    } else if (rem === 1) {
      while (i < n - 5) {
        result.push(photos.slice(i, i + 4));
        i += 4;
      }
      result.push(photos.slice(i, n));
    } else if (rem === 2) {
      while (i < n - 6) {
        result.push(photos.slice(i, i + 4));
        i += 4;
      }
      result.push(photos.slice(i, i + 3));
      result.push(photos.slice(i + 3, n));
    } else {
      while (i < n - 3) {
        result.push(photos.slice(i, i + 4));
        i += 4;
      }
      result.push(photos.slice(i, n));
    }

    return result;
  }

  function getCollageSplits(k, isPortraitScreen) {
    if (k === 1) return [[1]];
    if (k === 2) return isPortraitScreen ? [[1, 1]] : [[2]];
    if (k === 3) return isPortraitScreen ? [[1, 2], [2, 1]] : [[2, 1], [1, 2]];
    if (k === 4) return [[2, 2]];
    if (k === 5) return isPortraitScreen ? [[2, 2, 1], [2, 3]] : [[2, 3], [3, 2]];
    return [[2, 2]];
  }

  function computeFrameBoxes(framePhotos, width, height) {
    const padX = Math.max(8, Math.round(width * 0.015));
    const padY = Math.max(8, Math.round(height * 0.015));
    const gap = Math.max(8, Math.round(Math.min(width, height) * 0.018));

    const availW = Math.max(100, width - padX * 2);
    const availH = Math.max(100, height - padY * 2);
    const isPortraitScreen = height > width;

    if (framePhotos.length === 1) {
      const r = framePhotos[0].ratio;
      let boxW = availW;
      let boxH = boxW / r;
      if (boxH > availH) {
        boxH = availH;
        boxW = boxH * r;
      }
      return [
        {
          photo: framePhotos[0],
          x: (width - boxW) / 2,
          y: (height - boxH) / 2,
          w: boxW,
          h: boxH,
        },
      ];
    }

    const candidates = [];
    if (framePhotos.length === 3 && !isPortraitScreen) {
      const p0 = framePhotos[0];
      const p1 = framePhotos[1];
      const p2 = framePhotos[2];
      const rightRatio = 1 / (1 / p1.ratio + 1 / p2.ratio);
      const totalRatio = p0.ratio + rightRatio;
      const colH = Math.min(availH, (availW - gap) / totalRatio);
      const w0 = colH * p0.ratio;
      const rightW = colH * rightRatio;
      const h1 = (colH - gap) * ((1 / p1.ratio) / (1 / p1.ratio + 1 / p2.ratio));
      const h2 = colH - gap - h1;
      const totalW = w0 + gap + rightW;
      const startX = (width - totalW) / 2;
      const startY = (height - colH) / 2;
      candidates.push({
        area: w0 * colH + rightW * h1 + rightW * h2,
        boxes: [
          { photo: p0, x: startX, y: startY, w: w0, h: colH },
          { photo: p1, x: startX + w0 + gap, y: startY, w: rightW, h: h1 },
          { photo: p2, x: startX + w0 + gap, y: startY + h1 + gap, w: rightW, h: h2 },
        ],
      });
    }

    const splits = getCollageSplits(framePhotos.length, isPortraitScreen);
    for (const split of splits) {
      let idx = 0;
      const rows = [];
      for (const count of split) {
        const slice = framePhotos.slice(idx, idx + count);
        idx += count;
        const ratioSum = slice.reduce((acc, p) => acc + p.ratio, 0);
        rows.push({ slice, ratioSum });
      }

      const totalGapY = gap * (rows.length - 1);
      let totalH = totalGapY;
      const rowMetrics = rows.map((row) => {
        const rowAvailW = Math.max(40, availW - gap * (row.slice.length - 1));
        const rowH = rowAvailW / row.ratioSum;
        totalH += rowH;
        return { row, rowH };
      });

      const scale = totalH > availH ? (availH - totalGapY) / (totalH - totalGapY) : 1.0;
      let area = 0;
      const boxes = [];
      const finalTotalH =
        rowMetrics.reduce((acc, m) => acc + m.rowH * scale, 0) + totalGapY;
      let curY = (height - finalTotalH) / 2;

      for (const m of rowMetrics) {
        const h = m.rowH * scale;
        const rowContentW = m.row.ratioSum * h + gap * (m.row.slice.length - 1);
        let curX = (width - rowContentW) / 2;

        for (const p of m.row.slice) {
          const w = h * p.ratio;
          area += w * h;
          boxes.push({ photo: p, x: curX, y: curY, w, h });
          curX += w + gap;
        }
        curY += h + gap;
      }

      candidates.push({ area, boxes });
    }

    candidates.sort((a, b) => b.area - a.area);
    return candidates[0]?.boxes || [];
  }

  // =========================================================================
  // HIGH-CLARITY ASCII CONVERSION & 60 FPS RENDERING
  // =========================================================================
  function buildGlyphAtlas() {
    const minDim = Math.min(vw, vh);
    const frameCount = frames[currentFrameIdx]?.length || 1;
    // Finer grid for multi-photo frames so every face is sharp & clear
    const rawSize = frameCount > 1 ? minDim / 115 : minDim / 90;
    const fontSize = Math.max(5.5, Math.min(11, Math.round(rawSize * 2) / 2));

    cellH = Math.max(6, Math.round(fontSize * 1.15));
    cellW = Math.max(4, Math.round(fontSize * 0.62));

    glyphAtlas = {};
    for (let i = 1; i < ASCII_CHARS.length; i++) {
      const ch = ASCII_CHARS[i];
      const c = document.createElement("canvas");
      c.width = Math.ceil(cellW * dpr);
      c.height = Math.ceil(cellH * dpr);
      const g = c.getContext("2d");
      g.scale(dpr, dpr);
      g.fillStyle = TEXT_COLOR;
      g.font = `700 ${fontSize}px Consolas, "Courier New", monospace`;
      g.textBaseline = "top";
      g.fillText(ch, 0, 0);
      glyphAtlas[ch] = c;
    }
  }

  function photoBoxToParticles(box, style) {
    const cols = Math.max(18, Math.floor(box.w / cellW));
    const rows = Math.max(18, Math.floor(box.h / cellH));

    offscreen.width = cols;
    offscreen.height = rows;
    offCtx.drawImage(box.photo.img, 0, 0, cols, rows);

    const data = offCtx.getImageData(0, 0, cols, rows).data;
    const grays = new Float32Array(cols * rows);

    for (let i = 0; i < grays.length; i++) {
      const o = i * 4;
      grays[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    }

    // Tighter 3rd-97th percentile stretch for crisp facial definition
    const sorted = Float32Array.from(grays).sort();
    const lo = sorted[Math.floor(sorted.length * 0.03)];
    let hi = sorted[Math.floor(sorted.length * 0.97)];
    if (hi - lo < 1e-3) hi = lo + 1;

    const maxIdx = ASCII_CHARS.length - 1;
    const offsetX = box.x + (box.w - cols * cellW) / 2;
    const offsetY = box.y + (box.h - rows * cellH) / 2;
    const boxCx = box.x + box.w / 2;
    const boxCy = box.y + box.h / 2;
    const maxDist = Math.hypot(box.w / 2, box.h / 2) || 1;

    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const norm = Math.max(0, Math.min(1, (grays[r * cols + c] - lo) / (hi - lo)));
        const ch = ASCII_CHARS[Math.round(norm * maxIdx)];
        if (ch === " ") continue;

        const tx = offsetX + c * cellW;
        const ty = offsetY + r * cellH;
        let sx = Math.random() * vw;
        let sy = Math.random() * vh;
        let delay = Math.random() * 0.25;
        let swirl = 0;

        if (style === "bottom-rise") {
          sx = tx + (Math.random() - 0.5) * 90;
          sy = vh + 30 + Math.random() * 140;
          delay = (ty / Math.max(1, vh)) * 0.55; // Locks top-to-bottom
        } else if (style === "center-bloom") {
          sx = boxCx + (Math.random() - 0.5) * 24;
          sy = boxCy + (Math.random() - 0.5) * 24;
          const dist = Math.hypot(tx - boxCx, ty - boxCy) / maxDist;
          delay = dist * 0.45;
        } else if (style === "top-rain") {
          sx = tx + (Math.random() - 0.5) * 80;
          sy = -30 - Math.random() * 140;
          delay = (1 - ty / Math.max(1, vh)) * 0.55; // Settles bottom-to-top
        } else if (style === "diagonal-wave") {
          sx = (c % 2 === 0 ? -40 : vw + 40) + (Math.random() - 0.5) * 60;
          sy = ty + (Math.random() - 0.5) * 120;
          delay = ((tx / Math.max(1, vw) + ty / Math.max(1, vh)) * 0.5) * 0.5;
        } else {
          swirl = (Math.random() * 2 - 1) * 1.15;
        }

        list.push({ sx, sy, tx, ty, ch, delay, swirl });
      }
    }
    return list;
  }

  function buildCurrentFrame(resetAnimation = true) {
    if (!frames.length) return;
    buildGlyphAtlas();
    const framePhotos = frames[currentFrameIdx];
    currentBoxes = computeFrameBoxes(framePhotos, vw, vh);
    currentAnimStyle = ANIMATION_STYLES[currentFrameIdx % ANIMATION_STYLES.length];

    particles = [];
    for (const box of currentBoxes) {
      particles.push(...photoBoxToParticles(box, currentAnimStyle));
    }

    slideIndicator.textContent = `Frame ${currentFrameIdx + 1} / ${frames.length}`;
    if (resetAnimation) {
      phase = "converge";
      elapsed = 0;
    }
  }

  function resizeCanvas() {
    vw = canvas.clientWidth || window.innerWidth;
    vh = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (isUnlocked && frames.length) {
      buildCurrentFrame(false);
    }
  }

  function easeOutCubic(t) {
    return 1 - (1 - t) ** 3;
  }

  function drawPhotoUnderlay(alpha) {
    if (alpha <= 0 || !currentBoxes.length) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const box of currentBoxes) {
      ctx.drawImage(box.photo.img, box.x, box.y, box.w, box.h);
    }
    ctx.restore();
  }

  function drawCollageFrames() {
    if (currentBoxes.length <= 1) return;
    ctx.save();
    ctx.strokeStyle = TILE_BORDER_COLOR;
    ctx.lineWidth = 1;
    for (const box of currentBoxes) {
      ctx.strokeRect(box.x - 2, box.y - 2, box.w + 4, box.h + 4);
    }
    ctx.restore();
  }

  function render(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, vw, vh);

    if (isUnlocked && particles.length) {
      elapsed += dt;

      if (phase === "converge") {
        const progress = Math.min(1, elapsed / CONVERGE_SECONDS);
        if (progress > 0.65) {
          drawPhotoUnderlay(((progress - 0.65) / 0.35) * PHOTO_UNDERLAY_ALPHA);
        }

        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          const denom = Math.max(0.1, CONVERGE_SECONDS - pt.delay);
          const localT = Math.max(0, Math.min(1, (elapsed - pt.delay) / denom));
          const eased = easeOutCubic(localT);
          const rem = 1 - eased;

          const angle = pt.swirl * rem * Math.PI;
          const dx = pt.tx - pt.sx;
          const dy = pt.ty - pt.sy;
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const rx = dx * cosA - dy * sinA;
          const ry = dx * sinA + dy * cosA;

          const x = pt.tx - rx * rem;
          const y = pt.ty - ry * rem;
          ctx.drawImage(glyphAtlas[pt.ch], x, y, cellW, cellH);
        }

        if (elapsed >= CONVERGE_SECONDS) {
          phase = "hold";
          elapsed = 0;
        }
      } else if (phase === "hold") {
        drawPhotoUnderlay(PHOTO_UNDERLAY_ALPHA);
        drawCollageFrames();
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          ctx.drawImage(glyphAtlas[pt.ch], pt.tx, pt.ty, cellW, cellH);
        }

        if (frames.length > 1 && elapsed >= HOLD_SECONDS) {
          phase = "scatter";
          elapsed = 0;
        }
      } else if (phase === "scatter") {
        const t = Math.min(1, elapsed / SCATTER_SECONDS);
        drawPhotoUnderlay((1 - t) * PHOTO_UNDERLAY_ALPHA);
        const eased = t * t;
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          const x = pt.tx + (pt.sx - pt.tx) * eased;
          const y = pt.ty + (pt.sy - pt.ty) * eased;
          ctx.drawImage(glyphAtlas[pt.ch], x, y, cellW, cellH);
        }

        if (elapsed >= SCATTER_SECONDS) {
          currentFrameIdx = (currentFrameIdx + 1) % frames.length;
          buildCurrentFrame(true);
        }
      }
    }

    requestAnimationFrame(render);
  }

  function loadImageElement(src, name) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        resolve({
          img,
          name,
          ratio: img.naturalWidth / Math.max(1, img.naturalHeight),
        });
      };
      img.onerror = reject;
      img.src = src;
    });
  }

  async function preloadFromFolder() {
    let manifest = null;
    try {
      const res = await fetch("photos.json", { cache: "no-store" });
      if (res.ok) manifest = await res.json();
    } catch {
      manifest = null;
    }

    if (!Array.isArray(manifest) || !manifest.length) return;

    const settled = await Promise.allSettled(
      manifest.map((item) => loadImageElement(item.src, item.name || item.src))
    );
    loadedPhotos = settled
      .filter((s) => s.status === "fulfilled")
      .map((s) => s.value);

    if (loadedPhotos.length) {
      frames = groupPhotosIntoFrames(loadedPhotos);
      currentFrameIdx = 0;
    }
  }

  // Playback Controls
  btnReplay.addEventListener("click", () => {
    buildCurrentFrame(true);
    showHudTemporarily();
  });

  btnPrev.addEventListener("click", () => {
    if (!frames.length) return;
    currentFrameIdx = (currentFrameIdx - 1 + frames.length) % frames.length;
    buildCurrentFrame(true);
    showHudTemporarily();
  });

  btnNext.addEventListener("click", () => {
    if (!frames.length) return;
    currentFrameIdx = (currentFrameIdx + 1) % frames.length;
    buildCurrentFrame(true);
    showHudTemporarily();
  });

  btnFullscreen.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
    showHudTemporarily();
  });

  window.addEventListener("keydown", (e) => {
    if (!isUnlocked) return;
    if (e.code === "Space") {
      e.preventDefault();
      buildCurrentFrame(true);
    } else if (e.code === "ArrowRight" || e.key === "n") {
      if (!frames.length) return;
      currentFrameIdx = (currentFrameIdx + 1) % frames.length;
      buildCurrentFrame(true);
    } else if (e.code === "ArrowLeft" || e.key === "p") {
      if (!frames.length) return;
      currentFrameIdx = (currentFrameIdx - 1 + frames.length) % frames.length;
      buildCurrentFrame(true);
    } else if (e.key === "f" || e.key === "F") {
      btnFullscreen.click();
    }
    showHudTemporarily();
  });

  let touchStartX = null;
  canvas.addEventListener("touchstart", (e) => {
    if (!isUnlocked) return;
    touchStartX = e.touches[0]?.clientX ?? null;
    showHudTemporarily();
  }, { passive: true });

  canvas.addEventListener("touchend", (e) => {
    if (!isUnlocked || touchStartX === null || !frames.length) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
    touchStartX = null;
    if (Math.abs(dx) > 45) {
      currentFrameIdx =
        dx < 0
          ? (currentFrameIdx + 1) % frames.length
          : (currentFrameIdx - 1 + frames.length) % frames.length;
      buildCurrentFrame(true);
    }
  }, { passive: true });

  canvas.addEventListener("mousemove", showHudTemporarily, { passive: true });
  window.addEventListener("resize", resizeCanvas);
  window.visualViewport?.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", () => {
    resizeCanvas();
    setTimeout(resizeCanvas, 180);
  });

  spawnFloatingHearts();
  renderGateStep();
  resizeCanvas();
  requestAnimationFrame(render);
  preloadFromFolder();
})();
