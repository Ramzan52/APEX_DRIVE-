import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

window.THREE = THREE;

const CAR_MODELS = [
  "hatchback",
  "muscle-car",
  "suv",
  "supercar",
  "family-sedan",
  "classic-coupe",
  "pickup-truck",
];
const CAR_LOW_ONLY = ["estate-car"];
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

const Assets = {
  ready: false,
  cars: {},
  carsLow: {},
  props: {},
  skies: {},
  envMaps: {},
  asphalt: null,
  loader: null,
  ktx2: null,

  cloneCar(model, low) {
    const pack = low ? this.carsLow[model] || this.cars[model] : this.cars[model] || this.carsLow[model];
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
    scene.background = tex;
    if (!this.envMaps[skyName] && renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envMaps[skyName] = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
    }
    scene.environment = this.envMaps[skyName] || null;
    scene.environmentIntensity = night ? 0.55 : 1;
  },

  makeAsphaltMaterial(repeatX, repeatY) {
    if (this.asphalt) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.asphalt.color,
        normalMap: this.asphalt.normal,
        roughnessMap: this.asphalt.orm,
        metalnessMap: this.asphalt.orm,
        roughness: 1,
        metalness: 1,
        envMapIntensity: 0.55,
        side: THREE.DoubleSide,
      });
      if (mat.map) {
        mat.map = this.asphalt.color.clone();
        mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
        mat.map.repeat.set(repeatX || 8, repeatY || 8);
        mat.map.needsUpdate = true;
      }
      if (mat.normalMap) {
        mat.normalMap = this.asphalt.normal.clone();
        mat.normalMap.wrapS = mat.normalMap.wrapT = THREE.RepeatWrapping;
        mat.normalMap.repeat.set(repeatX || 8, repeatY || 8);
      }
      if (mat.roughnessMap) {
        mat.roughnessMap = this.asphalt.orm.clone();
        mat.roughnessMap.wrapS = mat.roughnessMap.wrapT = THREE.RepeatWrapping;
        mat.roughnessMap.repeat.set(repeatX || 8, repeatY || 8);
        mat.metalnessMap = mat.roughnessMap;
      }
      return mat;
    }
    return new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.88, metalness: 0.08, side: THREE.DoubleSide });
  },

  async load(onProgress) {
    const report = (p, text) => {
      if (onProgress) onProgress(p, text);
    };

    const canvas = document.createElement("canvas");
    const probe = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.ktx2 = new KTX2Loader()
      .setTranscoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/")
      .detectSupport(probe);
    probe.dispose();

    this.loader = new GLTFLoader();
    this.loader.setKTX2Loader(this.ktx2);
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    if (MeshoptDecoder.ready) await MeshoptDecoder.ready;

    const jobs = [];
    CAR_MODELS.forEach((name) => {
      jobs.push({ kind: "car", name, url: `assets/cars/${name}.glb`, low: false });
      jobs.push({ kind: "car", name, url: `assets/cars/${name}-lod2.glb`, low: true });
    });
    CAR_LOW_ONLY.forEach((name) => {
      jobs.push({ kind: "car", name, url: `assets/cars/${name}-lod2.glb`, low: true });
    });
    PROPS.forEach((name) => jobs.push({ kind: "prop", name, url: `assets/props/${name}.glb` }));
    SKIES.forEach((name) => jobs.push({ kind: "sky", name, url: `assets/skies/${name}.jpg` }));
    jobs.push({ kind: "asphalt", name: "color", url: "assets/materials/asphalt-color.ktx2" });
    jobs.push({ kind: "asphalt", name: "normal", url: "assets/materials/asphalt-normal.ktx2" });
    jobs.push({ kind: "asphalt", name: "orm", url: "assets/materials/asphalt-orm.ktx2" });

    let done = 0;
    const texLoader = new THREE.TextureLoader();
    const asphalt = {};

    for (const job of jobs) {
      report(Math.round((done / jobs.length) * 100), "Loading " + job.name.replace("-", " "));
      try {
        if (job.kind === "car") {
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
        } else if (job.kind === "asphalt") {
          const tex = await this.ktx2.loadAsync(job.url);
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = job.name === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          asphalt[job.name] = tex;
        }
      } catch (err) {
        console.warn("Asset failed", job.url, err);
      }
      done++;
    }

    if (asphalt.color) this.asphalt = asphalt;
    this.ready = true;
    report(100, "Ready");
  },
};

window.Assets = Assets;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.body.appendChild(s);
  });
}

await loadScript("js/save.js");
await loadScript("js/levels.js");
await loadScript("js/audio.js");
await loadScript("js/car.js");
await loadScript("js/world.js");
await loadScript("js/game.js");
await loadScript("js/ui.js");
await loadScript("js/main.js");
