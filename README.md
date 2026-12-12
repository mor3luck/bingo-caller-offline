# Bingo Caller — Offline Hall Edition

A clean, zero-dependency, **100% offline-ready 75-ball Bingo Caller web app** built for live bingo halls, classrooms, family game nights, and projector/second-screen setups.

> **Live Demo:** https://mor3luck.github.io/bingo-caller-offline/
>
> **Presentation / Second Screen Mode:** https://mor3luck.github.io/bingo-caller-offline/?display=1

---

## Features

- **75-Ball Master Board (`B` 1–15, `I` 16–30, `N` 31–45, `G` 46–60, `O` 61–75)**
  - **Current Called Number**: Highlighted in **red fill with white text** for instant room-wide visibility.
  - **Previously Called Numbers**: Automatically revert to **white fill with black text** when the next number is called.
  - Clean regular-bingo layout with **no bet or prize clutter**.
- **Second Screen / Presentation Display (`?display=1`)**
  - Click **Present Display** from the Mother Host to launch a clean, responsive audience screen for a TV, projector, or second monitor.
  - Shows only the essentials: customizable header & stats, Current Call 3D ball, Previous Calls, Winning Pattern, and full-screen Master Board — synced in real time via `BroadcastChannel` and `localStorage`.
- **Genuine Offline Bingo Calling**
  - **3D Color-Coded Bingo Balls** (`B` Blue, `I` Red, `N` White, `G` Green, `O` Yellow) with pop-in animation and Previous Calls tray.
  - **Web Speech API Voice Caller** supporting Classic Hall (`"G, 46. G, 4, 6"`), Double Call, and Single Call styles with customizable voice, speed, and pitch.
  - **Web Audio API Synthesized SFX** for ball draws and a celebratory **BINGO!** fanfare (no external audio files required).
- **Interactive 5×5 Pattern Maker**
  - Includes classic presets (*Regular Bingo*, *4 Corners*, *Blackout*, *Letter X*, *Plus Sign*, *Picture Frame*, *Postage Stamp*, *T/L/H/Z/U*, *Diamond*, *Railroad Tracks*).
  - Click or drag on the 5×5 grid to draw custom winning patterns and save them locally.
- **Host Utilities & Controls**
  - **Customizable App / Event Name & Subtitle** in Settings (updates both Host and Present Display live).
  - **Autoplay** with adjustable speed (2s–15s) and live countdown bar.
  - **Manual Mode** (click numbers directly on the board — great alongside a physical bingo cage).
  - **Card Verifier** to quickly check a player's winning numbers and trigger a synced **BINGO!** celebration banner.
  - **Undo**, **Call History**, **New Game**, and automatic `localStorage` session recovery.

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Call Next Number (Host) |
| `R` | Repeat Current Voice Call (Host) |
| `F` | Toggle Fullscreen (Host & Display) |
| `Esc` | Close open modal or banner |

---

## Quick Start (100% Offline)

No build tools, Node.js, or internet connection required:

1. Download or clone this repository.
2. Open `index.html` in any modern web browser (Chrome, Edge, Firefox, Safari).
3. Click **Call Next Number** (or press `Space`) to start calling!
4. *(Optional)* Click **Present Display** to open the synced second-screen display window.

To run on a local server (recommended for `BroadcastChannel` sync across windows):

```bash
python -m http.server 8765
```

Then open `http://localhost:8765` in your browser.

---

## Project Structure

```text
├── index.html       # Main app markup (Mother Host & Present Display)
├── styles.css       # Dark hall theme, 3D bingo balls, responsive display styles
├── js/
│   ├── patterns.js  # Built-in 5x5 bingo patterns & localStorage custom patterns
│   ├── audio.js     # Offline Web Speech voice caller & Web Audio SFX engine
│   └── app.js       # Game engine, Fisher-Yates draw, pattern maker, live sync
├── LICENSE          # MIT License
└── README.md
```

---

## License

Released under the [MIT License](LICENSE).
