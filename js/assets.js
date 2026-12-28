import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

window.THREE = THREE;
window.THREE_FX = { EffectComposer, RenderPass, UnrealBloomPass, SMAAPass, OutputPass };

const HERO_CARS = [
  "hot-hatchback",
  "muscle-coupe",
  "executive-sedan",
  "sport-sedan",
  "grand-tourer",
  "rear-engine-sports-coupe",
  "mid-engine-supercar",
  "luxury-suv",
  "electric-fastback",
  "ferrari",
];
const FALLBACK_CARS = [
  "hatchback",
  "muscle-car",
  "suv",
  "supercar",
  "family-sedan",
  "classic-coupe",
  "pickup-truck",
];
const PROPS = ["street-lamp", "traffic-cone", "guardrail", "apartment-block", "aspen"];
const SKIES = [
  "clear-noon",
  "scattered-cumulus",
  "moonlit-night",
  "desert-haze",
  "overcast",
  "dusk",
  "snowy-overcast",
  "golden-hour",
  "storm-clouds",
  "winter-sun",
  "morning-fog",
];

const MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);

function prepTex(tex, srgb) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = MOBILE ? 2 : 8;
  return tex;
}

async function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src + "?v=21";
    s.onload = resolve;
    s.onerror = reject;
    document.body.appendChild(s);
  });
}

await loadScript("js/save.js");

