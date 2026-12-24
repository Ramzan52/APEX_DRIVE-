(function boot() {
  const fill = document.getElementById("loader-fill");
  const text = document.getElementById("loader-text");
  const steps = [
    [18, "Loading chassis..."],
    [36, "Building circuits..."],
    [58, "Calibrating physics..."],
    [76, "Lighting the city..."],
    [92, "Syncing driver profiles..."],
    [100, "Ready"],
  ];
  let i = 0;
  const timer = setInterval(() => {
    if (i >= steps.length) {
      clearInterval(timer);
      start();
      return;
    }
    fill.style.width = steps[i][0] + "%";
    text.textContent = steps[i][1];
    i++;
  }, 160);

  function start() {
    if (typeof THREE === "undefined") {
      text.textContent = "3D engine failed to load. Check internet connection.";
      return;
    }
    Game.init();
    Game.setHud(UI.hud);
    Game.setEnd(UI.end);
    UI.bind();
    UI.renderMenu();
    UI.show("menu");
    AudioSys.startMusic();
    setTimeout(() => document.getElementById("loader").classList.add("hide"), 280);
  }
})();
