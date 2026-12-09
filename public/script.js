/* =========================================================
   CELEBRATE MY BDAY WITH ME — logic, music, sing-along & card
   ========================================================= */

(() => {
  "use strict";

  // ---------------------------------------------------------
  // CONFIG
  // Set BIRTH_DATE (YYYY-MM-DD) to show an exact, live day count
  // everywhere. Left empty, the site proudly shows "9,000+".
  // ---------------------------------------------------------
  const BIRTH_DATE = "";
  const ACCOUNT_NUMBER = "7069264849";
  const PORTRAITS = ["images/flourish-1.jpg", "images/flourish-2.jpg"];

  const exactDays = (() => {
    if (!BIRTH_DATE) return null;
    const born = new Date(`${BIRTH_DATE}T00:00:00`);
    if (Number.isNaN(born.getTime())) return null;
    return Math.floor((Date.now() - born.getTime()) / 86400000) + 1; // the day of birth is Day 1
  })();
  const DAYS_TARGET = exactDays || 9000;
  const DAYS_LABEL = exactDays ? exactDays.toLocaleString("en-US") : "9,000+";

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
    voiceNoteBase64: "",
    voiceNoteMime: "",
    voicePreviewUrl: "",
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
    $("#postcard-photo").src = state.cardPhoto;
  }

  // =========================================================
  // DAYS STRONG COUNTER — "it all started from Day 1"
  // =========================================================
  $$(".js-days").forEach((el) => {
    el.textContent = DAYS_LABEL;
  });

  (function countUpDays() {
    const countEl = $("#days-count");
    const plusEl = $("#days-plus");
    if (exactDays) plusEl.hidden = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      countEl.textContent = DAYS_TARGET.toLocaleString("en-US");
      return;
    }
    const duration = 2400;
    const t0 = performance.now() + 350;
    function frame(now) {
      const p = Math.min(1, Math.max(0, (now - t0) / duration));
      const eased = 1 - Math.pow(1 - p, 4);
      countEl.textContent = Math.max(1, Math.round(eased * DAYS_TARGET)).toLocaleString("en-US");
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();

  // =========================================================
  // AUDIO ENGINE — Web Audio with look-ahead scheduling
  //  • "birthday": lively full-band "Happy Birthday Flourish"
  //    (bass, chord stabs, kick, claps, hats, Hip-Hip-Hooray tag,
  //    key change every other chorus) + sing-along lyrics
  //  • "serenade": Schubert — Ständchen (D. 957 No. 4)
  // =========================================================
  const AudioEngine = (() => {
    let ac = null;
    let master = null;
    let wet = null;
    let noiseBuf = null;
    let playing = false;
    let trackName = "ost";
    let timer = null;
    let evIdx = 0;
    let loopStart = 0;
    let loopNo = 0;
    const bgAudio = $("#bg-ost");
    let ostFileAvailable = null; // null = unknown, true = mp3 loaded, false = fallback synth
    if (bgAudio) {
      bgAudio.volume = 0.34;
      bgAudio.addEventListener("canplaythrough", () => {
        ostFileAvailable = true;
      });
      bgAudio.addEventListener("error", () => {
        ostFileAvailable = false;
      });
    }
    const pendingLyrics = new Set();
    const lyricListeners = [];
    const trackListeners = [];

    const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    // ---------- HAPPY BIRTHDAY FLOURISH (3/4, C major → D major) ----------
    // [midi, beats, lyric line, syllable]
    const BDAY_MELODY = [
      [67, 0.75, 0, "Hap-"], [67, 0.25, 0, "py"], [69, 1, 0, "birth-"], [67, 1, 0, "day"], [72, 1, 0, "to"], [71, 2, 0, "you"],
      [67, 0.75, 1, "Hap-"], [67, 0.25, 1, "py"], [69, 1, 1, "birth-"], [67, 1, 1, "day"], [74, 1, 1, "to"], [72, 2, 1, "you"],
      [67, 0.75, 2, "Hap-"], [67, 0.25, 2, "py"], [79, 1, 2, "birth-"], [76, 1, 2, "day"], [72, 1, 2, "dear"], [71, 1, 2, "Flou-"], [69, 1, 2, "rish!"],
      [77, 0.75, 3, "Hap-"], [77, 0.25, 3, "py"], [76, 1, 3, "birth-"], [72, 1, 3, "day"], [74, 1, 3, "to"], [72, 3, 3, "you!"],
      [79, 1, 4, "Hip"], [79, 1, 4, "hip"], [83, 1, 4, "HOO-"], [84, 2, 4, "RAY!"],
    ];

    const LYRICS = [];
    BDAY_MELODY.forEach(([, , line, syl]) => {
      (LYRICS[line] = LYRICS[line] || []).push(syl);
    });

    const CHORDS = {
      C: { root: 48, notes: [60, 64, 67] },
      G7: { root: 43, notes: [59, 62, 65, 67] },
      C7: { root: 48, notes: [60, 64, 67, 70] },
      F: { root: 41, notes: [60, 65, 69] },
    };
    // Bar k starts on beat 3k-2 (the song opens on a pickup).
    const BAR_CHORDS = {
      1: "C", 2: "G7", 3: "G7", 4: "C", 5: "C7", 6: "F",
      7: ["C", "C", "G7"], 8: "C", 9: ["F", "F", "G7"], 10: "C", 11: "G7",
    };

    function buildBirthday() {
      const LENGTH = 33;
      const ev = [];
      let b = 0;
      const posInLine = {};
      BDAY_MELODY.forEach(([m, d, line]) => {
        posInLine[line] = (posInLine[line] ?? -1) + 1;
        ev.push({ b, kind: "lead", m, d, line, pos: posInLine[line] });
        b += d;
      });

      // Pickup beat (bar 0, beat 3)
      ev.push({ b: 0, kind: "bass", m: 43, d: 0.9 }, { b: 0, kind: "hat" }, { b: 0.5, kind: "hat", soft: true });

      for (let bar = 1; bar <= 11; bar++) {
        const s = 3 * bar - 2;
        const spec = BAR_CHORDS[bar];
        const perBeat = Array.isArray(spec) ? spec : [spec, spec, spec];
        for (let k = 0; k < 3; k++) {
          const beat = s + k;
          if (beat >= LENGTH) break;
          const ch = CHORDS[perBeat[k]];
          if (k === 0) {
            ev.push({ b: beat, kind: "kick" }, { b: beat, kind: "bass", m: ch.root, d: 0.9 });
          } else {
            ev.push({ b: beat, kind: "stab", notes: ch.notes, d: 0.35 });
          }
          if (k === 1) ev.push({ b: beat, kind: "bass", m: ch.root + 7, d: 0.5, soft: true });
          if (k === 2) {
            ev.push({ b: beat, kind: "clap" }, { b: beat + 0.5, kind: "bass", m: ch.root + 12, d: 0.4, soft: true });
          }
          ev.push({ b: beat, kind: "hat" }, { b: beat + 0.5, kind: "hat", soft: true });
        }
      }

      // Hip-hip-HOORAY tag: crash, big chord, snare fill, clap build-up
      ev.push({ b: 28, kind: "crash" }, { b: 28, kind: "stab", notes: [60, 64, 67, 72], d: 1.6 });
      [29, 29.5, 30, 30.25, 30.5, 30.75].forEach((x) => ev.push({ b: x, kind: "snare" }));
      [31.5, 32, 32.25, 32.5, 32.75].forEach((x) => ev.push({ b: x, kind: "clap" }));

      ev.sort((a, z) => a.b - z.b);
      return { bpm: 168, length: LENGTH, events: ev, transpose: (n) => (n % 2 === 1 ? 2 : 0) };
    }

    // ---------- COOL AMBIENT SOUNDTRACK (fallback if audio/to-be-daegil.mp3 isn't added yet) ----------
    const N = {
      D2: 73.42, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0,
      A3: 220.0, Bb3: 233.08, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0,
      A4: 440.0, Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46,
    };
    // Noble, cool, cinematic D-minor OST progression (repeats seamlessly at mellow volume)
    const DAEGIL_AMBIENT = [
      [0, 1.5, [N.D2, N.A2, N.D3, N.F3]],
      [N.A4, 1.5, [N.D3, N.A3]],
      [N.G4, 0.5, null],
      [N.F4, 1.0, [N.Bb2, N.F3, N.D4]],
      [N.E4, 1.0, null],
      [N.D4, 2.0, [N.Bb2, N.F3, N.A3]],

      [N.F4, 1.0, [N.G2, N.D3, N.Bb3]],
      [N.G4, 1.0, null],
      [N.A4, 1.5, [N.A2, N.E3, N.A3]],
      [N.C5, 0.5, null],
      [N.D5, 2.0, [N.D2, N.A2, N.F3]],

      [N.E5, 1.0, [N.C3, N.G3, N.C4]],
      [N.D5, 1.0, null],
      [N.C5, 1.5, [N.F3, N.A3, N.C4]],
      [N.A4, 0.5, null],
      [N.G4, 1.5, [N.G2, N.D3, N.Bb3]],
      [N.F4, 0.5, null],
      [N.E4, 1.5, [N.A2, N.E3, N.A3]],
      [N.D4, 2.5, [N.D2, N.A2, N.D3, N.F3]],
      [0, 1.0, null],
    ];

    function buildOstFallback() {
      const ev = [];
      let b = 0;
      DAEGIL_AMBIENT.forEach(([f, d, chord]) => {
        if (f) ev.push({ b, kind: "slead", f, d });
        if (chord) ev.push({ b, kind: "spad", fs: chord, d });
        b += d;
      });
      return { bpm: 84, length: b, events: ev, transpose: () => 0 };
    }

    const TRACKS = { birthday: buildBirthday(), ost: buildOstFallback() };
    const TRACK_LABELS = { birthday: "HAPPY BDAY FLOURISH", ost: "TO BE DAEGIL" };

    // ---------- Synth plumbing ----------
    function ensureCtx() {
      if (!ac) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        ac = new Ctx();

        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 4;
        comp.connect(ac.destination);

        master = ac.createGain();
        master.gain.value = 0.85;
        master.connect(comp);

        const reverb = ac.createConvolver();
        const len = Math.floor(ac.sampleRate * 2.2);
        const ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = ir.getChannelData(ch);
          for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        }
        reverb.buffer = ir;
        wet = ac.createGain();
        wet.gain.value = 0.28;
        wet.connect(reverb);
        reverb.connect(comp);

        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const nd = noiseBuf.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    }

    function envelope(g, t, peak, attack, dur) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.02, dur));
    }

    function tone(type, f, t, dur, peak, attack = 0.01, dest = master, detune = 0) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (detune) o.detune.setValueAtTime(detune, t);
      envelope(g, t, peak, attack, dur);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    function filtered(type, freq, t, endFreq, dur) {
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t);
      if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      f.connect(master);
      return f;
    }

    function noise(t, dur, vol, type, freq, q = 1) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      envelope(g, t, vol, 0.002, dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + dur + 0.05);
    }

    const inst = {
      lead(f, t, dur) {
        const lp = filtered("lowpass", 3400, t, 1300, dur);
        lp.connect(wet);
        tone("square", f, t, dur * 1.05, 0.06, 0.01, lp);
        tone("triangle", f, t, dur * 1.1, 0.13, 0.01, lp);
        tone("sine", f * 2, t, dur * 0.5, 0.03, 0.01);
      },
      bass(f, t, dur, soft) {
        const v = soft ? 0.13 : 0.22;
        tone("triangle", f, t, dur, v, 0.006);
        tone("sine", f / 2, t, dur, v * 0.7, 0.006);
      },
      stab(fs, t, dur) {
        const lp = filtered("lowpass", 2400, t, 700, dur);
        fs.forEach((f) => {
          tone("sawtooth", f, t, dur, 0.022, 0.004, lp, -7);
          tone("sawtooth", f, t, dur, 0.022, 0.004, lp, 7);
        });
      },
      kick(t) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.55, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + 0.4);
      },
      clap(t) {
        [0, 0.011, 0.022].forEach((d, i) => noise(t + d, i === 2 ? 0.16 : 0.03, 0.2, "bandpass", 1400, 0.8));
      },
      hat(t, soft) {
        noise(t, 0.045, soft ? 0.035 : 0.065, "highpass", 7500);
      },
      snare(t) {
        noise(t, 0.12, 0.17, "bandpass", 2200, 0.7);
        tone("triangle", 190, t, 0.08, 0.1, 0.002);
      },
      crash(t) {
        noise(t, 1.3, 0.11, "highpass", 5000);
      },
      slead(f, t, dur) {
        const g = ac.createGain();
        g.gain.value = 1;
        g.connect(master);
        g.connect(wet);
        tone("sine", f, t, dur * 1.35, 0.11, 0.05, g);
        tone("triangle", f, t, dur * 1.15, 0.035, 0.06, g);
      },
      spad(fs, t, dur) {
        fs.forEach((f, i) => tone("sine", f, t + i * 0.025, dur * 1.65, 0.036, 0.04));
      },
    };

    function play(ev, t, spb, tr) {
      const dur = (ev.d || 0.25) * spb;
      const st = (m) => midiHz(m + tr);
      switch (ev.kind) {
        case "lead":
          inst.lead(st(ev.m), t, Math.max(0.16, dur * 0.95));
          queueLyric(ev.line, ev.pos, t);
          break;
        case "bass": inst.bass(st(ev.m), t, dur, ev.soft); break;
        case "stab": inst.stab(ev.notes.map(st), t, dur); break;
        case "kick": inst.kick(t); break;
        case "clap": inst.clap(t); break;
        case "hat": inst.hat(t, ev.soft); break;
        case "snare": inst.snare(t); break;
        case "crash": inst.crash(t); break;
        case "slead": inst.slead(ev.f, t, Math.max(0.18, dur)); break;
        case "spad": inst.spad(ev.fs, t, Math.max(0.18, dur)); break;
        default: break;
      }
    }

    function queueLyric(line, pos, t) {
      const id = setTimeout(() => {
        pendingLyrics.delete(id);
        lyricListeners.forEach((fn) => fn(line, pos));
      }, Math.max(0, (t - ac.currentTime) * 1000));
      pendingLyrics.add(id);
    }

    function clearLyrics() {
      pendingLyrics.forEach((id) => clearTimeout(id));
      pendingLyrics.clear();
    }

    function tick() {
      const tr = TRACKS[trackName];
      const spb = 60 / tr.bpm;
      const horizon = ac.currentTime + 0.2;
      for (let guard = 0; guard < 400; guard++) {
        const ev = tr.events[evIdx];
        const t = loopStart + ev.b * spb;
        if (t > horizon) break;
        if (t >= ac.currentTime - 0.03) play(ev, t, spb, tr.transpose(loopNo));
        evIdx += 1;
        if (evIdx >= tr.events.length) {
          evIdx = 0;
          loopStart += tr.length * spb;
          loopNo += 1;
        }
      }
    }

    function restartClock() {
      clearInterval(timer);
      clearLyrics();
      evIdx = 0;
      loopNo = 0;
      loopStart = ac.currentTime + 0.08;
      timer = setInterval(tick, 40);
      tick();
    }

    function notify() {
      trackListeners.forEach((fn) => fn(trackName, playing));
    }

    function stopOstMp3() {
      if (bgAudio && !bgAudio.paused) {
        bgAudio.pause();
      }
    }

    function playCurrentTrack() {
      clearInterval(timer);
      clearLyrics();

      if (trackName === "ost" && bgAudio && ostFileAvailable !== false) {
        bgAudio.volume = 0.34;
        const p = bgAudio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            ostFileAvailable = false;
            if (playing && trackName === "ost") restartClock();
          });
        }
        return;
      }

      stopOstMp3();
      restartClock();
    }

    function start(name = trackName) {
      if (!ensureCtx()) return;
      const changed = name !== trackName;
      trackName = name;
      if (playing && !changed) return notify();
      playing = true;
      playCurrentTrack();
      notify();
    }

    function stop() {
      playing = false;
      clearInterval(timer);
      clearLyrics();
      stopOstMp3();
      notify();
    }

    function restart(name = trackName) {
      if (!ensureCtx()) return;
      trackName = name;
      playing = true;
      playCurrentTrack();
      notify();
    }

    function setTrack(name) {
      if (name === trackName) return;
      trackName = name;
      if (playing) playCurrentTrack();
      notify();
    }

    function fanfare() {
      if (!ensureCtx()) return;
      [72, 76, 79, 84].forEach((m, i) => inst.lead(midiHz(m), ac.currentTime + i * 0.075, 0.36));
    }

    return {
      start,
      stop,
      restart,
      setTrack,
      fanfare,
      toggle: () => (playing ? stop() : start()),
      switchTrack: () => start(trackName === "birthday" ? "ost" : "birthday"),
      onLyric: (fn) => lyricListeners.push(fn),
      onChange: (fn) => trackListeners.push(fn),
      label: (name) => TRACK_LABELS[name],
      get track() { return trackName; },
      get isPlaying() { return playing; },
      LYRICS,
    };
  })();

  const musicBtn = $("#btn-music-toggle");
  const musicLabel = $("#music-label");

  AudioEngine.onChange((name, playing) => {
    musicBtn.classList.toggle("playing", playing);
    musicBtn.setAttribute("aria-pressed", String(playing));
    musicLabel.textContent = playing ? AudioEngine.label(name) : "PLAY MUSIC";
  });

  musicBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    autoStarted = true;
    AudioEngine.toggle();
  });

  $("#btn-music-switch").addEventListener("click", (e) => {
    e.stopPropagation();
    autoStarted = true;
    AudioEngine.switchTrack();
    showToast(`Now playing: ${AudioEngine.label(AudioEngine.track)}`);
  });

  // Background OST ("To Be Daegil") everywhere by default; lively Happy Birthday ONLY on the Cake (Screen 5).
  const trackForStep = (step) => (step === 5 ? "birthday" : "ost");

  // Start the music on the first user gesture (browsers block autoplay)
  let autoStarted = false;
  function unlockMusicOnce(e) {
    // Let the music buttons handle their own first click (otherwise start + toggle = silence)
    if (e && e.target && e.target.closest && e.target.closest(".music-group")) return;
    document.removeEventListener("pointerdown", unlockMusicOnce);
    document.removeEventListener("keydown", unlockMusicOnce);
    if (autoStarted) return;
    autoStarted = true;
    AudioEngine.start(trackForStep(state.currentStep));
  }
  document.addEventListener("pointerdown", unlockMusicOnce);
  document.addEventListener("keydown", unlockMusicOnce);

  // =========================================================
  // SING-ALONG KARAOKE
  // =========================================================
  const karaokeEl = $("#karaoke");
  const karaokeLine = $("#karaoke-line");
  const karaokeNext = $("#karaoke-next");
  const lineText = (syls) => syls.map((s) => (s.endsWith("-") ? s.slice(0, -1) : `${s} `)).join("").trim();

  function renderKaraoke(line, pos) {
    const syls = AudioEngine.LYRICS[line];
    karaokeLine.textContent = "";
    syls.forEach((s, i) => {
      const span = document.createElement("span");
      span.className = `syl${i < pos ? " sung" : ""}${i === pos ? " now" : ""}`;
      span.textContent = s.endsWith("-") ? s.slice(0, -1) : `${s} `;
      karaokeLine.appendChild(span);
    });
    karaokeNext.textContent = lineText(AudioEngine.LYRICS[(line + 1) % AudioEngine.LYRICS.length]);
  }

  AudioEngine.onLyric((line, pos) => {
    if (state.currentStep !== 5 || karaokeEl.classList.contains("hidden")) return;
    renderKaraoke(line, pos);
    const isHooray = line === AudioEngine.LYRICS.length - 1 && pos === AudioEngine.LYRICS[line].length - 1;
    if (isHooray) {
      launchConfetti(60, 0.4);
      launchFireworks(3);
    }
  });

  // =========================================================
  // NAVIGATION
  // =========================================================
  const topBackBtn = $("#btn-top-back");

  topBackBtn.addEventListener("click", () => {
    if (state.currentStep === 4 && !moneyRevealView.classList.contains("hidden")) {
      moneyRevealView.classList.add("hidden");
      moneyQuestionView.classList.remove("hidden");
      resetMoneyNoPosition();
      return;
    }
    if (state.currentStep > 1) goToStep(state.currentStep - 1);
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

    topBackBtn.classList.toggle("hidden", !(stepNum >= 2 && stepNum <= 5));

    if (stepNum === 4 && !moneyQuestionView.classList.contains("hidden")) resetMoneyNoPosition();

    AudioEngine.setTrack(trackForStep(stepNum));

    if (stepNum === 6) {
      pickAlternatingPortrait();
      renderPostcard();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================================
  // CONFETTI + FIREWORKS ENGINE
  // =========================================================
  const confettiCanvas = $("#confetti-canvas");
  const ctx = confettiCanvas.getContext("2d");
  let particles = [];
  let confettiAnimId = null;
  const CONFETTI_COLORS = ["#FF1F8F", "#D4FF00", "#00F0FF", "#FFE600", "#FF5C00", "#2E3BFF"];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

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
        color: pick(CONFETTI_COLORS),
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 14,
        gravity: 0.25 + Math.random() * 0.1,
        friction: 0.99,
        opacity: 1,
        shape: Math.random() > 0.35 ? "rect" : "circle",
      });
    }
    if (!confettiAnimId) animateConfetti();
  }

  function launchFireworks(bursts = 4) {
    for (let b = 0; b < bursts; b++) {
      setTimeout(() => {
        const cx = window.innerWidth * (0.15 + Math.random() * 0.7);
        const cy = window.innerHeight * (0.12 + Math.random() * 0.3);
        const color = pick(CONFETTI_COLORS);
        const count = 48;
        for (let i = 0; i < count; i++) {
          const a = (Math.PI * 2 * i) / count + Math.random() * 0.1;
          const sp = 2.5 + Math.random() * 4;
          particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            size: 2.2 + Math.random() * 1.8,
            color: Math.random() > 0.25 ? color : "#FFFFFF",
            gravity: 0.06,
            friction: 0.975,
            opacity: 1,
            decay: 0.012 + Math.random() * 0.01,
            shape: "spark",
          });
        }
        if (!confettiAnimId) animateConfetti();
      }, b * 300);
    }
  }

  function animateConfetti() {
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    particles = particles.filter((p) => p.opacity > 0.02 && p.y < confettiCanvas.height + 40);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= p.friction;

      ctx.save();
      if (p.shape === "spark") {
        p.vy *= p.friction;
        p.opacity -= p.decay;
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      p.rotation += p.rotationSpeed;
      if (p.y > confettiCanvas.height * 0.78) p.opacity -= 0.025;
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

  // =========================================================
  // SCREEN 1 — NAME
  // =========================================================
  const nameInput = $("#viewer-name");
  const nameError = $("#error-name");

  $$("#relationship-pills .pill-btn").forEach((pill) => {
    pill.addEventListener("click", () => {
      const wasSelected = pill.classList.contains("selected");
      $$("#relationship-pills .pill-btn").forEach((p) => p.classList.remove("selected"));
      if (!wasSelected) pill.classList.add("selected");
      state.relationship = wasSelected ? "" : pill.dataset.value;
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
    launchConfetti(45, 0.55);
    goToStep(2);
  });

  nameInput.addEventListener("input", () => {
    if (nameInput.value.trim()) nameError.textContent = "";
  });

  // =========================================================
  // SCREEN 2 — WISH + VOICE NOTE RECORDER (up to 60s)
  // =========================================================
  const wishInput = $("#viewer-wish");
  const wishCount = $("#wish-char-count");
  const wishError = $("#error-wish");

  const voiceBox = $("#voice-box");
  const voiceTimerEl = $("#voice-timer");
  const btnVoiceRecord = $("#btn-voice-record");
  const btnVoiceStop = $("#btn-voice-stop");
  const voicePreview = $("#voice-preview");
  const voiceAudioPreview = $("#voice-audio-preview");
  const btnVoiceRerecord = $("#btn-voice-rerecord");
  const btnVoiceRemove = $("#btn-voice-remove");
  const voiceHint = $("#voice-hint");

  let mediaRecorder = null;
  let audioChunks = [];
  let recordTimer = null;
  let recordSeconds = 0;
  let musicWasPlayingBeforeRec = false;
  const MAX_RECORD_SECONDS = 60;

  function fmtSec(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function clearVoiceNote() {
    if (state.voicePreviewUrl) {
      URL.revokeObjectURL(state.voicePreviewUrl);
    }
    state.voiceNoteBase64 = "";
    state.voiceNoteMime = "";
    state.voicePreviewUrl = "";
    voiceAudioPreview.src = "";
    voicePreview.classList.add("hidden");
    btnVoiceRecord.classList.remove("hidden");
    btnVoiceStop.classList.add("hidden");
    voiceBox.classList.remove("recording");
    voiceTimerEl.textContent = "00:00 / 01:00";
    voiceHint.textContent = "Speak your mind — Flourish will hear it privately in the Wish Vault.";
  }

  function stopRecording() {
    clearInterval(recordTimer);
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
    }
    voiceBox.classList.remove("recording");
    btnVoiceStop.classList.add("hidden");
    if (musicWasPlayingBeforeRec) {
      AudioEngine.start(trackForStep(state.currentStep));
      musicWasPlayingBeforeRec = false;
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      voiceHint.textContent = "Voice recording isn't supported in this browser — type your wish above!";
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      musicWasPlayingBeforeRec = AudioEngine.isPlaying;
      if (musicWasPlayingBeforeRec) AudioEngine.stop();

      const mimeCandidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
      mediaRecorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      audioChunks = [];
      recordSeconds = 0;

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = mediaRecorder.mimeType || chosenMime || "audio/webm";
        const blob = new Blob(audioChunks, { type: mime });
        if (state.voicePreviewUrl) URL.revokeObjectURL(state.voicePreviewUrl);
        state.voicePreviewUrl = URL.createObjectURL(blob);
        state.voiceNoteMime = mime;
        voiceAudioPreview.src = state.voicePreviewUrl;
        voicePreview.classList.remove("hidden");
        btnVoiceRecord.classList.add("hidden");
        voiceHint.textContent = "Voice note recorded! Play it back or continue below.";
        wishError.textContent = "";

        const reader = new FileReader();
        reader.onloadend = () => {
          state.voiceNoteBase64 = typeof reader.result === "string" ? reader.result : "";
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorder.start();
      voiceBox.classList.add("recording");
      btnVoiceRecord.classList.add("hidden");
      btnVoiceStop.classList.remove("hidden");
      voicePreview.classList.add("hidden");
      voiceHint.textContent = "Recording... speak from the heart!";
      voiceTimerEl.textContent = "00:00 / 01:00";

      recordTimer = setInterval(() => {
        recordSeconds += 1;
        voiceTimerEl.textContent = `${fmtSec(recordSeconds)} / 01:00`;
        if (recordSeconds >= MAX_RECORD_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch {
      voiceHint.textContent = "Microphone access was blocked — allow mic permission or type your wish above.";
    }
  }

  btnVoiceRecord.addEventListener("click", startRecording);
  btnVoiceStop.addEventListener("click", stopRecording);
  btnVoiceRerecord.addEventListener("click", () => {
    clearVoiceNote();
    startRecording();
  });
  btnVoiceRemove.addEventListener("click", clearVoiceNote);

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
    if (mediaRecorder && mediaRecorder.state === "recording") {
      stopRecording();
    }
    const cleaned = wishInput.value.trim();
    if (!cleaned && !state.voiceNoteBase64) {
      wishError.textContent = "Write a birthday wish OR record a voice note for Flourish!";
      wishInput.focus();
      return;
    }
    wishError.textContent = "";
    state.wish = cleaned || "Sent Flourish a personal voice note!";
    goToStep(3);
  });

  // =========================================================
  // SCREEN 3 — 3 WORDS
  // =========================================================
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

  // =========================================================
  // SCREEN 4 — MONEY QUESTION (runaway NO + copy gate)
  // =========================================================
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
    btnMoneyNo.classList.add("dodging");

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
        cx < yesBox.right && cx + btnRect.width > yesBox.left && cy < yesBox.bottom && cy + btnRect.height > yesBox.top;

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

  // Proximity radar kicks in after the first dodge, so YES & NO start calmly side by side
  function radar(x, y, radius) {
    if (dodgeCount === 0) return;
    const r = btnMoneyNo.getBoundingClientRect();
    if (Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) < radius) dodgeNo(x, y);
  }
  moneyArena.addEventListener("mousemove", (e) => radar(e.clientX, e.clientY, 78));
  moneyArena.addEventListener(
    "touchmove",
    (e) => {
      const t = e.touches && e.touches[0];
      if (t) radar(t.clientX, t.clientY, 84);
    },
    { passive: true }
  );

  btnMoneyYes.addEventListener("click", () => {
    moneyQuestionView.classList.add("hidden");
    moneyRevealView.classList.remove("hidden");
    launchConfetti(85, 0.5);
  });

  function unlockContinue() {
    state.accountCopied = true;
    btnMoneyContinue.disabled = false;
    btnMoneyContinue.classList.remove("btn-locked");
    btnMoneyContinue.textContent = "SHOW ME THE CAKE →";
    copyGateNote.textContent = "Account copied! You can now continue to the cake.";
    copyGateNote.classList.add("unlocked");
  }

  function lockContinue() {
    state.accountCopied = false;
    btnMoneyContinue.disabled = true;
    btnMoneyContinue.classList.add("btn-locked");
    btnMoneyContinue.textContent = "COPY ACCOUNT FIRST TO CONTINUE";
    copyGateNote.textContent = "Copy the account number above to unlock the next page.";
    copyGateNote.classList.remove("unlocked");
  }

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
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(tmp);
    }

    unlockContinue();
    $("#copy-label").textContent = copied ? "COPIED!" : ACCOUNT_NUMBER;
    showToast(`Account ${ACCOUNT_NUMBER} (OPAY) copied!`);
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

  // =========================================================
  // SAVE WISH (Netlify function → database)
  // =========================================================
  async function saveWishToDatabase() {
    if (state.savedToDb) return true;
    const statusEl = $("#save-status-msg");
    statusEl.textContent = "Sending your wish to Flourish...";

    try {
      const res = await fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          viewerName: state.viewerName,
          relationship: state.relationship,
          wishText: state.wish,
          stamps: state.stamps,
          threeWords: state.words,
          pledgedMoney: true,
          voiceNoteBase64: state.voiceNoteBase64 || undefined,
          voiceNoteMime: state.voiceNoteMime || undefined,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.savedToDb = true;
      statusEl.textContent = "DONE! Your wish has been delivered privately to Flourish!";
      return true;
    } catch (err) {
      console.warn("Database save error:", err);
      statusEl.textContent = "Candles lit! Your birthday card is ready below.";
      return false;
    }
  }

  // =========================================================
  // SCREEN 5 — CAKE + SING-ALONG
  // =========================================================
  const interactiveCake = $("#interactive-cake");
  const cakeTapPill = $("#cake-tap-pill");
  const cakeHeadline = $("#cake-headline");
  const cakeSubtext = $("#cake-subtext");
  const cakeAfterActions = $("#cake-after-actions");

  interactiveCake.addEventListener("click", async () => {
    if (state.cakeLit) {
      launchConfetti(55, 0.45);
      launchFireworks(2);
      AudioEngine.fanfare();
      return;
    }
    state.cakeLit = true;
    interactiveCake.classList.add("lit");
    cakeTapPill.textContent = "TAP FOR FIREWORKS!";
    cakeHeadline.textContent = "HAPPY BIRTHDAY FLOURISH!";
    cakeSubtext.textContent = "The candles are blazing — sing along, the party is officially ON!";
    cakeAfterActions.classList.remove("hidden");
    karaokeEl.classList.remove("hidden");
    renderKaraoke(0, -1);

    AudioEngine.fanfare();
    AudioEngine.restart("birthday"); // sing-along from the very first "Happy"
    launchConfetti(140, 0.45);
    setTimeout(() => launchConfetti(80, 0.35), 350);
    launchFireworks(4);

    await saveWishToDatabase();
  });

  $("#btn-to-keepsake").addEventListener("click", () => {
    goToStep(6);
    launchConfetti(70, 0.4);
    launchFireworks(3);
  });

  // =========================================================
  // SCREEN 6 — BIRTHDAY CARD (DOM + PNG export)
  // =========================================================
  const shareUrl = () => `${window.location.origin}/`;

  function renderPostcard() {
    $("#postcard-wish-text").textContent = state.wish || "Wishing you the happiest birthday ever!";
    $("#postcard-from-name").textContent = state.viewerName || "Friend";
    $("#postcard-rel-badge").textContent = state.relationship || "";

    const stampsWrap = $("#postcard-stamps");
    stampsWrap.textContent = "";
    state.stamps.forEach((s) => {
      const span = document.createElement("span");
      span.textContent = s;
      stampsWrap.appendChild(span);
    });

    const wordsWrap = $("#postcard-words-list");
    wordsWrap.textContent = "";
    state.words.filter(Boolean).forEach((w) => {
      const span = document.createElement("span");
      span.textContent = w;
      wordsWrap.appendChild(span);
    });

    const lines = [
      `🎂 *HAPPY BIRTHDAY FLOURISH!* 🎉`,
      `_${DAYS_LABEL} days strong — it all started from Day 1._`,
      ``,
      `I wish him…`,
      state.wish,
      ``,
      `*Flourish in 3 words:* ${state.words.join(" • ")}`,
      `*With love:* ${state.viewerName}${state.relationship ? ` (${state.relationship})` : ""}`,
    ];
    if (state.stamps.length) lines.push(`*Vibes:* ${state.stamps.join(", ")}`);
    lines.push(
      ``,
      `“So teach us to number our days, that we may apply our hearts unto wisdom.” — Psalm 90:12`,
      ``,
      `Won't you celebrate with me? 👉 ${shareUrl()}`
    );

    $("#btn-share-whatsapp").setAttribute("href", `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`);
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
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

  function drawCoverImage(c, img, x, y, w, h) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    const imgRatio = img.naturalWidth / img.naturalHeight;
    let drawW = w;
    let drawH = h;
    let ox = x;
    let oy = y;
    if (imgRatio > w / h) {
      drawW = h * imgRatio;
      ox = x - (drawW - w) / 2;
    } else {
      drawH = w / imgRatio;
      oy = y - (drawH - h) * 0.18; // keep the face in frame
    }
    c.drawImage(img, ox, oy, drawW, drawH);
    c.restore();
  }

  function wrapLines(c, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (c.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function fitFont(c, text, family, maxSize, minSize, maxW) {
    let size = maxSize;
    c.font = `${family.replace("{s}", size)}`;
    while (size > minSize && c.measureText(text).width > maxW) {
      size -= 2;
      c.font = `${family.replace("{s}", size)}`;
    }
    return size;
  }

  async function buildCardCanvas() {
    const W = 1080;
    const H = 1350;
    const INK = "#120624";
    const PINK = "#FF1F8F";
    const cnv = document.createElement("canvas");
    cnv.width = W;
    cnv.height = H;
    const c = cnv.getContext("2d");

    try {
      await Promise.all(
        ["64px Bungee", "700 44px Caveat", "italic 500 28px Fraunces", "800 26px Syne", "700 26px 'Space Grotesk'"].map(
          (f) => document.fonts.load(f)
        )
      );
    } catch {
      /* fall back to system fonts */
    }

    // Night-party background with glows & confetti
    c.fillStyle = "#1C0B38";
    c.fillRect(0, 0, W, H);
    [
      [140, 160, 620, "rgba(255,31,143,0.55)"],
      [960, 1220, 640, "rgba(0,240,255,0.4)"],
      [930, 110, 480, "rgba(255,230,0,0.35)"],
    ].forEach(([x, y, r, col]) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    });
    for (let i = 0; i < 90; i++) {
      c.save();
      c.translate(Math.random() * W, Math.random() * (H - 70));
      c.rotate(Math.random() * Math.PI);
      c.fillStyle = pick(CONFETTI_COLORS);
      c.fillRect(-7, -4, 14, 8);
      c.restore();
    }

    // Card body
    const CX = 60;
    const CY = 52;
    const CW = 960;
    const CH = 1230;
    const BAND = 300;
    c.fillStyle = PINK;
    roundRect(c, CX + 16, CY + 16, CW, CH, 40);
    c.fill();
    c.fillStyle = "#FFFDF5";
    roundRect(c, CX, CY, CW, CH, 40);
    c.fill();

    // Gradient header band
    c.save();
    roundRect(c, CX, CY, CW, CH, 40);
    c.clip();
    const band = c.createLinearGradient(CX, CY, CX + CW, CY + BAND);
    band.addColorStop(0, "#FF1F8F");
    band.addColorStop(0.55, "#FF5C00");
    band.addColorStop(1, "#FFE600");
    c.fillStyle = band;
    c.fillRect(CX, CY, CW, BAND);
    [
      [140, 110, 7, "#FFFFFF"], [230, 290, 8, "#D4FF00"], [880, 90, 6, INK], [960, 260, 9, "#00F0FF"],
      [770, 300, 6, "#FFFFFF"], [320, 80, 5, "#00F0FF"], [110, 250, 6, INK], [690, 95, 7, "#D4FF00"],
    ].forEach(([x, y, r, col]) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    });
    c.restore();

    c.strokeStyle = INK;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(CX, CY + BAND);
    c.lineTo(CX + CW, CY + BAND);
    c.stroke();
    c.lineWidth = 8;
    roundRect(c, CX, CY, CW, CH, 40);
    c.stroke();

    // Kicker pill
    c.textAlign = "center";
    c.font = "800 24px Syne, sans-serif";
    const kicker = `★ DAY ${DAYS_LABEL} • VIP PASS ★`;
    const kw = c.measureText(kicker).width + 48;
    c.fillStyle = INK;
    roundRect(c, W / 2 - kw / 2, CY + 34, kw, 46, 23);
    c.fill();
    c.fillStyle = "#D4FF00";
    c.fillText(kicker, W / 2, CY + 66);

    // Title
    c.font = "58px Bungee, sans-serif";
    c.fillStyle = INK;
    c.fillText("HAPPY BIRTHDAY", W / 2 + 5, CY + 160 + 5);
    c.fillStyle = "#FFFFFF";
    c.fillText("HAPPY BIRTHDAY", W / 2, CY + 160);
    c.font = "96px Bungee, sans-serif";
    c.fillStyle = INK;
    c.fillText("FLOURISH!", W / 2 + 6, CY + 262 + 6);
    c.fillStyle = "#FFE600";
    c.fillText("FLOURISH!", W / 2, CY + 262);
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.strokeText("FLOURISH!", W / 2, CY + 262);

    // Polaroid portrait
    const pw = 340;
    const ph = 430;
    c.save();
    c.translate(298, 632);
    c.rotate(-0.05);
    c.fillStyle = INK;
    roundRect(c, -pw / 2 + 10, -ph / 2 + 10, pw, ph, 10);
    c.fill();
    c.fillStyle = "#FFFFFF";
    roundRect(c, -pw / 2, -ph / 2, pw, ph, 10);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.stroke();
    const portrait = await loadImage(state.cardPhoto);
    const ix = -pw / 2 + 18;
    const iy = -ph / 2 + 18;
    const iw = pw - 36;
    const ih = ph - 36 - 52;
    if (portrait) drawCoverImage(c, portrait, ix, iy, iw, ih);
    c.lineWidth = 3.5;
    c.strokeRect(ix, iy, iw, ih);
    c.fillStyle = INK;
    c.font = "700 36px Caveat, cursive";
    c.fillText("the celebrant ♥", 0, ph / 2 - 16);
    c.rotate(0.08);
    c.fillStyle = "rgba(212,255,0,0.82)";
    c.fillRect(-62, -ph / 2 - 22, 124, 40);
    c.restore();

    // Wish (auto-fit handwriting)
    const tx = 512;
    const tw = 458;
    c.textAlign = "left";
    c.fillStyle = PINK;
    c.font = "800 28px Syne, sans-serif";
    c.fillText("I WISH HIM…", tx, 440);

    const wish = state.wish || "Wishing you the happiest birthday ever!";
    const boxTop = 462;
    const boxH = state.stamps.length ? 318 : 376;
    let size = 54;
    let lines = [];
    let lh = 0;
    for (; size >= 26; size -= 2) {
      c.font = `700 ${size}px Caveat, cursive`;
      lh = size * 1.1;
      lines = wrapLines(c, wish, tw);
      if (lines.length * lh <= boxH) break;
    }
    const maxLines = Math.floor(boxH / lh);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s+\S*$/, "")}…`;
    }
    c.fillStyle = INK;
    lines.forEach((ln, i) => c.fillText(ln, tx, boxTop + size * 0.85 + i * lh));

    // Vibe stamps
    if (state.stamps.length) {
      c.font = "700 19px 'Space Grotesk', sans-serif";
      let sx = tx;
      let sy = 802;
      state.stamps.forEach((s) => {
        const w = c.measureText(s).width + 28;
        if (sx + w > tx + tw) {
          sx = tx;
          sy += 42;
        }
        if (sy > 850) return;
        c.fillStyle = "#FFE600";
        roundRect(c, sx, sy, w, 34, 17);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2.5;
        c.stroke();
        c.fillStyle = INK;
        c.fillText(s, sx + 14, sy + 24);
        sx += w + 10;
      });
    }

    // Flourish in 3 words
    const wy = 892;
    c.fillStyle = "#F5F0FF";
    roundRect(c, 112, wy, 856, 118, 22);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = "#2E3BFF";
    c.font = "700 21px 'Space Grotesk', sans-serif";
    c.fillText("FLOURISH IN 3 WORDS", 140, wy + 36);
    const words = state.words.filter(Boolean);
    const wordFont = fitFont(c, words.join("   "), "800 {s}px Syne, sans-serif", 30, 18, 856 - 56 - words.length * 34);
    c.font = `800 ${wordFont}px Syne, sans-serif`;
    let px = 140;
    words.forEach((w) => {
      const bw = c.measureText(w).width + 34;
      c.fillStyle = PINK;
      roundRect(c, px, wy + 52, bw, 50, 25);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = "#FFFFFF";
      c.fillText(w, px + 17, wy + 52 + 25 + wordFont * 0.35);
      px += bw + 12;
    });

    // Psalm 90:12
    c.textAlign = "center";
    c.fillStyle = "#3A2560";
    c.font = "italic 500 29px Fraunces, Georgia, serif";
    const verseLines = wrapLines(c, "“So teach us to number our days, that we may apply our hearts unto wisdom.”", 820);
    verseLines.forEach((ln, i) => c.fillText(ln, W / 2, 1052 + i * 36));
    c.fillStyle = PINK;
    c.font = "800 19px Syne, sans-serif";
    c.fillText("— PSALM 90:12", W / 2, 1052 + verseLines.length * 36 + 2);

    // Footer: signature + seal
    const fy = 1150;
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.setLineDash([12, 9]);
    c.beginPath();
    c.moveTo(112, fy);
    c.lineTo(968, fy);
    c.stroke();
    c.setLineDash([]);

    c.textAlign = "left";
    c.fillStyle = INK;
    c.font = "700 22px 'Space Grotesk', sans-serif";
    c.fillText("WITH LOVE,", 112, fy + 40);
    if (state.relationship) {
      const lw = c.measureText("WITH LOVE, ").width;
      c.fillStyle = PINK;
      c.fillText(`• ${state.relationship.toUpperCase()}`, 112 + lw, fy + 40);
    }
    const name = state.viewerName || "Friend";
    const nameSize = fitFont(c, name, "700 {s}px Caveat, cursive", 68, 34, 600);
    c.font = `700 ${nameSize}px Caveat, cursive`;
    c.fillStyle = "#2E3BFF";
    c.fillText(name, 112, fy + 100);

    c.save();
    c.translate(888, fy + 54);
    c.rotate(0.18);
    c.fillStyle = INK;
    c.beginPath();
    c.arc(5, 5, 74, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#D4FF00";
    c.beginPath();
    c.arc(0, 0, 74, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, 62, 0, Math.PI * 2);
    c.stroke();
    c.textAlign = "center";
    c.fillStyle = INK;
    c.font = `${fitFont(c, DAYS_LABEL, "{s}px Bungee, sans-serif", 26, 16, 104)}px Bungee, sans-serif`;
    c.fillText(DAYS_LABEL, 0, -6);
    c.font = "800 13px Syne, sans-serif";
    c.fillText("DAYS", 0, 17);
    c.fillText("STRONG", 0, 34);
    c.restore();

    // Tiny footer outside the card
    c.textAlign = "center";
    c.fillStyle = "rgba(255,253,245,0.75)";
    c.font = "800 18px Syne, sans-serif";
    c.fillText(`WON'T YOU CELEBRATE WITH ME?  ✦  ${window.location.host || "celebrate with flourish"}`, W / 2, H - 14);

    return cnv;
  }

  const cardFileName = () => `Happy-Birthday-Flourish-from-${(state.viewerName || "friend").replace(/[^\w-]+/g, "-")}.png`;
  const canvasToBlob = (cnv) => new Promise((resolve) => cnv.toBlob(resolve, "image/png"));

  async function downloadCard() {
    const btn = $("#btn-download-card");
    btn.disabled = true;
    try {
      const blob = await canvasToBlob(await buildCardCanvas());
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = cardFileName();
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast("Birthday card downloaded!");
    } finally {
      btn.disabled = false;
    }
  }

  async function shareCardImage() {
    try {
      const blob = await canvasToBlob(await buildCardCanvas());
      const file = new File([blob], cardFileName(), { type: "image/png" });
      await navigator.share({
        files: [file],
        title: "Happy Birthday Flourish!",
        text: `${DAYS_LABEL} days strong — it all started from Day 1. Won't you celebrate with me? ${shareUrl()}`,
      });
    } catch (err) {
      if (err && err.name !== "AbortError") showToast("Sharing isn't available — try Download instead.");
    }
  }

  $("#btn-download-card").addEventListener("click", downloadCard);

  const shareImageBtn = $("#btn-share-image");
  try {
    const probe = new File([new Blob([""], { type: "image/png" })], "probe.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [probe] })) {
      shareImageBtn.classList.remove("hidden");
      shareImageBtn.addEventListener("click", shareCardImage);
    }
  } catch {
    /* Web Share with files unsupported */
  }

  // =========================================================
  // REPLAY
  // =========================================================
  $("#btn-replay").addEventListener("click", () => {
    Object.assign(state, {
      viewerName: "",
      relationship: "",
      wish: "",
      stamps: [],
      words: ["", "", ""],
      cakeLit: false,
      savedToDb: false,
    });

    nameInput.value = "";
    wishInput.value = "";
    wishCount.textContent = "0";
    clearVoiceNote();
    wordInputs.forEach((i) => (i.value = ""));
    $$(".pill-btn.selected").forEach((p) => p.classList.remove("selected"));

    moneyQuestionView.classList.remove("hidden");
    moneyRevealView.classList.add("hidden");
    resetMoneyNoPosition();
    lockContinue();

    interactiveCake.classList.remove("lit");
    cakeTapPill.textContent = "TAP TO LIGHT";
    cakeHeadline.textContent = "TAP THE CAKE TO LIGHT IT UP!";
    cakeSubtext.innerHTML =
      'Light Flourish\'s disco birthday cake, <span class="viewer-name-slot">friend</span> — this also delivers your wish straight to Flourish!';
    cakeAfterActions.classList.add("hidden");
    karaokeEl.classList.add("hidden");

    syncViewerName();
    goToStep(1);
  });
})();