const Assets = {
  ready: false,
  cars: {},
  carsLow: {},
  props: {},
  skies: {},
  envMaps: {},
  asphalt: null,
  grass: null,
  loader: null,
  ktx2: null,

  cloneCar(model, low) {
    const pack = this.cars[model] || (low ? this.carsLow[model] : null) || this.carsLow[model];
    if (!pack) return null;
    const root = SkeletonUtils.clone(pack.scene);
    root.userData.sharedAsset = true;
    root.traverse((obj) => {
      obj.userData.sharedAsset = true;
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map((m) => m.clone())
            : obj.material.clone();
        }
      }
    });
    return root;
  },

  cloneProp(name) {
    const pack = this.props[name];
    if (!pack) return null;
    const root = SkeletonUtils.clone(pack.scene);
    root.traverse((obj) => {
      obj.userData.sharedAsset = true;
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return root;
  },

  applySky(scene, renderer, skyName, night) {
    const tex = this.skies[skyName] || this.skies["scattered-cumulus"];
    if (!tex) return;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    if (!this.envMaps[skyName] && renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envMaps[skyName] = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
    }
    scene.environment = this.envMaps[skyName] || null;
    const dusk = skyName === "golden-hour" || skyName === "dusk";
    scene.environmentIntensity = night ? 0.72 : dusk ? 1.12 : 1.26;
  },

  makeAsphaltMaterial(repeatX, repeatY) {
    const src = this.asphalt;
    if (!src) {
      return new THREE.MeshStandardMaterial({
        color: 0x2a2e33, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide, envMapIntensity: 0.85,
      });
    }
    const map = src.color.clone();
    const normalMap = src.normal.clone();
    const roughnessMap = src.rough.clone();
    [map, normalMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX || 1, repeatY || 1);
      t.needsUpdate = true;
    });
    return new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      roughnessMap,
      color: 0x8e949a,
      roughness: 0.68,
      metalness: 0.16,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      envMapIntensity: 1.08,
      side: THREE.DoubleSide,
    });
  },

  makeGrassMaterial(theme) {
    const sky = theme.skyMap || "";
    const arid = sky === "desert-haze";
    const snow = sky === "snowy-overcast";
    const dry = sky === "clear-noon" || sky === "golden-hour" || sky === "overcast";
    if (arid || snow || !this.grass) {
      return new THREE.MeshStandardMaterial({
        color: arid ? 0xc4a066 : snow ? 0xe6eef4 : dry ? theme.ground : theme.ground,
        roughness: snow ? 0.76 : 0.96,
        metalness: 0.02,
      });
    }
    const map = this.grass.color.clone();
    const normalMap = this.grass.normal.clone();
    const roughnessMap = this.grass.rough.clone();
    [map, normalMap, roughnessMap].forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(28, 28);
    });
    return new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      roughnessMap,
      color: theme.night ? 0x5d734c : dry ? 0xcbb98a : 0x7aa85a,
      roughness: 0.92,
      metalness: 0.02,
      clearcoat: 0.04,
      clearcoatRoughness: 0.82,
    });
  },

  async runJobs(jobs, onProgress, label) {
    const texLoader = new THREE.TextureLoader();
    const grass = this.grass || {};
    const asphalt = this.asphalt || {};
    let done = 0;
    const limit = MOBILE ? 3 : 5;
    let cursor = 0;

    const work = async () => {
      while (cursor < jobs.length) {
        const job = jobs[cursor++];
        if (onProgress) onProgress(Math.round((done / Math.max(1, jobs.length)) * 100), (label || "Loading ") + job.name.replace(/-/g, " "));
        try {
          if (job.kind === "hero") {
            this.cars[job.name] = await this.loader.loadAsync(job.url);
          } else if (job.kind === "car") {
            const gltf = await this.loader.loadAsync(job.url);
            if (job.low) this.carsLow[job.name] = gltf;
            else this.cars[job.name] = gltf;
          } else if (job.kind === "prop") {
            this.props[job.name] = await this.loader.loadAsync(job.url);
          } else if (job.kind === "sky") {
            const tex = await texLoader.loadAsync(job.url);
            tex.mapping = THREE.EquirectangularReflectionMapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            this.skies[job.name] = tex;
          } else if (job.kind === "jpg") {
            const tex = prepTex(await texLoader.loadAsync(job.url), job.srgb);
            if (job.set === "grass") grass[job.name] = tex;
            else asphalt[job.name] = tex;
          }
        } catch (err) {
          console.warn("Asset failed", job.url, err);
        }
        done++;
      }
    };

    await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, work));
    if (grass.color) this.grass = grass;
    if (asphalt.color) this.asphalt = asphalt;
  },

  async load(onProgress) {
    this.ktx2 = new KTX2Loader()
      .setTranscoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/");

    this.loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("assets/vendor/draco/");
    this.loader.setDRACOLoader(draco);
    this.loader.setKTX2Loader(this.ktx2);
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    if (MeshoptDecoder.ready) await MeshoptDecoder.ready;

    const profile = window.Save && Save.active();
    const selected = CarsSafeModel(profile);
    const criticalHero = Array.from(new Set([selected, "hot-hatchback", "ferrari"]));
    const critical = [];
    criticalHero.forEach((name) => critical.push({ kind: "hero", name, url: `assets/cars/hero/${name}.glb` }));
    PROPS.forEach((name) => critical.push({ kind: "prop", name, url: `assets/props/${name}.glb` }));
    SKIES.forEach((name) => critical.push({ kind: "sky", name, url: `assets/skies/${name}.jpg` }));
    critical.push({ kind: "jpg", set: "grass", name: "color", url: "assets/materials/grass-diff.jpg", srgb: true });
    critical.push({ kind: "jpg", set: "grass", name: "normal", url: "assets/materials/grass-nor.jpg", srgb: false });
    critical.push({ kind: "jpg", set: "grass", name: "rough", url: "assets/materials/grass-rough.jpg", srgb: false });
    critical.push({ kind: "jpg", set: "asphalt", name: "color", url: "assets/materials/asphalt-diff.jpg", srgb: true });
    critical.push({ kind: "jpg", set: "asphalt", name: "normal", url: "assets/materials/asphalt-nor.jpg", srgb: false });
    critical.push({ kind: "jpg", set: "asphalt", name: "rough", url: "assets/materials/asphalt-rough.jpg", srgb: false });

    await this.runJobs(critical, onProgress, "Loading ");
    this.ready = true;
    if (onProgress) onProgress(100, "Ready");

    const rest = [];
    HERO_CARS.filter((name) => !criticalHero.includes(name)).forEach((name) => rest.push({ kind: "hero", name, url: `assets/cars/hero/${name}.glb` }));
    if (!MOBILE) {
      FALLBACK_CARS.forEach((name) => {
        rest.push({ kind: "car", name, url: `assets/cars/${name}.glb`, low: false });
        rest.push({ kind: "car", name, url: `assets/cars/${name}-lod2.glb`, low: true });
      });
      rest.push({ kind: "car", name: "estate-car", url: "assets/cars/estate-car-lod2.glb", low: true });
    }
    const idleLoad = () => {
      this.background = rest.length ? this.runJobs(rest, null, "") : Promise.resolve();
    };
    if ("requestIdleCallback" in window) window.requestIdleCallback(idleLoad, { timeout: 2500 });
    else setTimeout(idleLoad, 1800);
  },
};

function CarsSafeModel(profile) {
  const map = {
    coupe: "hot-hatchback",
    sport: "muscle-coupe",
    gt: "executive-sedan",
    super: "grand-tourer",
    hyper: "ferrari",
  };
  return map[(profile && profile.selectedCar) || "coupe"] || "hot-hatchback";
}

window.Assets = Assets;
window.APEX_MOBILE = MOBILE;

await loadScript("js/levels.js");
await loadScript("js/audio.js");
await loadScript("js/car.js");
await loadScript("js/world.js");
await loadScript("js/vfx.js");
await loadScript("js/game.js");
await loadScript("js/ui.js");
await loadScript("js/main.js");
