/* =========================================================
   CELEBRATE MY BDAY WITH ME — Logic, Schubert Serenade & PNG
   ========================================================= */

(() => {
  "use strict";

  const PORTRAITS = ["images/flourish-1.jpg", "images/flourish-2.jpg"];

  const state = {
    currentStep: 1,
    viewerName: "",
    relationship: "",
    wish: "",
    stamps: [],
    words: ["", "", ""],
    accountCopied: false,
    cakeLit: false,
    savedToDb: false,
    cardPhoto: PORTRAITS[0],
  };

  const $ = (sel, parent = document) => parent.querySelector(sel);
  const $$ = (sel, parent = document) => Array.from(parent.querySelectorAll(sel));

  const screens = $$(".screen");
  const candleSteps = $$(".candle-step");
  const toastEl = $("#toast");
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  function syncViewerName() {
    const displayName = state.viewerName || "FRIEND";
    $$(".viewer-name-slot").forEach((el) => {
      el.textContent = displayName;
    });
  }

  function pickAlternatingPortrait() {
    let idx = 0;
    try {
      const prev = Number(localStorage.getItem("flourish_card_photo_idx"));
      idx = Number.isNaN(prev) ? 0 : (prev + 1) % PORTRAITS.length;
      localStorage.setItem("flourish_card_photo_idx", String(idx));
    } catch {
      idx = Math.floor(Math.random() * PORTRAITS.length);
    }
    state.cardPhoto = PORTRAITS[idx];
    const imgEl = $("#postcard-photo");
    if (imgEl) imgEl.src = state.cardPhoto;
  }

  // =========================================================
  // DUAL-TRACK AUDIO ENGINE
  // 1) Schubert — Ständchen (Serenade, D. 957 No. 4) on all pages
  // 2) Lively Happy Birthday ONLY when the Cake (Screen 5) is onscreen
  // =========================================================
  const musicBtn = $("#btn-music-toggle");
  const musicLabel = $("#music-label");

  const AudioEngine = (() => {
    let audioCtx = null;
    let isPlaying = false;
    let currentTrack = "serenade"; // "serenade" | "birthday"
    let stepIndex = 0;
    let timerId = null;

    const N = {
      D2: 73.42, G2: 98.00, A2: 110.00, Bb2: 116.54,
      C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08,
      C4: 261.63, Cs4: 277.18, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88,
      C5: 523.25, Cs5: 554.37, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00,
    };

    // Schubert — Ständchen (Serenade, D. 957 No. 4) in D minor (3/4 lyrical phrasing)
    // Format: [melodyFreq, beats, accompanimentChord]
    const SERENADE = [
      // Gentle 2-bar classical piano intro (Dm)
      [0,     1.0, [N.D3, N.F3, N.A3]],
      [0,     0.5, [N.F3, N.A3, N.D4]],
      [0,     0.5, [N.A3, N.D4]],
      [0,     1.0, [N.D3, N.F3, N.A3]],
      // Bar 1-2: Famous triplet-like opening motif (A - Bb - A - D5 - A)
      [N.A4,  0.35, [N.D3, N.F3, N.A3]],
      [N.Bb4, 0.35, null],
      [N.A4,  0.30, null],
      [N.D5,  1.25, [N.F3, N.A3, N.D4]],
      [N.A4,  0.75, [N.D3, N.A3]],
      // Bar 3-4: (G - A - G - D5 - G) over Gm
      [N.G4,  0.35, [N.G2, N.D3, N.Bb3]],
      [N.A4,  0.35, null],
      [N.G4,  0.30, null],
      [N.D5,  1.25, [N.G3, N.Bb3, N.D4]],
      [N.G4,  0.75, [N.G3, N.D4]],
      // Bar 5-6: (F - G - F - A - F - E - D) over Dm -> A7
      [N.F4,  0.35, [N.D3, N.F3, N.A3]],
      [N.G4,  0.35, null],
      [N.F4,  0.30, null],
      [N.A4,  1.0,  [N.F3, N.A3]],
      [N.F4,  0.5,  null],
      [N.E4,  0.5,  [N.A2, N.E3, N.Cs4]],
      [N.D4,  1.5,  [N.D3, N.F3, N.A3]],
      [0,     0.5,  [N.A3, N.D4]],
      // Bar 7-8: Rising lyric phrase (A - Bb - A - F5 - D5 - A)
      [N.A4,  0.35, [N.D3, N.F3, N.A3]],
      [N.Bb4, 0.35, null],
      [N.A4,  0.30, null],
      [N.F5,  1.25, [N.Bb2, N.F3, N.D4]],
      [N.D5,  0.75, [N.Bb3, N.D4]],
      // Bar 9-10: Warm resolution (C5 - Bb4 - A4 - G4 - F4 - E4 - D4)
      [N.C5,  0.75, [N.C3, N.G3, N.Bb3]],
      [N.Bb4, 0.75, null],
      [N.A4,  1.0,  [N.F3, N.A3, N.C4]],
      [N.G4,  0.75, [N.G3, N.Bb3, N.E4]],
      [N.F4,  0.75, [N.A2, N.F3, N.A3]],
      [N.E4,  1.0,  [N.A2, N.E3, N.Cs4]],
      [N.D4,  2.0,  [N.D3, N.F3, N.A3]],
      [0,     0.8,  null],
    ];

    // Lively, upbeat "Happy Birthday to You" (ONLY on Cake Screen 5)
    const BIRTHDAY = [
      [N.G4, 0.75, [N.C3, N.E4]],
      [N.G4, 0.25, null],
      [N.A4, 1.0,  [N.C3, N.E4, N.G4]],
      [N.G4, 1.0,  [N.C3, N.G4]],
      [N.C5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.B4, 1.8,  [N.G3, N.D4, N.G4]],

      [N.G4, 0.75, [N.G3, N.D4]],
      [N.G4, 0.25, null],
      [N.A4, 1.0,  [N.G3, N.D4, N.F4]],
      [N.G4, 1.0,  [N.G3, N.F4]],
      [N.D5, 1.0,  [N.G3, N.B4]],
      [N.C5, 1.8,  [N.C3, N.E4, N.G4]],

      [N.G4, 0.75, [N.C3, N.E4]],
      [N.G4, 0.25, null],
      [N.G5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.E5, 1.0,  [N.C3, N.G4]],
      [N.C5, 1.0,  [N.F3, N.A3, N.C4]],
      [N.B4, 1.0,  [N.F3, N.A3]],
      [N.A4, 1.4,  [N.F3, N.A3, N.C4]],
      [0,    0.4,  null],

      [N.F5, 0.75, [N.F3, N.A3, N.C4]],
      [N.F5, 0.25, null],
      [N.E5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.C5, 1.0,  [N.C3, N.E4]],
      [N.D5, 1.0,  [N.G3, N.B4]],
      [N.C5, 2.0,  [N.C3, N.E4, N.G4]],
      [0,    0.8,  null],
    ];

    function ensureCtx() {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      return audioCtx;
    }

    function playVoice(freq, durationSec, type, volume, attack = 0.03, delay = 0) {
      if (!audioCtx || !freq) return;
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    }

    function scheduleNext() {
      if (!isPlaying) return;

      const isBday = currentTrack === "birthday";
      const notes = isBday ? BIRTHDAY : SERENADE;
      const beatMs = isBday ? 330 : 540;

      const [freq, beats, chord] = notes[stepIndex % notes.length];
      const durMs = beats * beatMs;
      const durSec = Math.max(0.18, durMs / 1000);

      if (isBday) {
        // Lively bright birthday synth
        if (freq > 0) {
          playVoice(freq, durSec * 1.05, "triangle", 0.13, 0.015);
          playVoice(freq * 2, durSec * 0.55, "sine", 0.035, 0.01);
        }
        if (chord) {
          chord.forEach((cf) => playVoice(cf, durSec * 1.2, "sine", 0.048, 0.015));
        }
      } else {
        // Expressive classical Schubert Serenade timbre
        if (freq > 0) {
          playVoice(freq, durSec * 1.35, "sine", 0.11, 0.05);
          playVoice(freq, durSec * 1.15, "triangle", 0.04, 0.06);
        }
        if (chord) {
          chord.forEach((cf, idx) => {
            playVoice(cf, durSec * 1.65, "sine", 0.038, 0.04, idx * 0.025);
          });
        }
      }

      stepIndex = (stepIndex + 1) % notes.length;
      timerId = setTimeout(scheduleNext, durMs);
    }

    function updateBtn() {
      musicBtn.classList.toggle("playing", isPlaying);
      musicBtn.setAttribute("aria-pressed", String(isPlaying));
      if (!isPlaying) {
        musicLabel.textContent = "PLAY MUSIC";
      } else {
        musicLabel.textContent =
          currentTrack === "birthday" ? "HAPPY BIRTHDAY" : "SCHUBERT: SERENADE";
      }
    }

    function setTrack(trackName) {
      if (currentTrack === trackName) {
        updateBtn();
        return;
      }
      currentTrack = trackName;
      stepIndex = 0;
      if (isPlaying) {
        clearTimeout(timerId);
        scheduleNext();
      }
      updateBtn();
    }

    function start(trackName = currentTrack) {
      if (!ensureCtx()) return;
      currentTrack = trackName;
      if (isPlaying) {
        updateBtn();
        return;
      }
      isPlaying = true;
      updateBtn();
      scheduleNext();
    }

    function stop() {
      isPlaying = false;
      clearTimeout(timerId);
      updateBtn();
    }

    function toggle() {
      if (isPlaying) stop();
      else start(currentTrack);
    }

    function fanfare() {
      if (!ensureCtx()) return;
      [N.C5, N.E5, N.G5, N.C5 * 2].forEach((f, idx) => {
        playVoice(f, 0.36, "triangle", 0.13, 0.015, idx * 0.075);
      });
    }

    return { start, stop, toggle, setTrack, fanfare };
  })();

  musicBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    AudioEngine.toggle();
  });

  // Start Schubert's Serenade automatically on first user gesture
  let autoStarted = false;
  function unlockMusicOnce() {
    if (autoStarted) return;
    autoStarted = true;
    AudioEngine.start(state.currentStep === 5 ? "birthday" : "serenade");
    document.removeEventListener("pointerdown", unlockMusicOnce);
    document.removeEventListener("keydown", unlockMusicOnce);
  }
  document.addEventListener("pointerdown", unlockMusicOnce, { once: true });
  document.addEventListener("keydown", unlockMusicOnce, { once: true });

  // -------------------- Navigation & Top Back Arrow --------------------
  const topBackBtn = $("#btn-top-back");

  function updateTopBackVisibility() {
    if (!topBackBtn) return;
    // Show simple back arrow on prompt steps (2, 3, 4, 5); hide on Step 1 & Finale (6)
    const showBack = state.currentStep >= 2 && state.currentStep <= 5;
    topBackBtn.classList.toggle("hidden", !showBack);
  }

  topBackBtn.addEventListener("click", () => {
    if (state.currentStep === 4 && !moneyRevealView.classList.contains("hidden")) {
      // If on OPAY reveal view, go back to the Yes/No question cleanly
      moneyRevealView.classList.add("hidden");
      moneyQuestionView.classList.remove("hidden");
      resetMoneyNoPosition();
      return;
    }
    if (state.currentStep > 1) {
      goToStep(state.currentStep - 1);
    }
  });

  function goToStep(stepNum) {
    state.currentStep = stepNum;
    screens.forEach((screen) => {
      screen.classList.toggle("active", Number(screen.dataset.screen) === stepNum);
    });
    candleSteps.forEach((candle) => {
      const idx = Number(candle.dataset.step);
      candle.classList.toggle("completed", idx < stepNum);
      candle.classList.toggle("active", idx === stepNum);
    });

    updateTopBackVisibility();

    // Ensure Step 4 starts with YES and NO calmly side-by-side before NO starts dodging
    if (stepNum === 4 && !moneyQuestionView.classList.contains("hidden")) {
      resetMoneyNoPosition();
    }

    // Switch music: lively Happy Birthday ONLY on Cake Screen 5; Schubert Serenade everywhere else
    AudioEngine.setTrack(stepNum === 5 ? "birthday" : "serenade");

    if (stepNum === 6) {
      pickAlternatingPortrait();
      renderPostcard();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================================
  // NEON CONFETTI ENGINE
  // =========================================================
  const confettiCanvas = $("#confetti-canvas");
  const ctx = confettiCanvas.getContext("2d");
  let particles = [];
  let confettiAnimId = null;

  const CONFETTI_COLORS = ["#FF1F8F", "#D4FF00", "#00F0FF", "#FFE600", "#FF5C00", "#2E3BFF"];

  function resizeCanvas() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function launchConfetti(count = 75, originY = 0.55) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 1.5 - Math.PI * 1.25;
      const speed = 5 + Math.random() * 10;
      particles.push({
        x: window.innerWidth * (0.15 + Math.random() * 0.7),
        y: window.innerHeight * originY,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 4,
        vy: Math.sin(angle) * speed - 4 - Math.random() * 4,
        size: 7 + Math.random() * 8,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 14,
        gravity: 0.25 + Math.random() * 0.1,
        opacity: 1,
        shape: Math.random() > 0.35 ? "rect" : "circle",
      });
    }
    if (!confettiAnimId) animateConfetti();
  }

  function animateConfetti() {
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    particles = particles.filter((p) => p.opacity > 0.02 && p.y < confettiCanvas.height + 40);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.99;
      p.rotation += p.rotationSpeed;
      if (p.y > confettiCanvas.height * 0.78) p.opacity -= 0.025;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.opacity);
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = "#120624";
      ctx.lineWidth = 1.5;

      if (p.shape === "rect") {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.strokeRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    if (particles.length > 0) {
      confettiAnimId = requestAnimationFrame(animateConfetti);
    } else {
      confettiAnimId = null;
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // -------------------- Back Buttons --------------------
  $$("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => goToStep(Number(btn.dataset.back)));
  });

  // -------------------- Screen 1: Name --------------------
  const nameInput = $("#viewer-name");
  const nameError = $("#error-name");

  $$("#relationship-pills .pill-btn").forEach((pill) => {
    pill.addEventListener("click", () => {
      const wasSelected = pill.classList.contains("selected");
      $$("#relationship-pills .pill-btn").forEach((p) => p.classList.remove("selected"));
      if (!wasSelected) {
        pill.classList.add("selected");
        state.relationship = pill.dataset.value;
      } else {
        state.relationship = "";
      }
    });
  });

  $("#form-step-1").addEventListener("submit", (e) => {
    e.preventDefault();
    const cleaned = nameInput.value.trim();
    if (!cleaned) {
      nameError.textContent = "Drop your name first so Flourish knows who's here!";
      nameInput.focus();
      return;
    }
    nameError.textContent = "";
    state.viewerName = cleaned;
    syncViewerName();
    AudioEngine.start("serenade");
    launchConfetti(45, 0.55);
    goToStep(2);
  });

  nameInput.addEventListener("input", () => {
    if (nameInput.value.trim()) nameError.textContent = "";
  });

  // -------------------- Screen 2: Wish --------------------
  const wishInput = $("#viewer-wish");
  const wishCount = $("#wish-char-count");
  const wishError = $("#error-wish");

  wishInput.addEventListener("input", () => {
    wishCount.textContent = String(wishInput.value.length);
    if (wishInput.value.trim()) wishError.textContent = "";
  });

  $$("#stamp-pills .stamp-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.classList.toggle("selected");
      state.stamps = $$("#stamp-pills .stamp-btn.selected").map((el) => el.dataset.value);
    });
  });

  $("#form-step-2").addEventListener("submit", (e) => {
    e.preventDefault();
    const cleaned = wishInput.value.trim();
    if (!cleaned) {
      wishError.textContent = "Write a birthday wish for Flourish before continuing!";
      wishInput.focus();
      return;
    }
    wishError.textContent = "";
    state.wish = cleaned;
    goToStep(3);
  });

  // -------------------- Screen 3: 3 Words --------------------
  const wordInputs = [$("#word-1"), $("#word-2"), $("#word-3")];
  const wordsError = $("#error-words");

  $$("#word-inspo .mini-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const empty = wordInputs.find((inp) => !inp.value.trim()) || wordInputs[2];
      empty.value = chip.textContent.trim();
      wordsError.textContent = "";
    });
  });

  wordInputs.forEach((inp) => {
    inp.addEventListener("input", () => {
      if (wordInputs.every((w) => w.value.trim())) wordsError.textContent = "";
    });
  });

  $("#form-step-3").addEventListener("submit", (e) => {
    e.preventDefault();
    const values = wordInputs.map((inp) => inp.value.trim());
    if (values.some((v) => !v)) {
      wordsError.textContent = "Fill in all 3 words — tap the stickers below if you want!";
      const firstEmpty = wordInputs.find((inp) => !inp.value.trim());
      if (firstEmpty) firstEmpty.focus();
      return;
    }
    wordsError.textContent = "";
    state.words = values;
    goToStep(4);
  });

  // -------------------- Screen 4: Money Question (Runaway No + Mandatory Copy) --------------------
  const moneyArena = $("#money-arena");
  const btnMoneyYes = $("#btn-money-yes");
  const btnMoneyNo = $("#btn-money-no");
  const moneyHint = $("#money-hint");
  const moneyQuestionView = $("#money-question-view");
  const moneyRevealView = $("#money-reveal-view");
  const btnMoneyContinue = $("#btn-money-continue");
  const copyGateNote = $("#copy-gate-note");

  const NO_LABELS = ["NO", "WAIT—", "NICE TRY!", "TOO SLOW!", "CATCH ME!", "CLICK YES!"];
  const NO_HINTS = [
    "Haha! That NO button is strictly decorative today.",
    "Nice try! Flourish deserves a birthday alert.",
    "Not a chance! Just hit YES.",
    "You know you want to press YES.",
  ];

  let dodgeCount = 0;
  let lastDodge = 0;

  function resetMoneyNoPosition() {
    dodgeCount = 0;
    btnMoneyNo.classList.remove("dodging");
    btnMoneyNo.style.left = "";
    btnMoneyNo.style.top = "";
    btnMoneyNo.textContent = "NO";
    btnMoneyYes.style.transform = "";
    moneyHint.textContent = "Go ahead, choose YES or NO...";
  }

  function dodgeNo(pointerX = null, pointerY = null) {
    const now = Date.now();
    if (now - lastDodge < 70) return;
    lastDodge = now;

    dodgeCount += 1;
    btnMoneyNo.textContent = NO_LABELS[Math.min(dodgeCount, NO_LABELS.length - 1)];
    moneyHint.textContent = NO_HINTS[(dodgeCount - 1) % NO_HINTS.length];
    btnMoneyYes.style.transform = `scale(${Math.min(1 + dodgeCount * 0.04, 1.18)})`;

    if (!btnMoneyNo.classList.contains("dodging")) {
      btnMoneyNo.classList.add("dodging");
    }

    const arenaRect = moneyArena.getBoundingClientRect();
    const btnRect = btnMoneyNo.getBoundingClientRect();
    const yesRect = btnMoneyYes.getBoundingClientRect();

    const pad = 12;
    const maxX = Math.max(pad, arenaRect.width - btnRect.width - pad);
    const maxY = Math.max(pad, arenaRect.height - btnRect.height - pad);

    const relPtrX = pointerX !== null ? pointerX - arenaRect.left : null;
    const relPtrY = pointerY !== null ? pointerY - arenaRect.top : null;

    const yesBox = {
      left: yesRect.left - arenaRect.left - 10,
      right: yesRect.right - arenaRect.left + 10,
      top: yesRect.top - arenaRect.top - 10,
      bottom: yesRect.bottom - arenaRect.top + 10,
    };

    let bestX = pad;
    let bestY = pad;
    let bestScore = -Infinity;

    for (let i = 0; i < 24; i++) {
      const cx = pad + Math.random() * (maxX - pad);
      const cy = pad + Math.random() * (maxY - pad);
      const hitsYes =
        cx < yesBox.right &&
        cx + btnRect.width > yesBox.left &&
        cy < yesBox.bottom &&
        cy + btnRect.height > yesBox.top;

      let score = hitsYes ? -500 : 0;
      if (relPtrX !== null && relPtrY !== null) {
        score += Math.hypot(cx + btnRect.width / 2 - relPtrX, cy + btnRect.height / 2 - relPtrY);
      } else {
        score += Math.random() * 100;
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }

    btnMoneyNo.style.left = `${Math.round(bestX)}px`;
    btnMoneyNo.style.top = `${Math.round(bestY)}px`;
  }

  function blockNo(e) {
    e.preventDefault();
    e.stopPropagation();
    const touch = e.touches && e.touches[0];
    dodgeNo(touch ? touch.clientX : e.clientX ?? null, touch ? touch.clientY : e.clientY ?? null);
    return false;
  }

  ["mouseenter", "pointerenter", "pointerdown", "mousedown", "touchstart", "click"].forEach((evt) => {
    btnMoneyNo.addEventListener(evt, blockNo, evt === "touchstart" ? { passive: false } : undefined);
  });
  btnMoneyNo.addEventListener("focus", (e) => {
    btnMoneyNo.blur();
    blockNo(e);
  });

  // Proximity radar activates AFTER the first hover/tap on NO, so YES and NO sit calmly side-by-side at first
  moneyArena.addEventListener("mousemove", (e) => {
    if (dodgeCount === 0) return;
    const r = btnMoneyNo.getBoundingClientRect();
    if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 78) {
      dodgeNo(e.clientX, e.clientY);
    }
  });

  moneyArena.addEventListener(
    "touchmove",
    (e) => {
      if (dodgeCount === 0) return;
      const t = e.touches && e.touches[0];
      if (!t) return;
      const r = btnMoneyNo.getBoundingClientRect();
      if (Math.hypot(t.clientX - (r.left + r.width / 2), t.clientY - (r.top + r.height / 2)) < 84) {
        dodgeNo(t.clientX, t.clientY);
      }
    },
    { passive: true }
  );

  btnMoneyYes.addEventListener("click", () => {
    moneyQuestionView.classList.add("hidden");
    moneyRevealView.classList.remove("hidden");
    launchConfetti(85, 0.5);
  });

  // Copy OPAY Account — REQUIRED before moving to the next page!
  const ACCOUNT_NUMBER = "7069264849";
  $("#btn-copy-account").addEventListener("click", async () => {
    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(ACCOUNT_NUMBER);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      const tmp = document.createElement("textarea");
      tmp.value = ACCOUNT_NUMBER;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      try {
        document.execCommand("copy");
        copied = true;
      } catch {
        copied = false;
      }
      document.body.removeChild(tmp);
    }

    // Unlock the Continue button now that they copied the account number
    state.accountCopied = true;
    btnMoneyContinue.disabled = false;
    btnMoneyContinue.classList.remove("btn-locked");
    btnMoneyContinue.textContent = "SHOW ME THE CAKE →";
    copyGateNote.textContent = "Account copied! You can now continue to the cake.";
    copyGateNote.classList.add("unlocked");

    $("#copy-label").textContent = copied ? "COPIED!" : "7069264849";
    showToast("Account 7069264849 (OPAY) copied!");
    setTimeout(() => {
      $("#copy-label").textContent = "COPY NUMBER";
    }, 2200);
  });

  btnMoneyContinue.addEventListener("click", () => {
    if (!state.accountCopied) {
      showToast("Please copy the account number first!");
      return;
    }
    goToStep(5);
  });

  // -------------------- Save Wish to Netlify Database --------------------
  async function saveWishToDatabase() {
    if (state.savedToDb) return true;
    const statusEl = $("#save-status-msg");
    statusEl.textContent = "Sending your wish to Flourish...";

    const payload = {
      viewerName: state.viewerName,
      relationship: state.relationship,
      wishText: state.wish,
      stamps: state.stamps,
      threeWords: state.words,
      pledgedMoney: true,
    };

    try {
      const res = await fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.savedToDb = true;
      statusEl.textContent = "DONE! Your wish has been delivered privately to Flourish!";
      return true;
    } catch (err) {
      console.warn("Database save error:", err);
      statusEl.textContent = "Candles lit! Your birthday pass is ready below.";
      return false;
    }
  }

  // -------------------- Screen 5: Interactive Birthday Cake --------------------
  const interactiveCake = $("#interactive-cake");
  const cakeTapPill = $("#cake-tap-pill");
  const cakeHeadline = $("#cake-headline");
  const cakeSubtext = $("#cake-subtext");
  const cakeAfterActions = $("#cake-after-actions");

  interactiveCake.addEventListener("click", async () => {
    if (state.cakeLit) {
      launchConfetti(55, 0.45);
      AudioEngine.fanfare();
      return;
    }
    state.cakeLit = true;
    interactiveCake.classList.add("lit");
    cakeTapPill.textContent = "CANDLES LIT!";
    cakeHeadline.textContent = "HAPPY BIRTHDAY FLOURISH!";
    cakeSubtext.textContent = "The candles are blazing and the party is officially ON!";
    cakeAfterActions.classList.remove("hidden");

    AudioEngine.fanfare();
    launchConfetti(140, 0.45);
    setTimeout(() => launchConfetti(80, 0.35), 350);

    await saveWishToDatabase();
  });

  $("#btn-to-keepsake").addEventListener("click", () => {
    goToStep(6);
    launchConfetti(70, 0.4);
  });

  // -------------------- Screen 6: VIP Postcard & PNG Export --------------------
  function renderPostcard() {
    $("#postcard-wish-text").textContent = state.wish || "Wishing you the happiest birthday ever!";
    $("#postcard-from-name").textContent = state.viewerName || "Friend";

    const relEl = $("#postcard-rel-badge");
    relEl.textContent = state.relationship || "";
    relEl.style.display = state.relationship ? "inline" : "none";

    const stampsWrap = $("#postcard-stamps");
    stampsWrap.innerHTML = "";
    state.stamps.forEach((s) => {
      const span = document.createElement("span");
      span.className = "postcard-stamp-pill";
      span.textContent = s;
      stampsWrap.appendChild(span);
    });

    const wordsWrap = $("#postcard-words-list");
    wordsWrap.innerHTML = "";
    state.words.filter(Boolean).forEach((w) => {
      const span = document.createElement("span");
      span.className = "word-badge";
      span.textContent = w;
      wordsWrap.appendChild(span);
    });

    const lines = [
      `*Celebrating with Flourish on his special day!*`,
      ``,
      `I wish him ...`,
      `${state.wish}`,
      ``,
      `*Flourish in 3 words:* ${state.words.join(" • ")}`,
      `*From:* ${state.viewerName}${state.relationship ? ` (${state.relationship})` : ""}`,
    ];
    if (state.stamps.length) lines.push(`*Vibes:* ${state.stamps.join(", ")}`);
    lines.push(``, `celebrate-my-bday-with-me.netlify.app`);

    $("#btn-share-whatsapp").setAttribute(
      "href",
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`
    );
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawCoverImage(c, img, x, y, w, h, radius) {
    c.save();
    roundRect(c, x, y, w, h, radius);
    c.clip();

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = w / h;
    let drawW, drawH, offsetX, offsetY;

    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
      offsetX = x - (drawW - w) / 2;
      offsetY = y;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      offsetX = x;
      // Bias crop toward top (18%) so portrait face is centered cleanly
      offsetY = y - (drawH - h) * 0.18;
    }

    c.drawImage(img, offsetX, offsetY, drawW, drawH);
    c.restore();
  }

  async function downloadPostcardPNG() {
    const W = 1080;
    const H = 760;
    const cnv = document.createElement("canvas");
    cnv.width = W;
    cnv.height = H;
    const c = cnv.getContext("2d");

    // Background
    c.fillStyle = "#1C0B38";
    c.fillRect(0, 0, W, H);

    // Card hard shadow
    c.fillStyle = "#FF1F8F";
    roundRect(c, 54, 54, W - 92, H - 92, 34);
    c.fill();

    // Main card surface
    c.fillStyle = "#FFFDF5";
    roundRect(c, 38, 38, W - 92, H - 92, 34);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 8;
    c.stroke();

    // Top headline: "Celebrating with Flourish on his special day!"
    c.fillStyle = "#120624";
    c.font = "bold 32px 'Bungee', sans-serif";
    c.fillText("Celebrating with Flourish", 80, 114);
    c.fillStyle = "#FF1F8F";
    c.fillText("on his special day!", 80, 156);

    // VIP Badge top-right
    c.save();
    c.translate(W - 156, 120);
    c.rotate(0.08);
    c.fillStyle = "#D4FF00";
    roundRect(c, -62, -38, 124, 76, 14);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = "#120624";
    c.font = "bold 20px 'Bungee', sans-serif";
    c.textAlign = "center";
    c.fillText("★ VIP", 0, -4);
    c.fillText("PASS", 0, 22);
    c.restore();

    // Divider
    c.strokeStyle = "#120624";
    c.lineWidth = 4;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.moveTo(80, 184);
    c.lineTo(W - 96, 184);
    c.stroke();
    c.setLineDash([]);

    // Left Portrait Frame (alternating photo!)
    const photoX = 80;
    const photoY = 212;
    const photoW = 265;
    const photoH = 340;

    c.fillStyle = "#120624";
    roundRect(c, photoX + 8, photoY + 8, photoW, photoH, 20);
    c.fill();

    c.fillStyle = "#FFE600";
    roundRect(c, photoX, photoY, photoW, photoH, 20);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 6;
    c.stroke();

    const portraitImg = await loadImage(state.cardPhoto);
    if (portraitImg) {
      drawCoverImage(c, portraitImg, photoX + 10, photoY + 10, photoW - 20, photoH - 20, 12);
      c.strokeStyle = "#120624";
      c.lineWidth = 3.5;
      roundRect(c, photoX + 10, photoY + 10, photoW - 20, photoH - 20, 12);
      c.stroke();
    }

    // Right column: "I wish him ..." + Exact Wish Text
    const textX = 384;
    const textMaxW = W - textX - 96;

    c.fillStyle = "#FF1F8F";
    c.font = "bold 24px 'Syne', 'Space Grotesk', sans-serif";
    c.fillText("I wish him ...", textX, 246);

    c.fillStyle = "#120624";
    c.font = "bold 28px 'Space Grotesk', sans-serif";
    const wishRaw = state.wish || "Wishing you the happiest birthday ever!";
    const nextY = drawWrapped(c, wishRaw, textX, 294, textMaxW, 38, 6);

    // 3 Words Pill Box
    const wordsY = Math.max(nextY + 26, 466);
    c.fillStyle = "#F5F0FF";
    roundRect(c, textX, wordsY, textMaxW, 86, 16);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 4;
    c.stroke();

    c.fillStyle = "#2E3BFF";
    c.font = "bold 16px 'Space Grotesk', sans-serif";
    c.fillText("FLOURISH IN 3 WORDS", textX + 20, wordsY + 30);

    c.fillStyle = "#FF1F8F";
    c.font = "bold 23px 'Bungee', sans-serif";
    c.fillText(state.words.filter(Boolean).join(" • "), textX + 20, wordsY + 66);

    // Footer Divider
    c.strokeStyle = "#120624";
    c.lineWidth = 3.5;
    c.setLineDash([10, 8]);
    c.beginPath();
    c.moveTo(80, H - 148);
    c.lineTo(W - 96, H - 148);
    c.stroke();
    c.setLineDash([]);

    // Footer From & Perks
    c.fillStyle = "#120624";
    c.font = "bold 18px 'Space Grotesk', sans-serif";
    c.fillText("FROM", 80, H - 114);

    c.font = "bold 30px 'Bungee', sans-serif";
    const fromTxt = state.relationship ? `${state.viewerName} • ${state.relationship}` : state.viewerName;
    c.fillText(fromTxt, 80, H - 78);

    c.fillStyle = "#120624";
    c.font = "bold 20px 'Space Grotesk', sans-serif";
    c.textAlign = "right";
    c.fillText("★ BLESSED  •  ✦ CAKE LIT", W - 96, H - 82);

    const a = document.createElement("a");
    a.download = `Celebrating-with-Flourish-${(state.viewerName || "friend").replace(/\s+/g, "-")}.png`;
    a.href = cnv.toDataURL("image/png");
    a.click();
    showToast("Postcard downloaded!");
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawWrapped(c, text, x, y, maxW, lh, maxLines) {
    const words = text.split(/\s+/);
    let line = "";
    let count = 0;
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (c.measureText(test).width > maxW && line) {
        c.fillText(line, x, cy);
        line = words[i];
        cy += lh;
        count++;
        if (count >= maxLines - 1) {
          const rest = words.slice(i).join(" ");
          c.fillText(rest.length > 42 ? `${rest.slice(0, 39)}...` : rest, x, cy);
          return cy;
        }
      } else {
        line = test;
      }
    }
    if (line) c.fillText(line, x, cy);
    return cy;
  }

  $("#btn-download-card").addEventListener("click", downloadPostcardPNG);

  // -------------------- Replay --------------------
  $("#btn-replay").addEventListener("click", () => {
    state.viewerName = "";
    state.relationship = "";
    state.wish = "";
    state.stamps = [];
    state.words = ["", "", ""];
    state.accountCopied = false;
    state.cakeLit = false;
    state.savedToDb = false;

    nameInput.value = "";
    wishInput.value = "";
    wishCount.textContent = "0";
    wordInputs.forEach((i) => (i.value = ""));
    $$(".pill-btn.selected").forEach((p) => p.classList.remove("selected"));

    // Reset Screen 4 (Money + Mandatory Copy Gate)
    moneyQuestionView.classList.remove("hidden");
    moneyRevealView.classList.add("hidden");
    dodgeCount = 0;
    btnMoneyNo.classList.remove("dodging");
    btnMoneyNo.style.left = "";
    btnMoneyNo.style.top = "";
    btnMoneyNo.textContent = "NO";
    btnMoneyYes.style.transform = "";
    moneyHint.textContent = "Go ahead, try clicking NO...";

    btnMoneyContinue.disabled = true;
    btnMoneyContinue.classList.add("btn-locked");
    btnMoneyContinue.textContent = "COPY ACCOUNT FIRST TO CONTINUE";
    copyGateNote.textContent = "Copy the account number above to unlock the next page.";
    copyGateNote.classList.remove("unlocked");

    // Reset Screen 5 (Cake)
    interactiveCake.classList.remove("lit");
    cakeTapPill.textContent = "TAP TO LIGHT";
    cakeHeadline.textContent = "TAP THE CAKE TO LIGHT IT UP!";
    cakeSubtext.innerHTML =
      'Light Flourish\'s disco birthday cake, <span class="viewer-name-slot">friend</span> — this also delivers your wish directly to Flourish!';
    cakeAfterActions.classList.add("hidden");

    syncViewerName();
    goToStep(1);
  });
})();
