const UI = (() => {
  const screens = ["menu", "profile", "levels", "garage", "settings", "briefing", "pause", "result"];
  let selectedAvatar = "🏎️";
  let chapter = 1;
  let filter = "all";
  let pendingLevel = 1;
  let lastResult = null;
  let touchUsed = false;

  const $ = (id) => document.getElementById(id);

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 1800);
  }

  function show(name) {
    screens.forEach((s) => $("screen-" + s).classList.remove("active"));
    if (name && $("screen-" + name)) $("screen-" + name).classList.add("active");
    $("hud").classList.toggle("hidden", name !== "play");
    const playing = name === "play" || name === "pause";
    Game.showTouch(playing && touchUsed);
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
    $("menu-avatar").textContent = p ? p.avatar : "?";
    $("menu-name").textContent = p ? p.name : "No Profile";
    $("menu-meta").textContent = p
      ? "Level " + p.unlocked + " · ★ " + Save.starsOf(p) + " · " + Save.completedCount(p) + "/500"
      : "Create a driver profile";
  }

  function renderProfile() {
    const row = $("avatar-row");
    const avatars = ["🏎️", "🏁", "🔥", "💎", "👑", "⚡", "🛡️", "🌙"];
    row.innerHTML = avatars.map((a) => `<button class="avatar-pick ${a === selectedAvatar ? "active" : ""}" data-av="${a}">${a}</button>`).join("");
    row.querySelectorAll(".avatar-pick").forEach((b) => {
      b.onclick = () => { selectedAvatar = b.dataset.av; renderProfile(); };
    });
    const list = $("profile-cards");
    const data = Save.data;
    if (!data.profiles.length) list.innerHTML = "<p class='hint-line'>No saved drivers yet.</p>";
    else {
      list.innerHTML = data.profiles.map((p) => `
        <div class="profile-card ${p.id === data.activeId ? "active" : ""}">
          <div><b>${p.avatar} ${p.name}</b><div class="chip-meta">Unlocked ${p.unlocked} · ★ ${Save.starsOf(p)}</div></div>
          <div>
            <button class="btn" data-sel="${p.id}">USE</button>
            <button class="btn" data-del="${p.id}">DEL</button>
          </div>
        </div>`).join("");
      list.querySelectorAll("[data-sel]").forEach((b) => b.onclick = () => {
        Save.selectProfile(b.dataset.sel); renderProfile(); renderMenu(); Game.refreshShowroom(); toast("Profile loaded");
      });
      list.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => {
        Save.deleteProfile(b.dataset.del); renderProfile(); renderMenu();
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
    $("levels-stars").textContent = "★ " + Save.starsOf(p);
    $("chapter-bar").innerHTML = Levels.CHAPTERS.map((c) =>
      `<button class="chip ${c.id === chapter ? "active" : ""}" data-ch="${c.id}">${c.id}. ${c.name}</button>`
    ).join("");
    $("chapter-bar").querySelectorAll("[data-ch]").forEach((b) => b.onclick = () => {
      chapter = +b.dataset.ch; renderLevels();
    });
    document.querySelectorAll("[data-filter]").forEach((b) => {
      b.classList.toggle("active", b.dataset.filter === filter);
      b.onclick = () => { filter = b.dataset.filter; renderLevels(); };
    });
    const ch = Levels.CHAPTERS[chapter - 1];
    let html = "";
    for (let n = ch.from; n <= ch.to; n++) {
      const lv = Levels.get(n);
      if (filter !== "all" && lv.type !== filter) continue;
      const unlocked = Save.isUnlocked(n);
      const save = Save.levelSave(n);
      const stars = save ? "★".repeat(save.stars) + "☆".repeat(3 - save.stars) : "☆☆☆";
      html += `<div class="level-card ${unlocked ? "" : "locked"}" data-lv="${n}">
        <div class="n">${String(n).padStart(3, "0")}</div>
        <div class="t">${lv.type}</div>
        <div class="s">${unlocked ? stars : "LOCK"}</div>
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

  function renderGarage() {
    const p = Save.active();
    const stars = Save.starsOf(p);
    $("garage-stars").textContent = "★ " + stars;
    $("garage-grid").innerHTML = Cars.LIST.map((c) => {
      const locked = stars < c.unlock;
      const selected = p && p.selectedCar === c.id;
      return `<div class="car-card ${locked ? "locked" : ""} ${selected ? "selected" : ""}" data-car="${c.id}">
        <h3>${c.name}</h3>
        <div class="car-swatch" style="background:#${c.color.toString(16).padStart(6, "0")}"></div>
        <p>${c.desc}</p>
        <p>SPD ${c.speed.toFixed(2)} · ACC ${c.accel.toFixed(2)}</p>
        <p>${locked ? "Unlock at ★ " + c.unlock : selected ? "SELECTED" : "SELECT"}</p>
      </div>`;
    }).join("");
    $("garage-grid").querySelectorAll(".car-card").forEach((card) => {
      card.onclick = () => {
        const spec = Cars.byId(card.dataset.car);
        if (Save.starsOf(Save.active()) < spec.unlock) { toast("Need more stars"); return; }
        Save.selectCar(spec.id);
        Game.refreshShowroom();
        renderGarage();
        toast(spec.name + " selected");
      };
    });
  }

  function renderSettings() {
    const s = Save.settings();
    $("set-music").value = Math.round(s.music * 100);
    $("set-sfx").value = Math.round(s.sfx * 100);
    $("set-quality").value = s.quality;
    $("set-shadows").checked = !!s.shadows;
  }

  function openBriefing(n) {
    pendingLevel = n;
    const lv = Levels.get(n);
    $("brief-kicker").textContent = "LEVEL " + String(n).padStart(3, "0") + " · " + lv.chapter.name.toUpperCase();
    $("brief-title").textContent = lv.title;
    $("brief-tags").innerHTML = `<span class="tag">${lv.type.toUpperCase()}</span><span class="tag">TIME ${lv.timeLimit}s</span><span class="tag">PAR ${lv.parTime}s</span>`;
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

  function bind() {
    window.addEventListener("touchstart", () => { touchUsed = true; }, { passive: true });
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
      if (a === "levels") { if (!requireProfile()) return; Game.stopToMenu(); renderLevels(); show("levels"); }
      if (a === "garage") { if (!requireProfile()) return; renderGarage(); show("garage"); }
      if (a === "profile") { renderProfile(); show("profile"); }
      if (a === "settings") { renderSettings(); show("settings"); }
      if (a === "pause") { Game.setPaused(true); show("pause"); }
      if (a === "resume") { Game.setPaused(false); show("play"); }
      if (a === "restart") { Game.restart(); show("play"); }
    });

    $("btn-create-profile").onclick = () => {
      const name = $("profile-name").value;
      const p = Save.createProfile(name, selectedAvatar);
      if (!p) { toast("Enter a driver name"); return; }
      $("profile-name").value = "";
      renderProfile(); renderMenu(); Game.refreshShowroom();
      toast("Profile saved");
    };

    $("btn-start-level").onclick = () => {
      AudioSys.stopMusic();
      Game.startLevel(pendingLevel);
      $("hud-level").textContent = String(pendingLevel).padStart(3, "0");
      $("hud-time").textContent = "00:00";
      show("play");
    };

    $("btn-retry").onclick = () => { Game.restart(); show("play"); };
    $("btn-next").onclick = () => {
      const n = lastResult && lastResult.level ? lastResult.level.n + 1 : 1;
      if (n > 500) { Game.stopToMenu(); renderMenu(); show("menu"); return; }
      if (!Save.isUnlocked(n)) { toast("Next level is locked"); return; }
      openBriefing(n);
    };

    ["set-music", "set-sfx"].forEach((id) => {
      $(id).oninput = () => {
        Save.setSettings({ music: $("set-music").value / 100, sfx: $("set-sfx").value / 100 });
        AudioSys.applyVolumes();
      };
    });
    $("set-quality").onchange = () => Save.setSettings({ quality: $("set-quality").value });
    $("set-shadows").onchange = () => Save.setSettings({ shadows: $("set-shadows").checked });
    $("btn-reset-progress").onclick = () => {
      if (!Save.active()) return;
      Save.resetProgress();
      toast("Progress reset");
      renderMenu();
    };
  }

  function hud(ev) {
    if (ev.type === "tick") {
      $("hud-speed").textContent = Math.round(ev.speed);
      $("hud-time").textContent = formatTime(ev.timeLeft);
      $("hud-gear").textContent = ev.gear;
      $("hud-obj").textContent = ev.obj;
      $("hud-nitro").style.width = ev.nitro * 100 + "%";
    }
    if (ev.type === "msg") {
      $("hud-msg").textContent = ev.text;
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
      $("result-kicker").textContent = "LEVEL COMPLETE";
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
      $("result-kicker").textContent = "LEVEL FAILED";
      $("result-title").textContent = res.reason;
      $("result-stars").textContent = "☆☆☆";
      $("result-stats").innerHTML = `<div class="stat"><b>${res.time.toFixed(1)}s</b><span>Time</span></div>`;
      $("result-unlock").textContent = "Retry to unlock progress";
      $("btn-next").style.display = "none";
    }
    show("result");
    renderMenu();
  }

  return { bind, show, renderMenu, hud, end, toast };
})();
