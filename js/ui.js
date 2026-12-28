const UI = (() => {
  const screens = ["menu", "profile", "levels", "garage", "settings", "briefing", "pause", "result"];
  const MARKS = [
    { id: "brass", color: "#d4a054" },
    { id: "red", color: "#c4534a" },
    { id: "steel", color: "#8d97a3" },
    { id: "forest", color: "#6f8f62" },
    { id: "navy", color: "#4d6d8c" },
    { id: "ivory", color: "#e6dcc8" },
    { id: "copper", color: "#b56a45" },
    { id: "slate", color: "#5c6168" },
  ];
  let selectedAvatar = "brass";
  let chapter = 1;
  let filter = "all";
  let pendingLevel = 1;
  let lastResult = null;
  let touchUsed = false;
  let current = "menu";
  let confirmFn = null;

  const $ = (id) => document.getElementById(id);
  const LOCALES = {
    en: { brandKicker: "Global championship", brandSub: "500 events across racing, parking, and mixed stages.", continueCareer: "Continue career", careerMap: "Career map", careerMapSub: "Chapters, stars, and unlocks", garage: "Garage", garageSub: "Select and inspect your car", drivers: "Drivers", driversSub: "Profiles and career stats", settings: "Settings", settingsSub: "Audio, graphics, and controls", noDriver: "No driver", profileHint: "Create a profile to save progress", menuNext: "Start from the first event" },
    es: { brandKicker: "Campeonato mundial", brandSub: "500 eventos de velocidad, aparcamiento y pruebas mixtas.", continueCareer: "Continuar carrera", careerMap: "Mapa de carrera", careerMapSub: "Capítulos, estrellas y desbloqueos", garage: "Garaje", garageSub: "Selecciona y revisa tu coche", drivers: "Pilotos", driversSub: "Perfiles y estadísticas", settings: "Ajustes", settingsSub: "Audio, gráficos y controles", noDriver: "Sin piloto", profileHint: "Crea un perfil para guardar tu progreso", menuNext: "Empieza desde el primer evento" },
    fr: { brandKicker: "Championnat mondial", brandSub: "500 épreuves de course, de stationnement et mixtes.", continueCareer: "Continuer la carrière", careerMap: "Carte de carrière", careerMapSub: "Chapitres, étoiles et déblocages", garage: "Garage", garageSub: "Choisir et examiner sa voiture", drivers: "Pilotes", driversSub: "Profils et statistiques", settings: "Paramètres", settingsSub: "Audio, graphismes et contrôles", noDriver: "Aucun pilote", profileHint: "Créez un profil pour sauvegarder", menuNext: "Commencer au premier événement" },
    de: { brandKicker: "Globale Meisterschaft", brandSub: "500 Rennen, Parkmanöver und gemischte Events.", continueCareer: "Karriere fortsetzen", careerMap: "Karrierekarte", careerMapSub: "Kapitel, Sterne und Freischaltungen", garage: "Garage", garageSub: "Auto auswählen und prüfen", drivers: "Fahrer", driversSub: "Profile und Karrierewerte", settings: "Einstellungen", settingsSub: "Audio, Grafik und Steuerung", noDriver: "Kein Fahrer", profileHint: "Profil zum Speichern erstellen", menuNext: "Beim ersten Event beginnen" },
    pt: { brandKicker: "Campeonato global", brandSub: "500 eventos de corrida, estacionamento e mistos.", continueCareer: "Continuar carreira", careerMap: "Mapa da carreira", careerMapSub: "Capítulos, estrelas e desbloqueios", garage: "Garagem", garageSub: "Selecione e veja seu carro", drivers: "Pilotos", driversSub: "Perfis e estatísticas", settings: "Definições", settingsSub: "Áudio, gráficos e controles", noDriver: "Sem piloto", profileHint: "Crie um perfil para guardar o progresso", menuNext: "Começar no primeiro evento" },
    ar: { brandKicker: "بطولة عالمية", brandSub: "500 حدثاً في السباقات والركن والتحديات المختلطة.", continueCareer: "متابعة المسيرة", careerMap: "خريطة المسيرة", careerMapSub: "الفصول والنجوم والفتح", garage: "الكراج", garageSub: "اختر سيارتك وافحصها", drivers: "السائقون", driversSub: "الملفات وإحصاءات المسيرة", settings: "الإعدادات", settingsSub: "الصوت والرسوم والتحكم", noDriver: "لا يوجد سائق", profileHint: "أنشئ ملفاً لحفظ تقدمك", menuNext: "ابدأ من الحدث الأول" }
  };

  function applyLanguage(code) {
    const locale = LOCALES[code] || LOCALES.en;
    document.documentElement.lang = code === "en" ? "en-US" : code;
    document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
    if (!Save.active()) {
      if ($("menu-name")) $("menu-name").textContent = locale.noDriver;
      if ($("menu-meta")) $("menu-meta").textContent = locale.profileHint;
      if ($("menu-next")) $("menu-next").textContent = locale.menuNext;
    }
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (locale[key]) el.textContent = locale[key];
    });
  }

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 1800);
  }

  function markOf(avatar) {
    return MARKS.find((m) => m.id === avatar) || MARKS[0];
  }

  function initials(name) {
    const clean = (name || "?").trim();
    if (!clean) return "?";
    const parts = clean.split(/\s+/);
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  function paintAvatar(el, profile) {
    const mark = markOf(profile && profile.avatar);
    el.style.background = mark.color;
    el.style.color = mark.id === "ivory" ? "#16120c" : "#16120c";
    el.textContent = profile ? initials(profile.name) : "AD";
  }

  function ask(title, text, onYes) {
    confirmFn = onYes;
    $("confirm-title").textContent = title;
    $("confirm-text").textContent = text;
    $("confirm").classList.remove("hidden");
  }

  function closeConfirm() {
    confirmFn = null;
    $("confirm").classList.add("hidden");
  }

  function show(name) {
    current = name || "menu";
    screens.forEach((s) => $("screen-" + s).classList.remove("active"));
    if (name && $("screen-" + name)) $("screen-" + name).classList.add("active");
    $("hud").classList.toggle("hidden", name !== "play");
    const playing = name === "play" || name === "pause";
    const coarse = window.APEX_MOBILE || touchUsed || (window.matchMedia && matchMedia("(pointer: coarse)").matches);
    Game.showTouch(playing && coarse);
    document.body.classList.toggle("touch-controls", playing && coarse);
    $("hud").classList.toggle("touch-on", playing && coarse);
    const rotate = document.getElementById("rotate-hint");
    if (rotate) rotate.classList.toggle("hidden", !(playing && coarse && window.innerHeight > window.innerWidth));
    if (name === "play") Game.setMode("play");
    else if (name === "pause") Game.setMode("play");
    else Game.setMode("menu");
  }

  function requireProfile() {
    if (Save.active()) return true;
    toast("Create a driver profile first");
    renderProfile();
    show("profile");
    return false;
  }

  function renderMenu() {
    const p = Save.active();
    paintAvatar($("menu-avatar"), p);
    $("menu-name").textContent = p ? p.name : "No driver";
    $("menu-meta").textContent = p
      ? Save.completedCount(p) + " cleared · " + Save.starsOf(p) + " stars"
      : "Create a profile to save progress";
    const spec = Cars.byId((p && p.selectedCar) || "hyper");
    $("menu-car").textContent = spec.name;
    const done = p ? Save.completedCount(p) : 0;
    $("menu-progress").style.width = (done / 5) + "%";
    if (p) {
      const lv = Levels.get(p.unlocked);
      $("menu-next").textContent = "Level " + String(p.unlocked).padStart(3, "0") + " · " + lv.chapter.name;
    } else {
      $("menu-next").textContent = "Start from the first event";
    }
  }

  function renderProfile() {
    const row = $("avatar-row");
    row.innerHTML = MARKS.map((m) =>
      `<button class="avatar-pick ${m.id === selectedAvatar ? "active" : ""}" data-av="${m.id}" style="background:${m.color}" aria-label="${m.id}"></button>`
    ).join("");
    row.querySelectorAll(".avatar-pick").forEach((b) => {
      b.onclick = () => { selectedAvatar = b.dataset.av; renderProfile(); };
    });
    const list = $("profile-cards");
    const data = Save.data;
    if (!data.profiles.length) list.innerHTML = "<p class='hint-line'>No saved drivers yet.</p>";
    else {
      list.innerHTML = data.profiles.map((p) => `
        <div class="profile-card ${p.id === data.activeId ? "active" : ""}">
          <div>
            <div class="chip-name">${p.name}</div>
            <div class="chip-meta">Unlocked ${p.unlocked} · ${Save.starsOf(p)} stars</div>
          </div>
          <div class="profile-actions">
            <button class="btn" data-sel="${p.id}">Use</button>
            <button class="btn" data-del="${p.id}">Delete</button>
          </div>
        </div>`).join("");
      list.querySelectorAll("[data-sel]").forEach((b) => b.onclick = () => {
        Save.selectProfile(b.dataset.sel); renderProfile(); renderMenu(); Game.refreshShowroom(); toast("Profile loaded");
      });
      list.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => {
        const target = data.profiles.find((p) => p.id === b.dataset.del);
        ask("Delete driver", "Remove " + (target ? target.name : "this driver") + " and its saved career?", () => {
          Save.deleteProfile(b.dataset.del); renderProfile(); renderMenu(); Game.refreshShowroom();
        });
      });
    }
    const p = Save.active();
    $("profile-stats").innerHTML = p ? `
      <div class="stat"><b>${Save.completedCount(p)}</b><span>Levels cleared</span></div>
      <div class="stat"><b>${Save.starsOf(p)}</b><span>Total stars</span></div>
      <div class="stat"><b>${p.unlocked}</b><span>Highest unlock</span></div>
      <div class="stat"><b>${Math.floor(p.playTime / 60)}m</b><span>Drive time</span></div>
    ` : "";
  }

  function renderLevels() {
    const p = Save.active();
    $("levels-stars").textContent = Save.starsOf(p) + " stars";
    $("chapter-bar").innerHTML = Levels.CHAPTERS.map((c) =>
      `<button class="chip ${c.id === chapter ? "active" : ""}" data-ch="${c.id}">${String(c.id).padStart(2, "0")}  ${c.name}</button>`
    ).join("");
    $("chapter-bar").querySelectorAll("[data-ch]").forEach((b) => b.onclick = () => {
      chapter = +b.dataset.ch; renderLevels();
    });
    document.querySelectorAll("[data-filter]").forEach((b) => {
      b.classList.toggle("active", b.dataset.filter === filter);
      b.onclick = () => { filter = b.dataset.filter; renderLevels(); };
    });
    const ch = Levels.CHAPTERS[chapter - 1];
    const unlocked = p ? p.unlocked : 1;
    $("chapter-meta").textContent = ch.name + "  ·  Events " + ch.from + "–" + ch.to + "  ·  Next unlock " + unlocked;
    let html = "";
    for (let n = ch.from; n <= ch.to; n++) {
      const lv = Levels.get(n);
      if (filter !== "all" && lv.type !== filter) continue;
      const open = Save.isUnlocked(n);
      const save = Save.levelSave(n);
      const stars = save ? "★".repeat(save.stars) + "☆".repeat(3 - save.stars) : "☆☆☆";
      const currentLv = p && n === p.unlocked ? "current" : "";
      html += `<div class="level-card ${open ? "" : "locked"} ${currentLv}" data-lv="${n}">
        <div class="n">${String(n).padStart(3, "0")}</div>
        <div class="t">${lv.type}</div>
        <div class="s">${open ? stars : "Locked"}</div>
      </div>`;
    }
    $("level-grid").innerHTML = html;
    $("level-grid").querySelectorAll(".level-card").forEach((card) => {
      card.onclick = () => {
        const n = +card.dataset.lv;
        if (!Save.isUnlocked(n)) { toast("Complete the previous level first"); return; }
        openBriefing(n);
      };
    });
  }

  function meter(label, value, max) {
    const pct = Math.max(8, Math.min(100, (value / max) * 100));
    return `<div class="meter"><span>${label}</span><i><b style="width:${pct}%"></b></i></div>`;
  }

  function renderGarage() {
    const p = Save.active();
    const stars = Save.starsOf(p);
    $("garage-stars").textContent = stars + " stars";
    $("garage-grid").innerHTML = Cars.LIST.map((c) => {
      const locked = stars < c.unlock;
      const selected = p && p.selectedCar === c.id;
      return `<div class="car-card ${locked ? "locked" : ""} ${selected ? "selected" : ""}" data-car="${c.id}">
        <img src="assets/preview/${c.model}.webp" alt="${c.name}" />
        <div>
          <h3>${c.name}</h3>
          <p>${c.desc}</p>
          <div class="meters">
            ${meter("Speed", c.speed, 1.28)}
            ${meter("Accel", c.accel, 1.22)}
            ${meter("Grip", c.grip, 1.10)}
          </div>
          <div class="car-state">${locked ? "Unlock at " + c.unlock + " stars" : selected ? "Selected" : "Select"}</div>
        </div>
      </div>`;
    }).join("");
    $("garage-grid").querySelectorAll(".car-card").forEach((card) => {
      card.onclick = () => {
        const spec = Cars.byId(card.dataset.car);
        if (Save.starsOf(Save.active()) < spec.unlock) { toast("Need more stars"); return; }
        Save.selectCar(spec.id);
        Game.refreshShowroom();
        renderGarage();
        renderMenu();
        toast(spec.name + " selected");
      };
    });
  }

  function renderSettings() {
    const s = Save.settings();
    $("set-music").value = Math.round(s.music * 100);
    $("set-sfx").value = Math.round(s.sfx * 100);
    $("music-val").textContent = $("set-music").value;
    $("sfx-val").textContent = $("set-sfx").value;
    $("set-quality").value = s.quality;
    if ($("set-language")) $("set-language").value = s.language || "en";
    $("set-shadows").checked = !!s.shadows;
    if ($("set-haptics")) $("set-haptics").checked = s.haptics !== false;
    if ($("set-fps")) $("set-fps").checked = !!s.showFps;
  }

  function drawDial(speed, rpm) {
    const c = $("hud-dial");
    if (!c) return;
    const ctx = c.getContext("2d");
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2 + 8;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(8,9,11,0.5)";
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(196,83,74,0.55)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, Math.PI * 0.75 + Math.PI * 1.5 * 0.82, Math.PI * 2.25);
    ctx.stroke();
    ctx.strokeStyle = "rgba(243,239,230,0.22)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * 0.82);
    ctx.stroke();
    const t = Math.max(0, Math.min(1, speed / 220));
    ctx.strokeStyle = t > 0.82 ? "#c4534a" : "#d4a054";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, Math.PI * 0.75, Math.PI * 0.75 + t * Math.PI * 1.5);
    ctx.stroke();
    const rpmT = Math.max(0, Math.min(1, rpm || 0));
    ctx.strokeStyle = rpmT > 0.86 ? "#c4534a" : "rgba(243,239,230,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, Math.PI * 0.75, Math.PI * 0.75 + rpmT * Math.PI * 1.5);
    ctx.stroke();
    const slipT = Math.max(0, Math.min(1, arguments[2] || 0));
    ctx.strokeStyle = slipT > 0.42 ? "rgba(196,83,74,0.9)" : "rgba(212,160,84,0.55)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, Math.PI * 0.75, Math.PI * 0.75 + slipT * Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(243,239,230,0.35)";
    ctx.lineWidth = 2;
    ctx.fillStyle = "rgba(243,239,230,0.55)";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 11; i++) {
      const a = Math.PI * 0.75 + (i / 11) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66);
      ctx.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
      ctx.stroke();
      if (i % 2 === 0) ctx.fillText(String(i * 20), cx + Math.cos(a) * 54, cy + Math.sin(a) * 54);
    }
    const needle = Math.PI * 0.75 + Math.max(0, Math.min(1, rpm || t)) * Math.PI * 1.5;
    ctx.strokeStyle = "#f3efe6";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * 58, cy + Math.sin(needle) * 58);
    ctx.stroke();
    ctx.fillStyle = "#ff5a2a";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function openBriefing(n) {
    pendingLevel = n;
    const lv = Levels.get(n);
    $("brief-kicker").textContent = "Level " + String(n).padStart(3, "0") + "  ·  " + lv.chapter.name;
    $("brief-title").textContent = lv.title;
    $("brief-tags").innerHTML = `<span class="tag">${lv.type}</span><span class="tag">Time ${lv.timeLimit}s</span><span class="tag">Par ${lv.parTime}s</span>`;
    $("brief-desc").textContent = lv.desc;
    $("brief-criteria").innerHTML = lv.criteria.map((c) => `<li>${c}</li>`).join("");
    show("briefing");
  }

  function formatTime(t) {
    t = Math.max(0, t);
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function goBack() {
    if (!$("confirm").classList.contains("hidden")) { closeConfirm(); return; }
    if (current === "pause") { Game.setPaused(false); show("play"); return; }
    if (current === "play") { Game.setPaused(true); show("pause"); return; }
    if (current === "briefing") { renderLevels(); show("levels"); return; }
    if (current === "result") { renderLevels(); show("levels"); return; }
    if (current !== "menu") { Game.stopToMenu(); renderMenu(); show("menu"); AudioSys.startMusic(); }
  }

  function bind() {
    applyLanguage(Save.settings().language || "en");
    window.addEventListener("touchstart", () => { touchUsed = true; }, { passive: true });
    window.addEventListener("resize", () => {
      if (current === "play" || current === "pause") show(current);
    });
    const installHint = $("install-hint");
    if (installHint) {
      const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
      installHint.style.display = iOS && !standalone ? "" : "none";
    }
    document.body.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      AudioSys.unlock();
      AudioSys.click();
      const a = btn.dataset.action;
      if (a === "menu") { Game.stopToMenu(); renderMenu(); show("menu"); AudioSys.startMusic(); }
      if (a === "play") {
        if (!requireProfile()) return;
        openBriefing(Save.active().unlocked);
      }
      if (a === "levels") {
        if (!requireProfile()) return;
        Game.stopToMenu();
        chapter = Levels.chapterOf(Save.active().unlocked).id;
        renderLevels();
        show("levels");
      }
      if (a === "garage") { if (!requireProfile()) return; renderGarage(); show("garage"); }
      if (a === "profile") { renderProfile(); show("profile"); }
      if (a === "settings") { renderSettings(); show("settings"); }
      if (a === "pause") { Game.setPaused(true); show("pause"); }
      if (a === "resume") { Game.setPaused(false); show("play"); }
      if (a === "restart") { Game.restart().then(() => show("play")); }
    });

    $("btn-create-profile").onclick = () => {
      const name = $("profile-name").value;
      const p = Save.createProfile(name, selectedAvatar);
      if (!p) { toast("Enter a driver name"); return; }
      $("profile-name").value = "";
      renderProfile(); renderMenu(); Game.refreshShowroom();
      toast("Profile saved");
    };
    $("profile-name").addEventListener("keydown", (e) => {
      if (e.key === "Enter") $("btn-create-profile").click();
    });

    $("btn-start-level").onclick = async () => {
      AudioSys.stopMusic();
      $("btn-start-level").disabled = true;
      await Game.startLevel(pendingLevel);
      $("btn-start-level").disabled = false;
      $("hud-level").textContent = String(pendingLevel).padStart(3, "0");
      $("hud-time").textContent = "00:00";
      show("play");
    };

    $("btn-retry").onclick = async () => { await Game.restart(); show("play"); };
    $("btn-next").onclick = () => {
      const n = lastResult && lastResult.level ? lastResult.level.n + 1 : 1;
      if (n > 500) { Game.stopToMenu(); renderMenu(); show("menu"); return; }
      if (!Save.isUnlocked(n)) { toast("Next level is locked"); return; }
      openBriefing(n);
    };

    ["set-music", "set-sfx"].forEach((id) => {
      $(id).oninput = () => {
        Save.setSettings({ music: $("set-music").value / 100, sfx: $("set-sfx").value / 100 });
        $("music-val").textContent = $("set-music").value;
        $("sfx-val").textContent = $("set-sfx").value;
        AudioSys.applyVolumes();
      };
    });
    $("set-quality").onchange = () => Save.setSettings({ quality: $("set-quality").value });
    if ($("set-language")) $("set-language").onchange = () => {
      const language = $("set-language").value;
      Save.setSettings({ language });
      applyLanguage(language);
      toast(language === "ar" ? "تم تحديث اللغة" : "Language updated");
    };
    $("set-shadows").onchange = () => Save.setSettings({ shadows: $("set-shadows").checked });
    if ($("set-haptics")) $("set-haptics").onchange = () => Save.setSettings({ haptics: $("set-haptics").checked });
    if ($("set-fps")) $("set-fps").onchange = () => Save.setSettings({ showFps: $("set-fps").checked });
    $("btn-reset-progress").onclick = () => {
      if (!Save.active()) { toast("No active profile"); return; }
      ask("Reset progress", "Stars, unlocks, and credits for this driver will be cleared.", () => {
        Save.resetProgress();
        toast("Progress reset");
        renderMenu();
      });
    };

    $("confirm-no").onclick = closeConfirm;
    $("confirm-yes").onclick = () => {
      const fn = confirmFn;
      closeConfirm();
      if (fn) fn();
    };

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); goBack(); }
      if (e.key === "Enter" && current === "briefing") $("btn-start-level").click();
      if (e.key === "Enter" && current === "menu" && document.activeElement === document.body) {
        const play = document.querySelector('#screen-menu [data-action="play"]');
        if (play) play.click();
      }
    });
  }

  function hud(ev) {
    if (ev.type === "tick") {
      $("hud-speed").textContent = Math.round(ev.speed);
      $("hud-time").textContent = formatTime(ev.timeLeft);
      $("hud-time").classList.toggle("urgent", ev.timeLeft < 10);
      $("hud-gear").textContent = ev.gear;
      $("hud-obj").textContent = ev.obj;
      if ($("hud-progress")) $("hud-progress").style.width = Math.round((ev.progress || 0) * 100) + "%";
      $("hud-nitro").style.width = ev.nitro * 100 + "%";
      $("hud-nitro").style.background = ev.nitro < 0.35 ? "#c4534a" : "";
      const bar = $("hud-speed-bar");
      if (bar) bar.style.width = Math.min(100, ev.speed / 2.2) + "%";
      const rpm = $("hud-rpm");
      if (rpm) rpm.style.width = Math.max(8, Math.min(100, (ev.rpm || 0) * 100)) + "%";
      drawDial(ev.speed, ev.rpm, ev.slip);
      const fpsEl = $("hud-fps");
      if (fpsEl) {
        fpsEl.classList.toggle("hidden", !ev.showFps);
        if (ev.showFps) fpsEl.textContent = Math.round(ev.fps || 0) + " FPS";
      }
      $("hud").classList.toggle("hurt", ev.nitro < 0.35);
    }
    if (ev.type === "msg") {
      $("hud-msg").textContent = ev.text;
      $("hud-msg").classList.remove("pop");
      void $("hud-msg").offsetWidth;
      $("hud-msg").classList.add("pop");
      setTimeout(() => { if ($("hud-msg").textContent === ev.text) $("hud-msg").textContent = ""; }, 1400);
    }
    if (ev.type === "count") {
      const el = $("countdown");
      if (ev.value > 0) {
        el.classList.remove("hidden");
        el.textContent = ev.value > 0.4 ? Math.ceil(ev.value) : "GO";
      } else el.classList.add("hidden");
    }
    if (ev.type === "pause") show("pause");
    if (ev.type === "resume") show("play");
  }

  function end(res) {
    lastResult = res;
    $("minimap").style.display = "none";
    $("hud").classList.add("hidden");
    if (res.win) {
      $("result-kicker").textContent = "Event complete";
      $("result-title").textContent = res.level.title;
      $("result-stars").textContent = "★".repeat(res.stars) + "☆".repeat(3 - res.stars);
      $("result-stats").innerHTML = `
        <div class="stat"><b>${res.time.toFixed(1)}s</b><span>Time</span></div>
        <div class="stat"><b>${res.crashes}</b><span>Contacts</span></div>
        <div class="stat"><b>+${res.coins}</b><span>Credits</span></div>`;
      const next = res.level.n + 1;
      $("result-unlock").textContent = next <= 500 ? "Level " + next + " unlocked" : "Championship complete";
      $("btn-next").style.display = next <= 500 ? "" : "none";
    } else {
      $("result-kicker").textContent = "Event failed";
      $("result-title").textContent = res.reason;
      $("result-stars").textContent = "☆☆☆";
      $("result-stats").innerHTML = `<div class="stat"><b>${res.time.toFixed(1)}s</b><span>Time</span></div>`;
      $("result-unlock").textContent = "Retry to keep your progress moving";
      $("btn-next").style.display = "none";
    }
    show("result");
    renderMenu();
  }

  return { bind, show, renderMenu, hud, end, toast };
})();
