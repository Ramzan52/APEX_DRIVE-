(async function boot() {
  const fill = document.getElementById("loader-fill");
  const text = document.getElementById("loader-text");

  function progress(p, label) {
    fill.style.width = Math.max(4, p) + "%";
    text.textContent = label || "Loading...";
  }

  if (typeof THREE === "undefined") {
    text.textContent = "3D engine failed to load. Check internet connection.";
    return;
  }

  try {
    progress(6, "Loading cars, skies, and roads");
    await Assets.load(progress);
  } catch (err) {
    console.warn(err);
    text.textContent = "Some assets failed. Starting with fallback graphics.";
  }

  try {
    Game.init();
  Game.setHud(UI.hud);
  Game.setEnd(UI.end);
  UI.bind();
  UI.renderMenu();
  UI.show("menu");
  AudioSys.startMusic();
  setTimeout(() => document.getElementById("loader").classList.add("hide"), 280);

  } catch (err) {
    console.error("Game startup failed", err);
    text.textContent = "3D graphics could not start on this device.";
    fill.style.width = "100%";
    const loader = document.getElementById("loader");
    loader.classList.remove("hide");
    loader.setAttribute("role", "alert");
    return;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();
