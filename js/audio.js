/**
 * Offline Bingo Audio Engine
 * - Genuine Bingo Voice Caller via Web Speech API (window.speechSynthesis)
 * - Synthesized Bingo Cage / Ball Draw SFX & Win Fanfare via Web Audio API
 */
(function (global) {
  let audioCtx = null;
  let availableVoices = [];

  const settings = {
    voiceEnabled: true,
    sfxEnabled: true,
    voiceURI: "",
    callStyle: "classic", // "classic" | "standard" | "repeat"
    rate: 0.95,
    pitch: 1.0
  };

  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  /**
   * Play a crisp synthesized bingo ball tumble & pop sound
   */
  function playBallDrawSfx() {
    if (!settings.sfxEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 3 quick wooden/acrylic ball clicks mimicking a bingo cage drop
    const clickTimes = [0, 0.055, 0.115];
    clickTimes.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + idx * 140, now + offset);
      osc.frequency.exponentialRampToValueAtTime(180, now + offset + 0.04);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    });

    // Clean landing chime
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = "sine";
    chime.frequency.setValueAtTime(880, now + 0.16);
    chime.frequency.exponentialRampToValueAtTime(1046.5, now + 0.24);

    chimeGain.gain.setValueAtTime(0.001, now + 0.16);
    chimeGain.gain.linearRampToValueAtTime(0.16, now + 0.18);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 0.16);
    chime.stop(now + 0.45);
  }

  /**
   * Play celebratory BINGO fanfare
   */
  function playBingoFanfare() {
    if (!settings.sfxEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, t: 0.0, d: 0.14 },  // C5
      { freq: 659.25, t: 0.13, d: 0.14 }, // E5
      { freq: 783.99, t: 0.26, d: 0.14 }, // G5
      { freq: 1046.5, t: 0.40, d: 0.48 }  // C6
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.freq, now + n.t);

      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.22, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  /**
   * Build genuine bingo caller spoken phrase (max 2 calls, never a 3rd)
   */
  function buildCallPhrase(letter, number) {
    const numStr = String(number);
    const digits = numStr.split("").join(", ");

    if (settings.callStyle === "standard") {
      return `${letter}, ${number}`;
    }
    if (settings.callStyle === "repeat") {
      return `${letter} ${number}. ${letter} ${number}`;
    }
    // "classic" bingo hall style — exactly 2 calls
    if (number < 10) {
      return `${letter}, ${number}. ${letter}, ${number}`;
    }
    return `${letter}, ${number}. ${letter}, ${digits}`;
  }

  function loadVoices(onReady) {
    if (!("speechSynthesis" in window)) return;
    const populate = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        availableVoices = voices;
        if (!settings.voiceURI) {
          const preferred =
            voices.find((v) => /en[-_]US/i.test(v.lang) && /Natural|Google|Zira|David|Mark/i.test(v.name)) ||
            voices.find((v) => /^en/i.test(v.lang)) ||
            voices[0];
          if (preferred) settings.voiceURI = preferred.voiceURI;
        }
        if (typeof onReady === "function") onReady(availableVoices, settings.voiceURI);
      }
    };

    populate();
    window.speechSynthesis.onvoiceschanged = populate;
  }

  function speakCall(letter, number) {
    if (!settings.voiceEnabled || !("speechSynthesis" in window)) return;

    try {
      window.speechSynthesis.cancel();
      const text = buildCallPhrase(letter, number);
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = settings.rate;
      utter.pitch = settings.pitch;
      utter.lang = "en-US";

      if (settings.voiceURI && availableVoices.length > 0) {
        const match = availableVoices.find((v) => v.voiceURI === settings.voiceURI);
        if (match) utter.voice = match;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors if unavailable
    }
  }

  function speakText(text) {
    if (!settings.voiceEnabled || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = settings.rate;
      utter.pitch = settings.pitch;
      if (settings.voiceURI && availableVoices.length > 0) {
        const match = availableVoices.find((v) => v.voiceURI === settings.voiceURI);
        if (match) utter.voice = match;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  global.BingoAudio = {
    settings,
    loadVoices,
    playBallDrawSfx,
    playBingoFanfare,
    buildCallPhrase,
    speakCall,
    speakText,
    stopSpeaking
  };
})(window);
