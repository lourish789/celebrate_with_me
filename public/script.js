/* =========================================================
   CELEBRATE MY BDAY WITH ME — Interactive Logic + Bday Song
   ========================================================= */

(() => {
  "use strict";

  const state = {
    currentStep: 1,
    viewerName: "",
    relationship: "",
    wish: "",
    stamps: [],
    words: ["", "", ""],
    cakeLit: false,
    savedToDb: false,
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
    if (stepNum === 6) {
      renderPostcard();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================================
  // WEB AUDIO POLYPHONIC "HAPPY BIRTHDAY" BACKGROUND SONG
  // =========================================================
  const musicBtn = $("#btn-music-toggle");
  const musicLabel = $("#music-label");

  const BirthdaySynth = (() => {
    let audioCtx = null;
    let isPlaying = false;
    let stepIndex = 0;
    let timerId = null;

    // Frequencies (Hz) in Key of C / G-pickup
    const N = {
      C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23,
      G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88,
      C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
      C3: 130.81, F3: 174.61, G3: 196.00, A3: 220.00,
    };

    // Full "Happy Birthday to You" melody: [melodyFreq, beats, chordFreqs]
    const SONG = [
      // Happy birthday to you
      [N.G4, 0.75, [N.C3, N.E4]],
      [N.G4, 0.25, null],
      [N.A4, 1.0,  [N.C3, N.E4, N.G4]],
      [N.G4, 1.0,  null],
      [N.C5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.B4, 2.0,  [N.G3, N.D4, N.G4]],
      // Happy birthday to you
      [N.G4, 0.75, [N.G3, N.D4]],
      [N.G4, 0.25, null],
      [N.A4, 1.0,  [N.G3, N.D4, N.F4]],
      [N.G4, 1.0,  null],
      [N.D5, 1.0,  [N.G3, N.B4]],
      [N.C5, 2.0,  [N.C3, N.E4, N.G4]],
      // Happy birthday dear Flourish
      [N.G4, 0.75, [N.C3, N.E4]],
      [N.G4, 0.25, null],
      [N.G5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.E5, 1.0,  null],
      [N.C5, 1.0,  [N.F3, N.A3, N.C4]],
      [N.B4, 1.0,  null],
      [N.A4, 1.5,  [N.F3, N.A3, N.C4]],
      // Pause
      [0,    0.5,  null],
      // Happy birthday to you!
      [N.F5, 0.75, [N.F3, N.A3, N.C4]],
      [N.F5, 0.25, null],
      [N.E5, 1.0,  [N.C3, N.E4, N.G4]],
      [N.C5, 1.0,  null],
      [N.D5, 1.0,  [N.G3, N.B4]],
      [N.C5, 2.2,  [N.C3, N.E4, N.G4]],
      // Gentle rest before loop
      [0,    1.2,  null],
    ];

    const BEAT_MS = 420;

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

    function playTone(freq, durationSec, type, volume, delaySec = 0) {
      if (!audioCtx || !freq) return;
      const now = audioCtx.currentTime + delaySec;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.03);
    }

    function scheduleNext() {
      if (!isPlaying) return;
      const [freq, beats, chord] = SONG[stepIndex];
      const durMs = beats * BEAT_MS;
      const durSec = Math.max(0.18, durMs / 1000);

      if (freq > 0) {
        // Warm music-box / synth lead
        playTone(freq, durSec * 1.15, "triangle", 0.12);
        // Subtle sparkly overtone
        playTone(freq * 2, durSec * 0.65, "sine", 0.03);
      }
      if (chord) {
        chord.forEach((cf) => {
          playTone(cf, durSec * 1.4, "sine", 0.045);
        });
      }

      stepIndex = (stepIndex + 1) % SONG.length;
      timerId = setTimeout(scheduleNext, durMs);
    }

    function start() {
      if (isPlaying) return;
      if (!ensureCtx()) return;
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
      else start();
    }

    function fanfare() {
      if (!ensureCtx()) return;
      [N.C5, N.E5, N.G5, N.C5 * 2].forEach((f, idx) => {
        playTone(f, 0.38, "triangle", 0.14, idx * 0.08);
      });
    }

    function updateBtn() {
      musicBtn.classList.toggle("playing", isPlaying);
      musicBtn.setAttribute("aria-pressed", String(isPlaying));
      musicLabel.textContent = isPlaying ? "BDAY SONG: ON" : "PLAY BDAY SONG";
    }

    return { start, stop, toggle, fanfare, isRunning: () => isPlaying };
  })();

  musicBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    BirthdaySynth.toggle();
  });

  // Auto-start Happy Birthday song on the user's first interaction anywhere
  let autoStarted = false;
  function unlockMusicOnce() {
    if (autoStarted) return;
    autoStarted = true;
    BirthdaySynth.start();
    document.removeEventListener("pointerdown", unlockMusicOnce);
    document.removeEventListener("keydown", unlockMusicOnce);
  }
  document.addEventListener("pointerdown", unlockMusicOnce, { once: true });
  document.addEventListener("keydown", unlockMusicOnce, { once: true });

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
    BirthdaySynth.start();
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

  // -------------------- Screen 4: Money Question (Unclickable Runaway No) --------------------
  const moneyArena = $("#money-arena");
  const btnMoneyYes = $("#btn-money-yes");
  const btnMoneyNo = $("#btn-money-no");
  const moneyHint = $("#money-hint");
  const moneyQuestionView = $("#money-question-view");
  const moneyRevealView = $("#money-reveal-view");

  const NO_LABELS = ["NO", "WAIT—", "NICE TRY!", "TOO SLOW!", "CATCH ME!", "CLICK YES!"];
  const NO_HINTS = [
    "Haha! That NO button is strictly decorative today.",
    "Nice try! Flourish deserves a birthday alert.",
    "Not a chance! Just hit YES.",
    "You know you want to press YES.",
  ];

  let dodgeCount = 0;
  let lastDodge = 0;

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

  moneyArena.addEventListener("mousemove", (e) => {
    const r = btnMoneyNo.getBoundingClientRect();
    if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 78) {
      dodgeNo(e.clientX, e.clientY);
    }
  });

  moneyArena.addEventListener(
    "touchmove",
    (e) => {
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
    launchConfetti(90, 0.5);
    BirthdaySynth.fanfare();
  });

  // Copy OPAY Account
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
    $("#copy-label").textContent = copied ? "COPIED!" : "7069264849";
    showToast("Account 7069264849 (OPAY) copied!");
    setTimeout(() => {
      $("#copy-label").textContent = "COPY NUMBER";
    }, 2200);
  });

  // Straight to Birthday Cake (Screen 5)!
  $("#btn-money-continue").addEventListener("click", () => {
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
      BirthdaySynth.fanfare();
      return;
    }
    state.cakeLit = true;
    interactiveCake.classList.add("lit");
    cakeTapPill.textContent = "CANDLES LIT!";
    cakeHeadline.textContent = "HAPPY BIRTHDAY FLOURISH!";
    cakeSubtext.textContent = "The candles are blazing and the party is officially ON!";
    cakeAfterActions.classList.remove("hidden");

    BirthdaySynth.fanfare();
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
    $("#postcard-wish-text").textContent = `"${state.wish || "Wishing you the happiest birthday ever!"}"`;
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
      `*HAPPY BIRTHDAY, FLOURISH OLAIYA!*`,
      ``,
      `*Wish from ${state.viewerName}*${state.relationship ? ` (${state.relationship})` : ""}:`,
      `"${state.wish}"`,
      ``,
      `*Flourish in 3 words:* ${state.words.join(" • ")}`,
    ];
    if (state.stamps.length) lines.push(`*Vibes:* ${state.stamps.join(", ")}`);
    lines.push(``, `Candles lit on celebrate-my-bday-with-me.netlify.app!`);

    $("#btn-share-whatsapp").setAttribute(
      "href",
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`
    );
  }

  function downloadPostcardPNG() {
    const W = 1080;
    const H = 760;
    const cnv = document.createElement("canvas");
    cnv.width = W;
    cnv.height = H;
    const c = cnv.getContext("2d");

    // Acid-lime & electric neo-brutalist canvas
    c.fillStyle = "#1C0B38";
    c.fillRect(0, 0, W, H);

    // Card shadow
    c.fillStyle = "#FF1F8F";
    roundRect(c, 56, 56, W - 96, H - 96, 34);
    c.fill();

    // Main card
    c.fillStyle = "#FFFDF5";
    roundRect(c, 40, 40, W - 96, H - 96, 34);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 8;
    c.stroke();

    // Header
    c.fillStyle = "#2E3BFF";
    c.font = "bold 22px 'Space Grotesk', sans-serif";
    c.fillText("CELEBRATE MY BDAY WITH ME", 88, 114);

    c.fillStyle = "#120624";
    c.font = "bold 50px 'Bungee', sans-serif";
    c.fillText("FLOURISH OLAIYA", 88, 174);

    // VIP Stamp
    c.save();
    c.translate(W - 165, 130);
    c.rotate(0.1);
    c.fillStyle = "#D4FF00";
    roundRect(c, -66, -40, 132, 80, 14);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = "#120624";
    c.font = "bold 22px 'Bungee', sans-serif";
    c.textAlign = "center";
    c.fillText("★ VIP", 0, -4);
    c.fillText("PASS", 0, 24);
    c.restore();

    // Divider
    c.strokeStyle = "#120624";
    c.lineWidth = 4;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.moveTo(88, 210);
    c.lineTo(W - 104, 210);
    c.stroke();
    c.setLineDash([]);

    // Quote
    c.fillStyle = "#120624";
    c.font = "bold 32px 'Space Grotesk', sans-serif";
    const nextY = drawWrapped(c, `"${state.wish}"`, 88, 276, W - 196, 44, 5);

    // 3 Words box
    const wy = Math.max(nextY + 34, 468);
    c.fillStyle = "#F5F0FF";
    roundRect(c, 88, wy, W - 196, 94, 18);
    c.fill();
    c.strokeStyle = "#120624";
    c.lineWidth = 4;
    c.stroke();

    c.fillStyle = "#2E3BFF";
    c.font = "bold 18px 'Space Grotesk', sans-serif";
    c.fillText("FLOURISH IN 3 WORDS", 114, wy + 34);

    c.fillStyle = "#FF1F8F";
    c.font = "bold 28px 'Bungee', sans-serif";
    c.fillText(state.words.filter(Boolean).join("  •  "), 114, wy + 72);

    // Footer
    c.fillStyle = "#120624";
    c.font = "bold 20px 'Space Grotesk', sans-serif";
    c.fillText("FROM", 88, H - 122);

    c.font = "bold 34px 'Bungee', sans-serif";
    const fromTxt = state.relationship ? `${state.viewerName} • ${state.relationship}` : state.viewerName;
    c.fillText(fromTxt, 88, H - 82);

    c.fillStyle = "#120624";
    c.font = "bold 22px 'Space Grotesk', sans-serif";
    c.textAlign = "right";
    c.fillText("★ BLESSED  •  ✦ CAKE LIT", W - 104, H - 84);

    const a = document.createElement("a");
    a.download = `Flourish-VIP-Bday-Pass-${(state.viewerName || "friend").replace(/\s+/g, "-")}.png`;
    a.href = cnv.toDataURL("image/png");
    a.click();
    showToast("VIP Pass downloaded!");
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
          c.fillText(rest.length > 50 ? `${rest.slice(0, 47)}...` : rest, x, cy);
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
    state.cakeLit = false;
    state.savedToDb = false;

    nameInput.value = "";
    wishInput.value = "";
    wishCount.textContent = "0";
    wordInputs.forEach((i) => (i.value = ""));
    $$(".pill-btn.selected").forEach((p) => p.classList.remove("selected"));

    moneyQuestionView.classList.remove("hidden");
    moneyRevealView.classList.add("hidden");
    dodgeCount = 0;
    btnMoneyNo.classList.remove("dodging");
    btnMoneyNo.style.left = "";
    btnMoneyNo.style.top = "";
    btnMoneyNo.textContent = "NO";
    btnMoneyYes.style.transform = "";
    moneyHint.textContent = "Go ahead, try clicking NO...";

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
