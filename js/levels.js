const Levels = (() => {
  const TOTAL = 500;

  const CHAPTERS = [
    { id: 1, name: "Parking Academy", theme: "day", from: 1, to: 50 },
    { id: 2, name: "Coastal Sprint", theme: "coast", from: 51, to: 100 },
    { id: 3, name: "Night City", theme: "night", from: 101, to: 150 },
    { id: 4, name: "Desert Rally", theme: "desert", from: 151, to: 200 },
    { id: 5, name: "Mountain Pass", theme: "mountain", from: 201, to: 250 },
    { id: 6, name: "Neon Downtown", theme: "neon", from: 251, to: 300 },
    { id: 7, name: "Harbor Docks", theme: "harbor", from: 301, to: 350 },
    { id: 8, name: "Alpine Frost", theme: "snow", from: 351, to: 400 },
    { id: 9, name: "Sunset Boulevard", theme: "sunset", from: 401, to: 450 },
    { id: 10, name: "Apex Championship", theme: "apex", from: 451, to: 500 },
  ];

  const THEMES = {
    day:      { sky: 0x87b8e8, fog: 0xb9d4ee, ground: 0xffffff, road: 0x2a2e35, hemi: 0xddeeff, sun: 0xfff2d0, night: false, skyMap: "scattered-cumulus", sunDir: [0.2, 0.9, 0.3] },
    coast:    { sky: 0x6eb6e8, fog: 0xa9d4ef, ground: 0xe8d7a8, road: 0x2c3138, hemi: 0xe8f6ff, sun: 0xfff4d8, night: false, skyMap: "clear-noon", sunDir: [0.15, 0.92, 0.28] },
    night:    { sky: 0x070b16, fog: 0x0b1220, ground: 0x6a7a62, road: 0x1a1d24, hemi: 0x334466, sun: 0x88aaff, night: true, skyMap: "moonlit-night", sunDir: [0.25, 0.55, 0.2] },
    desert:   { sky: 0xe2b56a, fog: 0xe8c98a, ground: 0xd2b06a, road: 0x3a342c, hemi: 0xffe6b8, sun: 0xffd090, night: false, skyMap: "desert-haze", sunDir: [0.45, 0.55, 0.2] },
    mountain: { sky: 0x8fb4d4, fog: 0xc5d6e4, ground: 0xdde8d4, road: 0x2b3036, hemi: 0xe8f0f8, sun: 0xfff0d0, night: false, skyMap: "winter-sun", sunDir: [0.4, 0.45, 0.25] },
    neon:     { sky: 0x090614, fog: 0x12081c, ground: 0x5a6270, road: 0x16141f, hemi: 0x442266, sun: 0xff66cc, night: true, skyMap: "dusk", sunDir: [-0.6, 0.18, 0.3] },
    harbor:   { sky: 0x6a7f93, fog: 0x8aa0b0, ground: 0xb7c0c6, road: 0x2a3036, hemi: 0xd0dce6, sun: 0xffe2b8, night: false, skyMap: "overcast", sunDir: [0.2, 0.7, 0.25] },
    snow:     { sky: 0xc5d6e6, fog: 0xdde7f0, ground: 0xf2f6fa, road: 0x3a414a, hemi: 0xf2f7fb, sun: 0xffffff, night: false, skyMap: "snowy-overcast", sunDir: [0.25, 0.4, 0.2] },
    sunset:   { sky: 0xff8a4a, fog: 0xffb07a, ground: 0xd8c8a0, road: 0x2c2a30, hemi: 0xffc8a0, sun: 0xff8844, night: false, skyMap: "golden-hour", sunDir: [-0.85, 0.18, 0.28] },
    apex:     { sky: 0x05070d, fog: 0x0a1020, ground: 0x6b7380, road: 0x141820, hemi: 0x223355, sun: 0x66f0ff, night: true, skyMap: "storm-clouds", sunDir: [0.2, 0.5, 0.15] },
  };

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function typeOf(n) {
    if (n <= 6) return "parking";
    if (n <= 10) return "racing";
    if (n % 25 === 0) return "mixed";
    const r = n % 5;
    if (r === 0) return "parking";
    if (r === 3) return "mixed";
    return "racing";
  }

  function chapterOf(n) {
    return CHAPTERS.find((c) => n >= c.from && n <= c.to) || CHAPTERS[0];
  }

  function get(n) {
    n = Math.max(1, Math.min(TOTAL, n | 0));
    const rng = mulberry32(n * 7919 + 104729);
    const chapter = chapterOf(n);
    const type = typeOf(n);
    const difficulty = (n - 1) / (TOTAL - 1);
    const theme = THEMES[chapter.theme];

    const timeLimit = type === "parking"
      ? Math.round(55 - difficulty * 22 + rng() * 6)
      : type === "mixed"
        ? Math.round(120 - difficulty * 28 + rng() * 8)
        : Math.round(80 - difficulty * 22 + rng() * 8);

    const parTime = Math.round(timeLimit * (0.62 - difficulty * 0.08));

    const titles = {
      parking: ["Bay Master", "Tight Fit", "Reverse Dock", "Precision Stall", "Lot Legend"],
      racing: ["City Sprint", "Apex Line", "Checkpoint Rush", "Night Circuit", "Velocity Run"],
      mixed: ["Race & Dock", "Circuit Park", "Finish Then Fit", "Apex Combo", "Grand Dual"],
    };
    const title = titles[type][n % titles[type].length] + " " + String(n).padStart(3, "0");

    const criteria = [];
    if (type === "racing" || type === "mixed") {
      criteria.push("Pass every checkpoint in order.");
      criteria.push("Cross the finish line before time runs out.");
    }
    if (type === "parking" || type === "mixed") {
      criteria.push("Park fully inside the glowing bay.");
      criteria.push("Align the car and come to a complete stop.");
    }
    criteria.push("Stay within the time limit.");
    criteria.push("Earn 1 star to unlock the next level.");
    criteria.push("2 stars: beat par time. 3 stars: par time + clean driving.");

    return {
      n,
      type,
      title,
      chapter,
      themeName: chapter.theme,
      theme,
      difficulty,
      timeLimit,
      parTime,
      rngSeed: n * 7919 + 104729,
      laps: type === "racing" && n > 200 ? 2 : 1,
      traffic: type !== "parking" ? Math.min(6, Math.floor(difficulty * 7 + rng() * 2)) : 0,
      obstacles: Math.min(14, 3 + Math.floor(difficulty * 12)),
      reversePark: type !== "racing" && n > 40 && rng() > 0.45,
      parallel: type === "parking" && n > 80 && rng() > 0.55,
      criteria,
      desc:
        type === "parking"
          ? "Precision parking challenge. Place the car cleanly in the marked bay."
          : type === "racing"
            ? "High-speed circuit. Hit every checkpoint and finish strong."
            : "Complete the race, then park with precision to finish the level.",
    };
  }

  return { TOTAL, CHAPTERS, THEMES, get, typeOf, chapterOf, mulberry32 };
})();
