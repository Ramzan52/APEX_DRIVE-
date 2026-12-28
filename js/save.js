const Save = (() => {
  const KEY = "apex_drive_v1";

  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);

  const defaultSettings = () => ({
    music: 0.55,
    sfx: 0.8,
    quality: (() => {
      const cores = navigator.hardwareConcurrency || 4;
      const memory = navigator.deviceMemory || 4;
      if (mobile) return cores >= 6 && memory >= 6 ? "high" : memory <= 3 ? "low" : "medium";
      return cores >= 8 && memory >= 8 ? "high" : cores >= 4 ? "medium" : "low";
    })(),
    shadows: !mobile,
    haptics: true,
    showFps: false,
    language: "en",
  });

  const emptyProfile = (name, avatar) => ({
    id: "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim().slice(0, 16),
    avatar: avatar || "🏎️",
    created: Date.now(),
    unlocked: 1,
    selectedCar: "coupe",
    coins: 0,
    playTime: 0,
    levels: {},
  });

  const defaultData = () => ({
    profiles: [],
    activeId: null,
    settings: defaultSettings(),
  });

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultData();
      const data = JSON.parse(raw);
      data.settings = Object.assign(defaultSettings(), data.settings || {});
      data.profiles = Array.isArray(data.profiles) ? data.profiles : [];
      return data;
    } catch (e) {
      return defaultData();
    }
  }

  let data = load();

  function persist() {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function active() {
    return data.profiles.find((p) => p.id === data.activeId) || null;
  }

  function starsOf(profile) {
    if (!profile) return 0;
    return Object.values(profile.levels).reduce((s, l) => s + (l.stars || 0), 0);
  }

  function completedCount(profile) {
    if (!profile) return 0;
    return Object.values(profile.levels).filter((l) => l.completed).length;
  }

  return {
    get data() { return data; },
    persist,
    active,
    starsOf,
    completedCount,
    settings() { return data.settings; },
    setSettings( partial ) {
      Object.assign(data.settings, partial);
      persist();
    },
    createProfile(name, avatar) {
      if (!name || !name.trim()) return null;
      const p = emptyProfile(name, avatar);
      data.profiles.push(p);
      data.activeId = p.id;
      persist();
      return p;
    },
    selectProfile(id) {
      if (data.profiles.some((p) => p.id === id)) {
        data.activeId = id;
        persist();
      }
    },
    deleteProfile(id) {
      data.profiles = data.profiles.filter((p) => p.id !== id);
      if (data.activeId === id) data.activeId = data.profiles[0] ? data.profiles[0].id : null;
      persist();
    },
    recordLevel(level, stars, time, coins) {
      const p = active();
      if (!p) return;
      const prev = p.levels[level] || { stars: 0, bestTime: null, completed: false };
      p.levels[level] = {
        completed: true,
        stars: Math.max(prev.stars || 0, stars),
        bestTime: prev.bestTime == null ? time : Math.min(prev.bestTime, time),
      };
      if (stars >= 1 && level >= p.unlocked && level < 500) p.unlocked = level + 1;
      if (level === 500 && stars >= 1) p.unlocked = 500;
      p.coins += coins || 0;
      persist();
    },
    addPlayTime(sec) {
      const p = active();
      if (!p) return;
      p.playTime += sec;
      persist();
    },
    selectCar(id) {
      const p = active();
      if (!p) return;
      p.selectedCar = id;
      persist();
    },
    resetProgress() {
      const p = active();
      if (!p) return;
      p.unlocked = 1;
      p.levels = {};
      p.coins = 0;
      p.playTime = 0;
      persist();
    },
    isUnlocked(level) {
      const p = active();
      if (!p) return level === 1;
      return level <= p.unlocked;
    },
    levelSave(level) {
      const p = active();
      return (p && p.levels[level]) || null;
    },
  };
})();
