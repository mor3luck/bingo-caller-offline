/**
 * Bingo Caller — Offline Hall Edition
 * Main Application Controller
 */
(function () {
  const STATE_STORAGE_KEY = "bingo_caller_game_state_v1";
  const SYNC_CHANNEL_NAME = "bingo_caller_sync_v1";
  const IS_DISPLAY_MODE = new URLSearchParams(window.location.search).get("display") === "1";

  const ROWS = [
    { letter: "B", start: 1, end: 15 },
    { letter: "I", start: 16, end: 30 },
    { letter: "N", start: 31, end: 45 },
    { letter: "G", start: 46, end: 60 },
    { letter: "O", start: 61, end: 75 }
  ];

  // Application State
  const state = {
    appName: "BINGO CALLER",
    appSubtitle: "75-Ball Hall System",
    calledNumbers: [],        // Ordered list of called numbers (last element is current)
    remainingNumbers: [],     // Shuffled pool of uncalled numbers
    autoplayRunning: false,
    autoplaySeconds: 5,
    manualMode: false,
    patternId: "regular",
    customGrid: new Set([12]), // Active cells when user edits pattern manually
    isEditingCustom: false
  };

  let syncChannel = null;
  let displayWindowRef = null;
  let bannerTimer = null;
  let autoplayTimer = null;
  let autoplayProgressFrame = null;
  let autoplayCycleStart = 0;
  let patternAnimTimer = null;
  let patternAnimFrameIdx = 0;
  let toastTimer = null;
  let isDraggingPattern = false;
  let dragPaintValue = true;

  // DOM References
  const el = {
    brandBall: document.getElementById("brand-ball"),
    brandTitle: document.getElementById("brand-title"),
    brandSubtitle: document.getElementById("brand-subtitle"),
    btnPresent: document.getElementById("btn-present"),
    bingoBanner: document.getElementById("bingo-banner"),

    boardArea: document.querySelector(".board-area"),
    masterBoard: document.getElementById("master-board"),
    statTotalCalls: document.getElementById("stat-total-calls"),
    statBallsLeft: document.getElementById("stat-balls-left"),
    statPatternName: document.getElementById("stat-pattern-name"),

    currentBall: document.getElementById("current-ball"),
    currentBallLetter: document.getElementById("current-ball-letter"),
    currentBallNumber: document.getElementById("current-ball-number"),
    callPhrase: document.getElementById("call-phrase"),
    previousBallsRow: document.getElementById("previous-balls-row"),
    autoplayProgressTrack: document.getElementById("autoplay-progress-track"),
    autoplayProgressBar: document.getElementById("autoplay-progress-bar"),

    patternGrid: document.getElementById("pattern-grid"),
    patternSelect: document.getElementById("pattern-select"),
    btnClearPattern: document.getElementById("btn-clear-pattern"),
    btnSavePattern: document.getElementById("btn-save-pattern"),

    btnCallNext: document.getElementById("btn-call-next"),
    btnAutoplay: document.getElementById("btn-autoplay"),
    autoplayLabel: document.getElementById("autoplay-label"),
    autoplayIconPlay: document.getElementById("autoplay-icon-play"),
    autoplayIconPause: document.getElementById("autoplay-icon-pause"),
    btnRepeatCall: document.getElementById("btn-repeat-call"),
    btnUndo: document.getElementById("btn-undo"),
    btnReset: document.getElementById("btn-reset"),
    btnShowHistory: document.getElementById("btn-show-history"),
    btnSettings: document.getElementById("btn-settings"),
    btnVerify: document.getElementById("btn-verify"),
    btnFullscreen: document.getElementById("btn-fullscreen"),

    autoplaySpeed: document.getElementById("autoplay-speed"),
    autoplaySpeedLabel: document.getElementById("autoplay-speed-label"),
    toggleVoice: document.getElementById("toggle-voice"),
    toggleSfx: document.getElementById("toggle-sfx"),
    toggleManual: document.getElementById("toggle-manual"),

    // Modals
    modalHistory: document.getElementById("modal-history"),
    historyCount: document.getElementById("history-count"),
    historyList: document.getElementById("history-list"),

    modalSettings: document.getElementById("modal-settings"),
    appNameInput: document.getElementById("app-name-input"),
    appSubtitleInput: document.getElementById("app-subtitle-input"),
    voiceSelect: document.getElementById("voice-select"),
    callStyleSelect: document.getElementById("call-style-select"),
    voiceRate: document.getElementById("voice-rate"),
    voiceRateLabel: document.getElementById("voice-rate-label"),
    voicePitch: document.getElementById("voice-pitch"),
    voicePitchLabel: document.getElementById("voice-pitch-label"),
    btnTestVoice: document.getElementById("btn-test-voice"),

    modalSavePattern: document.getElementById("modal-save-pattern"),
    customPatternName: document.getElementById("custom-pattern-name"),
    btnConfirmSavePattern: document.getElementById("btn-confirm-save-pattern"),

    modalVerify: document.getElementById("modal-verify"),
    verifyInput: document.getElementById("verify-input"),
    verifyResults: document.getElementById("verify-results"),
    btnCelebrateBingo: document.getElementById("btn-celebrate-bingo"),

    toast: document.getElementById("toast")
  };

  // Map of number (1..75) -> DOM cell element for instant O(1) updates
  const boardCellMap = new Map();
  // Array of 25 pattern cell DOM elements
  const patternCells = [];

  /* ========================================================================
     Helpers
     ======================================================================== */

  function getLetterForNumber(num) {
    if (num <= 15) return "B";
    if (num <= 30) return "I";
    if (num <= 45) return "N";
    if (num <= 60) return "G";
    return "O";
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2600);
  }

  function applyAppBranding() {
    const title = (state.appName || "BINGO CALLER").trim() || "BINGO CALLER";
    const sub = (state.appSubtitle || "").trim();

    el.brandTitle.textContent = title;
    el.brandSubtitle.textContent = sub;
    el.brandSubtitle.classList.toggle("hidden", !sub);
    el.brandBall.textContent = title.charAt(0).toUpperCase() || "B";

    document.title = IS_DISPLAY_MODE ? `${title} — Display Screen` : title;

    if (el.appNameInput && document.activeElement !== el.appNameInput) {
      el.appNameInput.value = state.appName;
    }
    if (el.appSubtitleInput && document.activeElement !== el.appSubtitleInput) {
      el.appSubtitleInput.value = state.appSubtitle;
    }
  }

  function showBingoBanner() {
    if (!el.bingoBanner) return;
    el.bingoBanner.classList.remove("hidden");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      el.bingoBanner.classList.add("hidden");
    }, 4500);
  }

  function buildSyncPayload(animateBall) {
    const activePattern = !state.isEditingCustom
      ? BingoPatterns.getPatternById(state.patternId)
      : null;

    return {
      type: "STATE_SYNC",
      animateBall: Boolean(animateBall),
      appName: state.appName,
      appSubtitle: state.appSubtitle,
      calledNumbers: state.calledNumbers,
      remainingNumbers: state.remainingNumbers,
      patternId: state.patternId,
      isEditingCustom: state.isEditingCustom,
      customGrid: Array.from(state.customGrid),
      patternSnapshot: activePattern
        ? {
            id: activePattern.id,
            name: activePattern.name,
            cells: activePattern.cells || null,
            frames: activePattern.frames || null
          }
        : null,
      autoplaySeconds: state.autoplaySeconds,
      manualMode: state.manualMode,
      voiceEnabled: BingoAudio.settings.voiceEnabled,
      sfxEnabled: BingoAudio.settings.sfxEnabled,
      callStyle: BingoAudio.settings.callStyle,
      rate: BingoAudio.settings.rate,
      pitch: BingoAudio.settings.pitch,
      ts: Date.now()
    };
  }

  function persistState(animateBall) {
    if (IS_DISPLAY_MODE) return;
    const payload = buildSyncPayload(animateBall);
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
    if (syncChannel) {
      try {
        syncChannel.postMessage(payload);
      } catch {
        // ignore channel errors
      }
    }
  }

  function broadcastCelebration() {
    showBingoBanner();
    if (syncChannel) {
      try {
        syncChannel.postMessage({ type: "CELEBRATE_BINGO", ts: Date.now() });
      } catch {
        // ignore
      }
    }
  }

  function applySyncedState(saved, fromLiveSync) {
    if (!saved || !Array.isArray(saved.calledNumbers)) return false;

    const prevLatest =
      state.calledNumbers.length > 0
        ? state.calledNumbers[state.calledNumbers.length - 1]
        : null;

    state.appName = typeof saved.appName === "string" && saved.appName.trim() ? saved.appName : "BINGO CALLER";
    state.appSubtitle = typeof saved.appSubtitle === "string" ? saved.appSubtitle : "75-Ball Hall System";
    state.calledNumbers = saved.calledNumbers;
    if (Array.isArray(saved.remainingNumbers)) {
      state.remainingNumbers = saved.remainingNumbers;
    }
    state.patternId = saved.patternId || "regular";
    state.isEditingCustom = Boolean(saved.isEditingCustom);
    if (Array.isArray(saved.customGrid)) {
      state.customGrid = new Set(saved.customGrid);
    }

    if (!IS_DISPLAY_MODE) {
      if (typeof saved.autoplaySeconds === "number") {
        state.autoplaySeconds = saved.autoplaySeconds;
        el.autoplaySpeed.value = String(saved.autoplaySeconds);
        el.autoplaySpeedLabel.textContent = `${saved.autoplaySeconds}s`;
      }
      if (typeof saved.manualMode === "boolean") {
        state.manualMode = saved.manualMode;
        el.toggleManual.checked = saved.manualMode;
        el.boardArea.classList.toggle("manual-mode", saved.manualMode);
      }
      if (typeof saved.voiceEnabled === "boolean") {
        BingoAudio.settings.voiceEnabled = saved.voiceEnabled;
        el.toggleVoice.checked = saved.voiceEnabled;
      }
      if (typeof saved.sfxEnabled === "boolean") {
        BingoAudio.settings.sfxEnabled = saved.sfxEnabled;
        el.toggleSfx.checked = saved.sfxEnabled;
      }
      if (saved.callStyle) {
        BingoAudio.settings.callStyle = saved.callStyle;
        el.callStyleSelect.value = saved.callStyle;
      }
      if (typeof saved.rate === "number") {
        BingoAudio.settings.rate = saved.rate;
        el.voiceRate.value = String(saved.rate);
        el.voiceRateLabel.textContent = `${saved.rate.toFixed(2)}x`;
      }
      if (typeof saved.pitch === "number") {
        BingoAudio.settings.pitch = saved.pitch;
        el.voicePitch.value = String(saved.pitch);
        el.voicePitchLabel.textContent = saved.pitch.toFixed(2);
      }
    }

    applyAppBranding();

    if (fromLiveSync) {
      const newLatest =
        state.calledNumbers.length > 0
          ? state.calledNumbers[state.calledNumbers.length - 1]
          : null;
      const shouldAnimate = Boolean(saved.animateBall) || (newLatest !== null && newLatest !== prevLatest);

      syncBoardVisuals();
      renderCurrentAndPreviousBalls(shouldAnimate);
      renderSyncedPattern(saved);
    }

    return true;
  }

  function renderSyncedPattern(saved) {
    stopPatternAnimation();
    if (state.isEditingCustom) {
      el.statPatternName.textContent = "Custom Pattern";
      paintPatternCells(Array.from(state.customGrid));
      return;
    }

    const pat = saved && saved.patternSnapshot
      ? saved.patternSnapshot
      : BingoPatterns.getPatternById(state.patternId);

    el.statPatternName.textContent = pat.name;
    if (Array.isArray(pat.frames) && pat.frames.length > 0) {
      patternAnimFrameIdx = 0;
      paintPatternCells(pat.frames[0]);
      patternAnimTimer = setInterval(() => {
        patternAnimFrameIdx = (patternAnimFrameIdx + 1) % pat.frames.length;
        paintPatternCells(pat.frames[patternAnimFrameIdx]);
      }, 1400);
    } else {
      paintPatternCells(pat.cells || []);
    }
  }

  function restoreState() {
    try {
      const raw = localStorage.getItem(STATE_STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved.calledNumbers) || !Array.isArray(saved.remainingNumbers)) {
        return false;
      }
      if (saved.calledNumbers.length + saved.remainingNumbers.length !== 75) {
        return false;
      }
      return applySyncedState(saved, false);
    } catch {
      return false;
    }
  }

  /* ========================================================================
     Master Board Rendering & Updates
     ======================================================================== */

  function buildMasterBoard() {
    el.masterBoard.innerHTML = "";
    boardCellMap.clear();

    ROWS.forEach((row) => {
      const letterDiv = document.createElement("div");
      letterDiv.className = `row-letter row-letter-${row.letter}`;
      letterDiv.textContent = row.letter;
      letterDiv.setAttribute("aria-hidden", "true");
      el.masterBoard.appendChild(letterDiv);

      for (let num = row.start; num <= row.end; num++) {
        const cell = document.createElement("div");
        cell.className = "board-cell";
        cell.textContent = String(num);
        cell.dataset.number = String(num);
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", `${row.letter} ${num}`);

        cell.addEventListener("click", () => {
          if (!IS_DISPLAY_MODE && state.manualMode) {
            callSpecificNumber(num);
          }
        });

        el.masterBoard.appendChild(cell);
        boardCellMap.set(num, cell);
      }
    });
  }

  /**
   * Synchronizes every cell on the Master Board:
   * - Current (most recently called): .current -> RED fill, WHITE text
   * - Previously called:              .called  -> WHITE fill, BLACK text
   * - Uncalled:                       neither  -> Dark recessed cell
   */
  function syncBoardVisuals() {
    const latest = state.calledNumbers.length > 0
      ? state.calledNumbers[state.calledNumbers.length - 1]
      : null;

    const calledSet = new Set(state.calledNumbers);

    boardCellMap.forEach((cell, num) => {
      cell.classList.remove("current", "called");
      if (num === latest) {
        cell.classList.add("current");
      } else if (calledSet.has(num)) {
        cell.classList.add("called");
      }
    });
  }

  function renderCurrentAndPreviousBalls(animatePop) {
    const total = state.calledNumbers.length;
    const left = 75 - total;

    el.statTotalCalls.textContent = String(total);
    el.statBallsLeft.textContent = String(left);

    el.btnRepeatCall.disabled = total === 0;
    el.btnUndo.disabled = total === 0;
    el.btnCallNext.disabled = left === 0;

    if (total === 0) {
      el.currentBall.className = "bingo-ball ball-idle";
      el.currentBallLetter.textContent = "BINGO";
      el.currentBallNumber.textContent = "--";
      el.callPhrase.textContent = "Ready to start game";
      el.previousBallsRow.innerHTML = `<span class="empty-hint">No previous calls yet</span>`;
      return;
    }

    const latest = state.calledNumbers[total - 1];
    const letter = getLetterForNumber(latest);

    el.currentBall.className = `bingo-ball ball-${letter}`;
    if (animatePop) {
      // Trigger reflow so animation replays cleanly
      void el.currentBall.offsetWidth;
      el.currentBall.classList.add("ball-pop");
    }

    el.currentBallLetter.textContent = letter;
    el.currentBallNumber.textContent = String(latest);
    el.callPhrase.textContent =
      left === 0
        ? `All 75 balls called! Last: ${letter}-${latest}`
        : `Now Calling: ${letter}-${latest}`;

    // Render up to 4 previous calls (most recent first, excluding current)
    const prevSlice = state.calledNumbers.slice(Math.max(0, total - 5), total - 1).reverse();
    if (prevSlice.length === 0) {
      el.previousBallsRow.innerHTML = `<span class="empty-hint">First ball of the game</span>`;
    } else {
      el.previousBallsRow.innerHTML = prevSlice
        .map((num) => {
          const l = getLetterForNumber(num);
          return `
            <div class="mini-ball ball-${l}" title="${l}-${num}">
              <div class="mini-ball-inner">
                <span class="mini-ball-letter">${l}</span>
                <span class="mini-ball-num">${num}</span>
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  /* ========================================================================
     Core Calling Actions
     ======================================================================== */

  function initFreshPool() {
    const nums = Array.from({ length: 75 }, (_, i) => i + 1);
    state.remainingNumbers = shuffleArray(nums);
    state.calledNumbers = [];
  }

  function callNextNumber() {
    if (state.remainingNumbers.length === 0) {
      stopAutoplay();
      showToast("All 75 numbers have been called!");
      return;
    }

    const nextNum = state.remainingNumbers.pop();
    applyNumberCall(nextNum);
  }

  function callSpecificNumber(num) {
    if (state.calledNumbers.includes(num)) {
      showToast(`${getLetterForNumber(num)}-${num} was already called`);
      return;
    }
    const idx = state.remainingNumbers.indexOf(num);
    if (idx !== -1) {
      state.remainingNumbers.splice(idx, 1);
    }
    applyNumberCall(num);
  }

  function applyNumberCall(num) {
    state.calledNumbers.push(num);
    syncBoardVisuals();
    renderCurrentAndPreviousBalls(true);

    const letter = getLetterForNumber(num);
    BingoAudio.playBallDrawSfx();
    BingoAudio.speakCall(letter, num);

    if (state.remainingNumbers.length === 0) {
      stopAutoplay();
    }

    persistState(true);
  }

  function undoLastCall() {
    if (state.calledNumbers.length === 0) return;
    stopAutoplay();
    BingoAudio.stopSpeaking();

    const removed = state.calledNumbers.pop();
    // Put removed number back into remaining pool at a random position
    const randIdx = Math.floor(Math.random() * (state.remainingNumbers.length + 1));
    state.remainingNumbers.splice(randIdx, 0, removed);

    syncBoardVisuals();
    renderCurrentAndPreviousBalls(false);
    persistState();
    showToast(`Undid ${getLetterForNumber(removed)}-${removed}`);
  }

  function resetGame() {
    if (state.calledNumbers.length > 0) {
      const ok = window.confirm("Start a new game and clear the board?");
      if (!ok) return;
    }
    stopAutoplay();
    BingoAudio.stopSpeaking();
    initFreshPool();
    syncBoardVisuals();
    renderCurrentAndPreviousBalls(false);
    persistState();
    showToast("Board cleared — ready for a new game!");
  }

  /* ========================================================================
     Autoplay Engine
     ======================================================================== */

  function startAutoplay() {
    if (state.remainingNumbers.length === 0) {
      showToast("All 75 balls called! Start a New Game first.");
      return;
    }
    state.autoplayRunning = true;
    updateAutoplayUI();

    // Immediately call the first ball if game hasn't started yet
    if (state.calledNumbers.length === 0) {
      callNextNumber();
    }
    scheduleNextAutoplayTick();
  }

  function scheduleNextAutoplayTick() {
    clearTimeout(autoplayTimer);
    cancelAnimationFrame(autoplayProgressFrame);

    if (!state.autoplayRunning || state.remainingNumbers.length === 0) {
      stopAutoplay();
      return;
    }

    const durationMs = state.autoplaySeconds * 1000;
    autoplayCycleStart = performance.now();

    const tickProgress = (now) => {
      if (!state.autoplayRunning) return;
      const elapsed = now - autoplayCycleStart;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      el.autoplayProgressBar.style.width = `${pct}%`;
      if (pct < 100) {
        autoplayProgressFrame = requestAnimationFrame(tickProgress);
      }
    };
    autoplayProgressFrame = requestAnimationFrame(tickProgress);

    autoplayTimer = setTimeout(() => {
      if (!state.autoplayRunning) return;
      callNextNumber();
      if (state.remainingNumbers.length > 0) {
        scheduleNextAutoplayTick();
      }
    }, durationMs);
  }

  function stopAutoplay() {
    state.autoplayRunning = false;
    clearTimeout(autoplayTimer);
    cancelAnimationFrame(autoplayProgressFrame);
    el.autoplayProgressBar.style.width = "0%";
    updateAutoplayUI();
  }

  function updateAutoplayUI() {
    el.btnAutoplay.classList.toggle("running", state.autoplayRunning);
    el.autoplayLabel.textContent = state.autoplayRunning ? "Pause Autoplay" : "Start Autoplay";
    el.autoplayIconPlay.classList.toggle("hidden", state.autoplayRunning);
    el.autoplayIconPause.classList.toggle("hidden", !state.autoplayRunning);
    el.autoplayProgressTrack.classList.toggle("active", state.autoplayRunning);
  }

  /* ========================================================================
     Interactive 5x5 Pattern Maker
     ======================================================================== */

  function buildPatternGrid() {
    el.patternGrid.innerHTML = "";
    patternCells.length = 0;

    for (let i = 0; i < 25; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "pattern-cell" + (i === 12 ? " free-space" : "");
      cell.dataset.index = String(i);
      cell.textContent = i === 12 ? "FREE" : "";
      cell.setAttribute("aria-label", i === 12 ? "Free Space" : `Pattern cell ${i + 1}`);

      cell.addEventListener("mousedown", (e) => {
        e.preventDefault();
        isDraggingPattern = true;
        enterCustomEditModeIfNeeded();
        dragPaintValue = !state.customGrid.has(i);
        setCustomCell(i, dragPaintValue);
      });

      cell.addEventListener("mouseenter", () => {
        if (isDraggingPattern) {
          setCustomCell(i, dragPaintValue);
        }
      });

      // Touch support for tablets
      cell.addEventListener("touchstart", (e) => {
        e.preventDefault();
        enterCustomEditModeIfNeeded();
        setCustomCell(i, !state.customGrid.has(i));
      });

      el.patternGrid.appendChild(cell);
      patternCells.push(cell);
    }

    window.addEventListener("mouseup", () => {
      isDraggingPattern = false;
    });
  }

  function populatePatternSelect() {
    const all = BingoPatterns.getAllPatterns();
    const builtins = all.filter((p) => !p.isCustom);
    const customs = all.filter((p) => p.isCustom);

    el.patternSelect.innerHTML = "";

    const builtinGroup = document.createElement("optgroup");
    builtinGroup.label = "Classic Patterns";
    builtins.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      builtinGroup.appendChild(opt);
    });
    el.patternSelect.appendChild(builtinGroup);

    if (customs.length > 0) {
      const customGroup = document.createElement("optgroup");
      customGroup.label = "Saved Custom Patterns";
      customs.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.name;
        customGroup.appendChild(opt);
      });
      el.patternSelect.appendChild(customGroup);
    }

    el.patternSelect.value = state.isEditingCustom ? "custom-blank" : state.patternId;
  }

  function enterCustomEditModeIfNeeded() {
    if (!state.isEditingCustom) {
      // Snapshot currently displayed cells into customGrid so user can tweak presets too
      state.customGrid = new Set(
        patternCells
          .map((c, idx) => (c.classList.contains("active") ? idx : -1))
          .filter((idx) => idx !== -1)
      );
      state.isEditingCustom = true;
      state.patternId = "custom-blank";
      stopPatternAnimation();
      el.patternSelect.value = "custom-blank";
      el.statPatternName.textContent = "Custom Pattern";
    }
  }

  function setCustomCell(idx, active) {
    if (active) {
      state.customGrid.add(idx);
    } else {
      state.customGrid.delete(idx);
    }
    paintPatternCells(Array.from(state.customGrid));
    persistState();
  }

  function paintPatternCells(activeIndices) {
    const activeSet = new Set(activeIndices);
    patternCells.forEach((cell, idx) => {
      cell.classList.toggle("active", activeSet.has(idx));
    });
  }

  function stopPatternAnimation() {
    clearInterval(patternAnimTimer);
    patternAnimTimer = null;
  }

  function applySelectedPattern(patternId) {
    stopPatternAnimation();
    state.patternId = patternId;

    if (patternId === "custom-blank") {
      state.isEditingCustom = true;
      el.statPatternName.textContent = "Custom Pattern";
      paintPatternCells(Array.from(state.customGrid));
      persistState();
      return;
    }

    state.isEditingCustom = false;
    const pat = BingoPatterns.getPatternById(patternId);
    el.statPatternName.textContent = pat.name;

    if (Array.isArray(pat.frames) && pat.frames.length > 0) {
      patternAnimFrameIdx = 0;
      paintPatternCells(pat.frames[0]);
      patternAnimTimer = setInterval(() => {
        patternAnimFrameIdx = (patternAnimFrameIdx + 1) % pat.frames.length;
        paintPatternCells(pat.frames[patternAnimFrameIdx]);
      }, 1400);
    } else {
      paintPatternCells(pat.cells || []);
    }

    persistState();
  }

  /* ========================================================================
     Modals: History, Settings, Save Pattern, Verify Card
     ======================================================================== */

  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function closeAllModals() {
    [el.modalHistory, el.modalSettings, el.modalSavePattern, el.modalVerify].forEach(closeModal);
  }

  function renderHistoryModal() {
    el.historyCount.textContent = String(state.calledNumbers.length);
    if (state.calledNumbers.length === 0) {
      el.historyList.innerHTML = `<span class="empty-hint">No numbers have been called yet.</span>`;
      return;
    }

    el.historyList.innerHTML = state.calledNumbers
      .map((num, idx) => {
        const isLatest = idx === state.calledNumbers.length - 1;
        const letter = getLetterForNumber(num);
        return `
          <div class="history-pill ${isLatest ? "is-latest" : ""}">
            <span class="history-order">#${idx + 1}</span>
            <span>${letter}-${num}</span>
          </div>
        `;
      })
      .reverse()
      .join("");
  }

  function updateVerifyResults() {
    const raw = el.verifyInput.value.trim();
    if (!raw) {
      el.verifyResults.innerHTML = "";
      return;
    }

    const tokens = raw.split(/[\s,]+/).filter(Boolean);
    const nums = tokens
      .map((t) => parseInt(t.replace(/^[BINGO]/i, ""), 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 75);

    if (nums.length === 0) {
      el.verifyResults.innerHTML = `<span class="empty-hint">Enter numbers between 1 and 75.</span>`;
      return;
    }

    const calledSet = new Set(state.calledNumbers);
    let hits = 0;

    const badgesHtml = nums
      .map((n) => {
        const isHit = calledSet.has(n);
        if (isHit) hits++;
        const l = getLetterForNumber(n);
        return `<span class="verify-badge ${isHit ? "hit" : "miss"}">${l}-${n} ${isHit ? "✓" : "✗"}</span>`;
      })
      .join("");

    const allGood = hits === nums.length;
    const summaryHtml = allGood
      ? `<div class="verify-summary all-good">ALL ${nums.length} NUMBERS CALLED — VALID BINGO!</div>`
      : `<div class="verify-summary not-yet">${hits} of ${nums.length} numbers called so far.</div>`;

    el.verifyResults.innerHTML = badgesHtml + summaryHtml;
  }

  /* ========================================================================
     Event Wiring
     ======================================================================== */

  function bindEvents() {
    el.btnCallNext.addEventListener("click", () => {
      if (state.autoplayRunning) {
        // Calling manually during autoplay resets the countdown cleanly
        callNextNumber();
        scheduleNextAutoplayTick();
      } else {
        callNextNumber();
      }
    });

    el.btnAutoplay.addEventListener("click", () => {
      if (state.autoplayRunning) {
        stopAutoplay();
      } else {
        startAutoplay();
      }
    });

    el.btnRepeatCall.addEventListener("click", () => {
      if (state.calledNumbers.length === 0) return;
      const latest = state.calledNumbers[state.calledNumbers.length - 1];
      BingoAudio.speakCall(getLetterForNumber(latest), latest);
    });

    el.btnUndo.addEventListener("click", undoLastCall);
    el.btnReset.addEventListener("click", resetGame);

    el.autoplaySpeed.addEventListener("input", () => {
      state.autoplaySeconds = Number(el.autoplaySpeed.value);
      el.autoplaySpeedLabel.textContent = `${state.autoplaySeconds}s`;
      if (state.autoplayRunning) {
        scheduleNextAutoplayTick();
      }
      persistState();
    });

    el.toggleVoice.addEventListener("change", () => {
      BingoAudio.settings.voiceEnabled = el.toggleVoice.checked;
      if (!el.toggleVoice.checked) BingoAudio.stopSpeaking();
      persistState();
    });

    el.toggleSfx.addEventListener("change", () => {
      BingoAudio.settings.sfxEnabled = el.toggleSfx.checked;
      persistState();
    });

    el.toggleManual.addEventListener("change", () => {
      state.manualMode = el.toggleManual.checked;
      el.boardArea.classList.toggle("manual-mode", state.manualMode);
      if (state.manualMode) {
        stopAutoplay();
        showToast("Manual Mode ON: Click any number on the board to call it");
      } else {
        showToast("Manual Mode OFF");
      }
      persistState();
    });

    // Pattern Maker Controls
    el.patternSelect.addEventListener("change", () => {
      applySelectedPattern(el.patternSelect.value);
    });

    el.btnClearPattern.addEventListener("click", () => {
      stopPatternAnimation();
      state.isEditingCustom = true;
      state.patternId = "custom-blank";
      state.customGrid = new Set();
      el.patternSelect.value = "custom-blank";
      el.statPatternName.textContent = "Custom Pattern";
      paintPatternCells([]);
      persistState();
    });

    el.btnSavePattern.addEventListener("click", () => {
      el.customPatternName.value = "";
      openModal(el.modalSavePattern);
      setTimeout(() => el.customPatternName.focus(), 50);
    });

    el.btnConfirmSavePattern.addEventListener("click", () => {
      const name = el.customPatternName.value.trim();
      if (!name) {
        showToast("Please enter a pattern name");
        return;
      }
      const activeIndices = patternCells
        .map((c, idx) => (c.classList.contains("active") ? idx : -1))
        .filter((idx) => idx !== -1);

      if (activeIndices.length === 0) {
        showToast("Select at least one cell on the pattern grid first");
        return;
      }

      const saved = BingoPatterns.saveCustomPattern(name, activeIndices);
      if (saved) {
        state.isEditingCustom = false;
        state.patternId = saved.id;
        populatePatternSelect();
        applySelectedPattern(saved.id);
        closeModal(el.modalSavePattern);
        showToast(`Saved pattern "${saved.name}"`);
      }
    });

    // Modals open/close
    el.btnShowHistory.addEventListener("click", () => {
      renderHistoryModal();
      openModal(el.modalHistory);
    });

    el.btnSettings.addEventListener("click", () => openModal(el.modalSettings));

    el.btnVerify.addEventListener("click", () => {
      updateVerifyResults();
      openModal(el.modalVerify);
      setTimeout(() => el.verifyInput.focus(), 50);
    });

    el.verifyInput.addEventListener("input", updateVerifyResults);

    el.btnCelebrateBingo.addEventListener("click", () => {
      BingoAudio.playBingoFanfare();
      BingoAudio.speakText("Bingo! We have a winner!");
      broadcastCelebration();
      showToast("BINGO! Winner celebrated on Display!");
    });

    // Present to Second Display / Projector Window
    if (el.btnPresent) {
      el.btnPresent.addEventListener("click", () => {
        if (displayWindowRef && !displayWindowRef.closed) {
          displayWindowRef.focus();
          persistState(false);
          showToast("Focused Presentation Display window");
          return;
        }
        const url = new URL(window.location.href);
        url.searchParams.set("display", "1");
        displayWindowRef = window.open(
          url.toString(),
          "BingoCallerPresentDisplay",
          "width=1280,height=720,menubar=no,toolbar=no,location=no,status=no"
        );
        if (displayWindowRef) {
          el.btnPresent.classList.add("connected");
          persistState(false);
          showToast("Presentation Display opened — drag to your second monitor or press F for Fullscreen");
        } else {
          showToast("Popup blocked — please allow popups to open the Present Display");
        }
      });
    }

    // App Name & Subtitle live editing in Settings
    if (el.appNameInput) {
      el.appNameInput.addEventListener("input", () => {
        state.appName = el.appNameInput.value;
        applyAppBranding();
        persistState(false);
      });
    }

    if (el.appSubtitleInput) {
      el.appSubtitleInput.addEventListener("input", () => {
        state.appSubtitle = el.appSubtitleInput.value;
        applyAppBranding();
        persistState(false);
      });
    }

    if (el.bingoBanner) {
      el.bingoBanner.addEventListener("click", () => {
        el.bingoBanner.classList.add("hidden");
      });
    }

    // Settings Modal Controls
    el.voiceSelect.addEventListener("change", () => {
      BingoAudio.settings.voiceURI = el.voiceSelect.value;
    });

    el.callStyleSelect.addEventListener("change", () => {
      BingoAudio.settings.callStyle = el.callStyleSelect.value;
      persistState();
    });

    el.voiceRate.addEventListener("input", () => {
      const val = Number(el.voiceRate.value);
      BingoAudio.settings.rate = val;
      el.voiceRateLabel.textContent = `${val.toFixed(2)}x`;
      persistState();
    });

    el.voicePitch.addEventListener("input", () => {
      const val = Number(el.voicePitch.value);
      BingoAudio.settings.pitch = val;
      el.voicePitchLabel.textContent = val.toFixed(2);
      persistState();
    });

    el.btnTestVoice.addEventListener("click", () => {
      BingoAudio.playBallDrawSfx();
      BingoAudio.speakCall("G", 46);
    });

    // Fullscreen
    el.btnFullscreen.addEventListener("click", toggleFullscreen);

    // Close modal buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-close-modal");
        const target = document.getElementById(id);
        if (target) closeModal(target);
      });
    });

    [el.modalHistory, el.modalSettings, el.modalSavePattern, el.modalVerify].forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName : "";
      const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT";

      if (e.key === "Escape") {
        closeAllModals();
        if (el.bingoBanner) el.bingoBanner.classList.add("hidden");
        return;
      }

      if (isTyping) return;

      if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
        return;
      }

      if (IS_DISPLAY_MODE) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (!el.btnCallNext.disabled) {
          el.btnCallNext.click();
        }
      } else if (e.key === "r" || e.key === "R") {
        if (!el.btnRepeatCall.disabled) {
          el.btnRepeatCall.click();
        }
      }
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  /* ========================================================================
     Bootstrap
     ======================================================================== */

  function initSync() {
    if ("BroadcastChannel" in window) {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannel.onmessage = (event) => {
        const data = event.data;
        if (!data) return;

        if (IS_DISPLAY_MODE) {
          if (data.type === "STATE_SYNC") {
            applySyncedState(data, true);
          } else if (data.type === "CELEBRATE_BINGO") {
            showBingoBanner();
          }
        } else {
          // Mother Host responds when a newly opened Display requests current state
          if (data.type === "DISPLAY_READY") {
            if (el.btnPresent) el.btnPresent.classList.add("connected");
            persistState(false);
          } else if (data.type === "DISPLAY_CLOSED") {
            if (el.btnPresent) el.btnPresent.classList.remove("connected");
          }
        }
      };
    }

    // Fallback & cross-file sync via localStorage storage event
    if (IS_DISPLAY_MODE) {
      window.addEventListener("storage", (e) => {
        if (e.key === STATE_STORAGE_KEY && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue);
            applySyncedState(parsed, true);
          } catch {
            // ignore
          }
        }
      });

      window.addEventListener("beforeunload", () => {
        if (syncChannel) {
          try {
            syncChannel.postMessage({ type: "DISPLAY_CLOSED" });
          } catch {
            // ignore
          }
        }
      });

      if (syncChannel) {
        syncChannel.postMessage({ type: "DISPLAY_READY" });
      }
    }
  }

  function init() {
    if (IS_DISPLAY_MODE) {
      document.body.classList.add("display-mode");
    }

    buildMasterBoard();
    buildPatternGrid();

    const restored = restoreState();
    if (!restored) {
      initFreshPool();
    }

    applyAppBranding();
    populatePatternSelect();
    applySelectedPattern(state.isEditingCustom ? "custom-blank" : state.patternId);
    syncBoardVisuals();
    renderCurrentAndPreviousBalls(false);
    bindEvents();
    initSync();

    // Populate system voices for offline Web Speech API (host only)
    if (!IS_DISPLAY_MODE) {
      BingoAudio.loadVoices((voices, selectedURI) => {
        el.voiceSelect.innerHTML = voices
          .map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`)
          .join("");
        if (selectedURI) el.voiceSelect.value = selectedURI;
      });
    }
  }

  init();
})();
