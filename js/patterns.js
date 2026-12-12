/**
 * Bingo Patterns Library & Custom Pattern Persistence
 * 5x5 grid indices: 0..24 (row-major, index 12 is FREE space)
 */
(function (global) {
  const CUSTOM_STORAGE_KEY = "bingo_caller_custom_patterns_v1";

  const BUILTIN_PATTERNS = [
    {
      id: "regular",
      name: "Regular Bingo",
      description: "Any horizontal, vertical, or diagonal line of 5",
      // Animated frames cycling through classic regular winning lines
      frames: [
        [20, 21, 22, 23, 24],
        [0, 1, 2, 3, 4],
        [10, 11, 12, 13, 14],
        [0, 5, 10, 15, 20],
        [2, 7, 12, 17, 22],
        [0, 6, 12, 18, 24],
        [4, 8, 12, 16, 20]
      ]
    },
    {
      id: "four-corners",
      name: "4 Corners",
      cells: [0, 4, 20, 24]
    },
    {
      id: "blackout",
      name: "Blackout (Coverall)",
      cells: Array.from({ length: 25 }, (_, i) => i)
    },
    {
      id: "letter-x",
      name: "Letter X",
      cells: [0, 4, 6, 8, 12, 16, 18, 20, 24]
    },
    {
      id: "plus-sign",
      name: "Plus Sign (+)",
      cells: [2, 7, 10, 11, 12, 13, 14, 17, 22]
    },
    {
      id: "picture-frame",
      name: "Picture Frame",
      cells: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24]
    },
    {
      id: "small-frame",
      name: "Small Picture Frame",
      cells: [6, 7, 8, 11, 13, 16, 17, 18]
    },
    {
      id: "postage-stamp",
      name: "Postage Stamp",
      frames: [
        [3, 4, 8, 9],
        [0, 1, 5, 6],
        [15, 16, 20, 21],
        [18, 19, 23, 24]
      ]
    },
    {
      id: "letter-t",
      name: "Letter T",
      cells: [0, 1, 2, 3, 4, 7, 12, 17, 22]
    },
    {
      id: "letter-l",
      name: "Letter L",
      cells: [0, 5, 10, 15, 20, 21, 22, 23, 24]
    },
    {
      id: "letter-h",
      name: "Letter H",
      cells: [0, 5, 10, 15, 20, 11, 12, 13, 4, 9, 14, 19, 24]
    },
    {
      id: "letter-z",
      name: "Letter Z",
      cells: [0, 1, 2, 3, 4, 8, 12, 16, 20, 21, 22, 23, 24]
    },
    {
      id: "letter-u",
      name: "Letter U",
      cells: [0, 5, 10, 15, 20, 21, 22, 23, 24, 19, 14, 9, 4]
    },
    {
      id: "diamond",
      name: "Diamond",
      cells: [2, 6, 8, 10, 14, 16, 18, 22]
    },
    {
      id: "railroad",
      name: "Railroad Tracks",
      cells: [1, 6, 11, 16, 21, 3, 8, 13, 18, 23]
    },
    {
      id: "custom-blank",
      name: "Custom Pattern",
      cells: []
    }
  ];

  function loadCustomPatterns() {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCustomPattern(name, cells) {
    const cleanName = name.trim();
    if (!cleanName) return null;
    const list = loadCustomPatterns();
    const id = "custom-" + Date.now();
    const entry = {
      id,
      name: cleanName,
      cells: [...new Set(cells)].sort((a, b) => a - b),
      isCustom: true
    };
    list.push(entry);
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
    return entry;
  }

  function getAllPatterns() {
    return [...BUILTIN_PATTERNS, ...loadCustomPatterns()];
  }

  function getPatternById(id) {
    return getAllPatterns().find((p) => p.id === id) || BUILTIN_PATTERNS[0];
  }

  global.BingoPatterns = {
    BUILTIN_PATTERNS,
    loadCustomPatterns,
    saveCustomPattern,
    getAllPatterns,
    getPatternById
  };
})(window);
