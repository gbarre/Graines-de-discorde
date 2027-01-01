// Three.js view of the running game, in every mode. Reads the state only.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { G } from './game.js';
import { W } from './world.js';
import {
  PLANK, ROCK, SOIL,
} from './tracked.js';
import { Scenery } from './scenery3d.js';
import {
  bag, bug, crate, crown, goldSeed, weaponMesh,
} from './arms3d.js';
import { BACK, FRONT, Terrain3D } from './terrain3d.js';
import {
  MOODS, bell, bloom, bricks, garden, gate, greenhouse, hatchPot, makeSprout, nettles,
  relic, sproutParts,
} from './models3d.js';
import { drawRole } from './render.js';

const MAX_SMOKE = 180;
const FLASHES = 8;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const WALK_Z = 3; // Depth at which sprouts walk.
const MAX_BITS = 260;
const MAX_BOARDS = 240;
const RING = [new THREE.Color('#fffbe6'), new THREE.Color('#ffc21a')];
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export class View3D {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(26, 1, 50, 6000);
    this.look = { yaw: 0, pitch: 0.12 };
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -WALK_Z);
    this.ratio = Math.min(2, devicePixelRatio || 1);
    this.effects = true;
    this.slow = 0;
  }

  load() {
    const { world, evac } = G;
    const level = evac?.level || G.level || {};
    const { theme } = world;
    // Battles span the whole world, evacuations frame their level.
    this.view = evac ? level.view : [0, 60, W, 960];
    this.world = world;
    this.mood = MOODS[theme.name];
    world.dirty.length = 0;
    this.laid = -1;
    this.frames = 0;
    this.scene?.traverse((o) => o.geometry?.dispose());
    const scene = new THREE.Scene();
    this.scene = scene;
    this.sky(theme);

    const [x0, y0, x1, y1] = this.view;
    const isRock = (x, y) => (
      world.mask[Math.floor(y) * W + Math.floor(x)] === ROCK
    );
    const area = [Math.max(0, x0 - 40), y0 - 60, Math.min(W - 1, x1 + 40), 956];
    this.terrain = new Terrain3D(world, area);
    this.scenery = world.items?.length ? new Scenery(world) : null;
    if (this.scenery) scene.add(this.scenery.group);
    scene.add(this.terrain.group, bricks(level.map || [], isRock, FRONT + 2, BACK - 2));
    this.garden = garden(theme, [x0, x1], G.water - 80);
    scene.add(this.garden.group);
    if (evac) {
      const house = greenhouse();
      house.position.set(level.exit[0], -level.exit[1], 0);
      scene.add(house);
    }
    for (const hatch of [level.hatch, level.hatch2]) {
      if (!hatch) continue;
      const pot = hatchPot();
      pot.position.set(hatch[0], -hatch[1] + 22, WALK_Z);
      scene.add(pot);
    }
    if (level.weeds?.length) scene.add(nettles(level.weeds, BACK));
    this.bells = G.bells.map((b) => {
      const model = bell(!evac);
      model.group.position.set(b.x, -b.y, WALK_Z - 2);
      scene.add(model.group);
      return model;
    });
    this.gates = world.gates.map((g) => {
      const model = gate(g.w, g.h, FRONT - BACK - 8);
      model.position.set(g.x + g.w / 2, 0, (FRONT + BACK) / 2);
      scene.add(model);
      return model;
    });
    this.actors = new Map();
    this.warfare();
    this.flakes = this.mood.winter ? this.snow([x0, y0, x1, y1]) : null;
    this.grow(world, [x0 - 30, y0 - 20, x1 + 30]);
    this.pebbles(world, [x0, y0, x1, y1]);
    this.meadow();
    this.relics(world, [x0, y0, x1, y1]);
    this.water();

    const wood = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    this.boards = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1), wood, MAX_BOARDS,
    );
    this.boards.castShadow = true;
    this.boards.receiveShadow = true;
    this.boards.frustumCulled = false;
    this.bits = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), MAX_BITS,
    );
    this.bits.frustumCulled = false;
    this.rings = new THREE.InstancedMesh(
      new THREE.TorusGeometry(14, 0.8, 8, 36),
      new THREE.MeshBasicMaterial(), 30,
    );
    this.rings.frustumCulled = false;
    scene.add(this.boards, this.bits, this.rings);
    this.sprouts = new Map();
    this.badges = new Map();
    this.composer?.dispose();
    this.composer = null;
    this.resize();
  }

  sky(theme) {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 256;
    const c = canvas.getContext('2d');
    const fade = c.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, theme.sky[0]);
    fade.addColorStop(0.62, theme.sky[1]);
    c.fillStyle = fade;
    c.fillRect(0, 0, 4, 256);
    const sky = new THREE.CanvasTexture(canvas);
    sky.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(theme.sky[1], 1500, 4300);

    // A tiny studio, seen only in reflections and ambient light.
    const studio = new THREE.Scene();
    const shell = sky.clone();
    shell.mapping = THREE.EquirectangularReflectionMapping;
    studio.background = shell;
    const panel = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 12, 8) }),
    );
    panel.position.set(-5, 6, 5);
    studio.add(panel);
    const baker = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = baker.fromScene(studio, 0.03).texture;
    this.scene.environmentIntensity = this.mood.night ? 0.6 : 0.38;
    this.renderer.toneMappingExposure = this.mood.exposure;
    baker.dispose();

    const [x0, y0, x1, y1] = this.view;
    const middle = new THREE.Vector3((x0 + x1) / 2, -(y0 + y1) / 2, 0);
    // On wide levels the shadow frame follows the camera instead.
    const wide = Math.min(1500, x1 - x0);
    this.sun = x1 - x0 > 1500 ? { x0, x1, y: middle.y } : null;
    const sun = new THREE.DirectionalLight(...this.mood.sun);
    sun.position.copy(middle).add(new THREE.Vector3(-420, 560, 620));
    sun.target.position.copy(middle);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 1.2;
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, {
      left: -wide / 2 - 200, right: wide / 2 + 200,
      top: (y1 - y0) / 2 + 220, bottom: -(y1 - y0) / 2 - 190,
      near: 100, far: 2400,
    });
    if (this.sun) this.sun.light = sun;
    this.scene.add(
      sun, sun.target,
      new THREE.HemisphereLight(this.mood.fill[0], '#8a4a3a', this.mood.fill[1]),
    );
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(105, 48),
      new THREE.MeshBasicMaterial({
        color: this.mood.night
          ? new THREE.Color(0.95, 1.05, 1.2) : new THREE.Color(1.2, 1.05, 0.8),
        fog: false,
      }),
    );
    disc.position.set(middle.x + 380, -G.water + 565, -2100);
    this.scene.add(disc);
    if (this.mood.night) this.stars(middle);
  }

  // Blades of grass over the whole depth, bent by a shader.
  grow(world, [x0, y0, x1]) {
    const spots = [];
    for (let x = Math.round(x0); x < x1; x += 2) {
      for (let y = y0; y < Math.min(950, G.water); y += 1) {
        const i = y * W + x;
        // Craters and tunnels stay bare, even when the view is rebuilt.
        if (!world.turf[i] || world.mask[i] !== SOIL || world.mask[i - W]) continue;
        // Leave steep flanks bare.
        if (!world.mask[i + 6 * W - 4] || !world.mask[i + 6 * W + 4]) continue;
        for (let k = 0; k < 6; k += 1) {
          const z = k
            ? BACK + Math.random() * (FRONT - 4 - BACK)
            : FRONT - 6 + Math.random() * 4;
          spots.push([x + Math.random() * 2, y, z]);
        }
      }
    }
    const blade = new THREE.PlaneGeometry(1.5, 1, 1, 3).translate(0, 0.5, 0);
    const { position } = blade.attributes;
    for (let i = 0; i < position.count; i += 1) {
      position.setX(i, position.getX(i) * (1 - position.getY(i) * 0.85));
    }
    const normals = blade.attributes.normal;
    for (let i = 0; i < normals.count; i += 1) normals.setXYZ(i, 0, 0.8, 0.6);
    const material = new THREE.MeshStandardMaterial({
      roughness: 0.8, side: THREE.DoubleSide,
    });
    this.wind = { value: 0 };
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = this.wind;
      shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float phase = instanceMatrix[3].x * 0.03 + instanceMatrix[3].z * 0.05;
          transformed.x += position.y * position.y
            * (sin(uWind * 1.6 + phase) * 1.6 + sin(uWind * 3.7 + phase * 3.0) * 0.5);`);
    };
    this.grass = new THREE.InstancedMesh(blade, material, spots.length);
    this.grassSpots = spots;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const tint = new THREE.Color();
    const base = new THREE.Color().setRGB(
      ...world.theme.grass.map((v) => v / 255), THREE.SRGBColorSpace,
    );
    spots.forEach(([x, y, z], i) => {
      // Short blades in front, so that sprouts stay in sight.
      const tall = z > 0 ? 3 + Math.random() * 3.5 : 6 + Math.random() * 8;
      q.setFromEuler(e.set(
        (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.5) * 0.5,
      ));
      m.compose(new THREE.Vector3(x, -y - 1, z), q, new THREE.Vector3(1.2, tall, 1));
      this.grass.setMatrixAt(i, m);
      const light = 0.75 + Math.random() * 0.6;
      this.grass.setColorAt(i, tint.copy(base).multiplyScalar(light));
    });
    this.grass.receiveShadow = true;
    this.grass.frustumCulled = false;
    this.scene.add(this.grass);
  }

  // Flowers, mostly behind the walking line.
  meadow() {
    this.extras = [];
    if (this.mood.winter) return;
    const places = this.grassSpots.filter(([, , z]) => z < -22 && z > BACK + 8);
    for (const [kind, share] of [['daisy', 0.022], ['poppy', 0.012], ['tulip', 0.01]]) {
      // Red flowers would hide the red sprouts of the evacuation.
      const shown = kind !== 'poppy' || this.scenery;
      const spots = shown ? places.filter(() => Math.random() < share) : [];
      if (!spots.length) continue;
      const mesh = new THREE.InstancedMesh(
        bloom(kind), sproutParts().green, spots.length,
      );
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      spots.forEach(([x, y, z], i) => {
        const s = 0.8 + Math.random() * 0.6;
        q.setFromAxisAngle(up, (Math.random() - 0.5) * 1.4);
        mesh.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(x, -y - 1, z), q, new THREE.Vector3(s, s, s),
        ));
      });
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.extras.push({ mesh, spots, r: 0 });
    }
  }

  relics(world, [x0, y0, x1, y1]) {
    for (const kind of ['bone', 'shell']) {
      const spots = [];
      for (let i = 0; i < 160 && spots.length < (x1 - x0) / 420; i += 1) {
        const x = Math.round(x0 + Math.random() * (x1 - x0));
        const y = Math.round(y0 + 60 + Math.random() * (y1 - y0 - 60));
        const deep = [[-22, 0], [22, 0], [0, -34], [0, 16]].every(([dx, dy]) => (
          world.mask[(y + dy) * W + x + dx] === SOIL
        ));
        if (deep && y < G.water - 20) spots.push([x, y]);
      }
      if (!spots.length) continue;
      const mesh = new THREE.InstancedMesh(
        relic(kind), sproutParts().green, spots.length,
      );
      spots.forEach(([x, y], i) => mesh.setMatrixAt(i, new THREE.Matrix4()
        .makeRotationZ(Math.random() * 3).setPosition(x, -y, FRONT + 0.6)));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.extras.push({ mesh, spots, r: 9 });
    }
  }

  pebbles(world, [x0, y0, x1, y1]) {
    const spots = [];
    for (let i = 0; i < 500 && spots.length < 52; i += 1) {
      const x = Math.round(x0 + Math.random() * (x1 - x0));
      const y = Math.round(y0 + 40 + Math.random() * (y1 - y0));
      const r = 2 + Math.random() * 5;
      const inside = [[0, -r - 14], [0, r + 6], [-r - 6, 0], [r + 6, 0]]
        .every(([dx, dy]) => (
          world.mask[Math.round(y + dy) * W + Math.round(x + dx)] === SOIL
        ));
      if (inside) spots.push([x, y, r]);
    }
    const mesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.8 }), Math.max(1, spots.length),
    );
    const tint = new THREE.Color();
    spots.forEach(([x, y, r], i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(x, -y, FRONT - r * 0.3),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.random() * 3)),
        new THREE.Vector3(r * 1.35, r, r * 0.75),
      ));
      mesh.setColorAt(i, tint.setHSL(0.06, 0.2, 0.2 + Math.random() * 0.16));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.stones = mesh;
    this.stoneSpots = spots;
    this.scene.add(mesh);
  }

  water() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    const image = c.createImageData(size, size);
    const wave = (x, y) => {
      const k = (Math.PI * 2) / size;
      return Math.sin(x * k * 3 + Math.sin(y * k * 2) * 1.5)
        + Math.sin(y * k * 5 + Math.sin(x * k * 2) * 2) * 0.8
        + Math.sin((x + y) * k * 7) * 0.35;
    };
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4;
        image.data[i] = 128 + (wave(x - 1, y) - wave(x + 1, y)) * 110;
        image.data[i + 1] = 128 + (wave(x, y - 1) - wave(x, y + 1)) * 110;
        image.data[i + 2] = 255;
        image.data[i + 3] = 255;
      }
    }
    c.putImageData(image, 0, 0);
    this.ripples = new THREE.CanvasTexture(canvas);
    this.ripples.wrapS = THREE.RepeatWrapping;
    this.ripples.wrapT = THREE.RepeatWrapping;
    this.ripples.repeat.set(17, 9);
    const pond = new THREE.Mesh(
      new THREE.PlaneGeometry(4200, 1500),
      new THREE.MeshPhysicalMaterial({
        color: this.mood.water, roughness: 0.16, metalness: 0,
        normalMap: this.ripples, normalScale: new THREE.Vector2(0.2, 0.2),
        transparent: true, opacity: 0.88, envMapIntensity: 0.7,
      }),
    );
    pond.rotation.x = -Math.PI / 2;
    const middle = (this.view[0] + this.view[2]) / 2;
    pond.position.set(middle, -G.water, 100);
    pond.receiveShadow = true;
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(5200, 1200),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(this.mood.water).multiplyScalar(0.45),
      }),
    );
    bed.position.set(middle, -G.water - 640, 60);
    this.pond = pond;
    this.bed = bed;
    this.scene.add(pond, bed);
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    this.size = { w, h };
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.scene) return;
    if (!this.composer) {
      const target = new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType, samples: 4,
      });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.28, 0.55, 1.8);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
  }

  // The 2D camera leads: same centre, same number of pixels per unit.
  place(cam) {
    const tall = this.size.h / cam.z;
    const far = tall / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    const { yaw, pitch } = this.look;
    const shake = calm.matches ? 0 : G.shake || 0;
    const aim = new THREE.Vector3(
      cam.x + (Math.random() - 0.5) * shake,
      -cam.y + (Math.random() - 0.5) * shake, 0,
    );
    this.camera.position.set(
      aim.x + Math.sin(yaw) * Math.cos(pitch) * far,
      aim.y + Math.sin(pitch) * far,
      Math.cos(yaw) * Math.cos(pitch) * far,
    );
    this.camera.lookAt(aim);
    // Haze starts behind the level whatever the zoom.
    this.scene.fog.near = far + 330;
    this.scene.fog.far = far + 3200;
    this.camera.updateMatrixWorld();
    if (this.sun) {
      const { light, x0, x1, y } = this.sun;
      const x = Math.max(x0 + 650, Math.min(x1 - 650, Math.round(cam.x / 80) * 80));
      light.target.position.set(x, y, 0);
      light.position.set(x - 420, y + 560, 620);
    }
  }

  // Level coordinates to screen point.
  project = (x, y) => {
    const p = new THREE.Vector3(x, -y, WALK_Z).project(this.camera);
    return {
      x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h,
    };
  };

  // Screen point to level coordinates, on the plane where sprouts walk.
  pick = (px, py) => {
    this.ray.setFromCamera(new THREE.Vector2(
      (px / this.size.w) * 2 - 1, 1 - (py / this.size.h) * 2,
    ), this.camera);
    const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return hit ? { x: hit.x, y: -hit.y } : { x: 0, y: 0 };
  };

  // Shared pools for battles: smoke, flashes and tracer shots.
  warfare() {
    this.smoke = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshStandardMaterial({
        color: '#fffaf0', transparent: true, opacity: 0.5, roughness: 1,
        depthWrite: false,
      }), MAX_SMOKE,
    );
    this.smoke.frustumCulled = false;
    this.smoke.count = 0;
    this.flashes = Array.from({ length: FLASHES }, () => {
      const group = new THREE.Group();
      for (const [size, color] of [
        [1, new THREE.Color(1.7, 0.5, 0.12)], [0.68, new THREE.Color(2.3, 1.5, 0.4)],
      ]) {
        const ball = new THREE.Mesh(
          new THREE.IcosahedronGeometry(size, 4),
          new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
        );
        group.add(ball);
      }
      group.visible = false;
      this.scene.add(group);
      return group;
    });
    this.blast = new THREE.PointLight('#ffb357', 0, 420, 1.6);
    this.trace = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 0.8) }),
    );
    this.trace.visible = false;
    this.scene.add(this.smoke, this.blast, this.trace);
  }

  syncBlasts() {
    const m = new THREE.Matrix4();
    let puffs = 0;
    let flash = 0;
    let light = 0;
    this.trace.visible = false;
    for (const group of this.flashes) group.visible = false;
    for (const f of G.fx) {
      const t = f.life / f.max;
      if (f.type === 'smoke' && puffs < MAX_SMOKE) {
        f.z ??= WALK_Z + Math.random() * 16;
        // Puffs cannot fade one by one: they shrink away instead.
        const size = f.size * (1.3 - t * 0.5) * Math.min(1, t * 2.4);
        m.makeScale(size, size, size).setPosition(f.x, -f.y, f.z);
        this.smoke.setMatrixAt(puffs, m);
        puffs += 1;
      } else if (f.type === 'flash' && flash < FLASHES) {
        const group = this.flashes[flash];
        flash += 1;
        group.visible = true;
        group.position.set(f.x, -f.y, WALK_Z + 4);
        group.scale.setScalar(f.rad * (0.5 + (1 - t * t) * 0.65));
        for (const ball of group.children) ball.material.opacity = t * 0.9;
        if (f.rad * t > light) {
          light = f.rad * t;
          this.blast.position.set(f.x, -f.y + 10, 70);
        }
      } else if (f.type === 'trace') {
        const dx = f.tx - f.x;
        const dy = f.y - f.ty;
        this.trace.visible = true;
        this.trace.position.set(f.x + dx / 2, -f.y + dy / 2, WALK_Z + 9);
        this.trace.rotation.z = Math.atan2(dy, dx);
        this.trace.scale.set(Math.hypot(dx, dy), 2.6 * t, 2.6 * t);
      }
    }
    this.blast.intensity = light * 320;
    this.smoke.count = puffs;
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  // Creates, updates and removes the model of each thing in a list.
  cast(list, make, update) {
    for (const o of list) {
      let model = this.actors.get(o);
      if (!model) {
        model = make(o);
        this.actors.set(o, model);
        this.scene.add(model.root);
      }
      model.seen = this.frames;
      update(model, o);
    }
  }

  syncBattle(time) {
    this.cast(G.units.filter((u) => u.hp > 0), (u) => {
      const model = makeSprout(u.team);
      for (const [, bead] of model.beads) bead.visible = false;
      model.tool.visible = false;
      model.angle = u.face * 0.8;
      if (u.crown) {
        const top = crown();
        top.position.y = 19;
        model.turn.add(top);
      }
      model.arm = new THREE.Group();
      model.arm.rotation.order = 'YXZ';
      model.root.add(model.arm);
      return model;
    }, (model, u) => this.pose(model, u, time));

    this.cast(G.objects, (o) => (o.kind === 'bug' ? bug() : bag()), (model, o) => {
      const { root } = model;
      if (o.kind === 'bug') {
        const hop = Math.abs(Math.sin(G.clock / 16 + o.x)) * 2.5;
        root.position.set(o.x, -o.y + hop, WALK_Z);
        root.rotation.y = -0.7 + Math.sin(time + o.x) * 0.5;
      } else {
        root.position.set(o.x, -o.y, WALK_Z);
        root.scale.setScalar(o.lit ? 1.1 + Math.sin(G.clock) * 0.12 : 1);
      }
    });

    this.cast(G.crates, (o) => crate(o.gift), (model, o) => {
      model.root.position.set(o.x, -o.y, WALK_Z);
      model.chute.visible = Boolean(o.chute);
      model.root.rotation.z = o.chute ? Math.sin(time * 2) * 0.12 : 0;
    });

    this.cast(G.shots, (s) => {
      const size = {
        grenade: 0.75, pepin: 0.8, pois: 0.85, noix: 0.8,
      }[s.id] || 1;
      const root = weaponMesh(s.id);
      root.scale.setScalar(size);
      return { root };
    }, ({ root }, s) => {
      root.position.set(s.x, -s.y, WALK_Z + 4);
      root.rotation.z = s.id === 'pois' ? Math.atan2(-s.vy, s.vx) : -s.spin;
    });

    this.cast(G.goal ? [G.goal] : [], goldSeed, (model, goal) => {
      model.root.position.set(goal.x, -goal.y + Math.sin(time * 3) * 3, WALK_Z + 2);
      model.seed.rotation.set(0, time * 1.6, 0.3);
    });

    for (const [key, model] of this.actors) {
      if (model.seen !== this.frames) {
        this.scene.remove(model.root);
        this.actors.delete(key);
      }
    }
  }

  // Stance of a fighter: legs, lean, and the weapon held along the aim.
  pose(model, u, time) {
    const on = u === G.active && (G.phase === 'play' || G.phase === 'retreat');
    const size = (u.r / 11) * 1.38;
    const stride = u.step * 2;
    const moving = on && u.ground && u.step !== model.step;
    model.step = u.step;
    const hop = moving ? Math.abs(Math.sin(stride)) * 1.6 : 0;
    model.root.scale.setScalar(size);
    model.root.position.set(u.x, -u.y - u.r + hop, WALK_Z);
    model.angle += (u.face * 0.8 - model.angle) * 0.2;
    model.turn.rotation.y = model.angle;
    model.turn.rotation.z = moving ? Math.sin(stride) * 0.08 : 0;
    const squash = 1 - u.squash * 0.5;
    const breath = 1 + Math.sin(time * 2.6 + u.x) * 0.015;
    model.body.scale.set(1 / Math.sqrt(squash), squash * breath, 1 / Math.sqrt(squash));
    model.leaves.position.y = 17.6 * squash;
    model.leaves.rotation.z = Math.sin(time * 2.2 + u.x) * 0.06
      + (u.ground ? 0 : Math.max(-0.5, Math.min(0.5, u.vx * 0.07)));
    model.feet.forEach((foot, i) => {
      const beat = moving ? Math.sin(stride + i * Math.PI) : 0;
      foot.position.z = beat * 3;
      foot.position.y = Math.max(0, beat) * 1.8;
    });
    const gliding = on && G.fly > 0;
    model.glider.visible = gliding;
    const armed = on && !gliding && (G.swing > 0
      || (G.phase === 'play' && G.ammo[G.side][G.weapon] > 0));
    model.arm.visible = armed;
    if (!armed) return;
    if (model.held !== G.weapon) {
      model.held = G.weapon;
      model.arm.clear();
      const mesh = weaponMesh(G.weapon);
      mesh.position.x = 5;
      mesh.scale.setScalar(0.66);
      model.arm.add(mesh);
    }
    const hit = G.swing > 0 ? Math.sin((G.swing / 16) * Math.PI) * 1.6 : 0;
    const a = u.aim + hit;
    model.arm.position.set(Math.cos(a) * u.face * 7, 7 + Math.sin(a) * 7, 9);
    model.arm.rotation.set(0, u.face > 0 ? 0 : Math.PI, a);
  }

  // Picture of the job waiting for a sprout, above its leaves.
  badge(s, p) {
    if (p.badge) p.badge.visible = Boolean(s.next);
    if (!s.next || p.shown === s.next) return;
    if (!this.badges.has(s.next)) {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const c = canvas.getContext('2d');
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.arc(48, 48, 46, 0, 7);
      c.fill();
      c.translate(48, 48);
      c.scale(1.9, 1.9);
      drawRole(c, s.next);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      this.badges.set(s.next, new THREE.SpriteMaterial({ map, depthTest: false }));
    }
    if (!p.badge) {
      p.badge = new THREE.Sprite();
      p.badge.scale.setScalar(17);
      p.badge.position.y = 50;
      p.badge.renderOrder = 5;
      p.root.add(p.badge);
    }
    p.badge.material = this.badges.get(s.next);
    p.badge.visible = true;
    p.shown = s.next;
  }

  stars(middle) {
    const list = [];
    for (let i = 0; i < 260; i += 1) {
      list.push(
        middle.x + (Math.random() - 0.5) * 4200,
        -G.water + 380 + Math.random() * 1100, -2300,
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({
      color: '#ffffff', size: 2.4, sizeAttenuation: false, fog: false,
      transparent: true, opacity: 0.85,
    })));
  }

  snow([x0, y0, x1, y1]) {
    const seeds = Array.from({ length: 220 }, () => [
      x0 - 250 + Math.random() * (x1 - x0 + 500), Math.random(),
      -200 + Math.random() * 380, Math.random() * 7,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(
      new Float32Array(seeds.length * 3), 3,
    ));
    const points = new THREE.Points(g, new THREE.PointsMaterial({
      color: '#ffffff', size: 4.5, transparent: true, opacity: 0.9,
    }));
    points.frustumCulled = false;
    this.scene.add(points);
    return { seeds, points, top: y0 - 150, tall: y1 - y0 + 200 };
  }

  fall(time) {
    const { seeds, points, top, tall } = this.flakes;
    const { position } = points.geometry.attributes;
    seeds.forEach(([x, start, z, turn], i) => {
      const t = (start + time * 0.05) % 1;
      position.setXYZ(i, x + Math.sin(time + turn) * 12, -top - t * tall, z);
    });
    position.needsUpdate = true;
  }

  syncSprouts(time) {
    const { list } = G.evac;
    const { tools } = sproutParts();
    const seen = new Set();
    let ring = 0;
    for (const s of list) {
      seen.add(s.id);
      let p = this.sprouts.get(s.id);
      if (!p) {
        p = makeSprout();
        p.angle = s.dir * 0.9;
        this.sprouts.set(s.id, p);
        this.scene.add(p.root);
      }
      const moving = s.state === 'walk' || s.state === 'climb';
      const stride = s.step * 2.6;
      const hop = moving ? Math.abs(Math.sin(stride)) * 1.5 : 0;
      p.root.scale.setScalar(1.2);
      p.root.position.set(s.x, -s.y + hop, WALK_Z + ((s.id * 5) % 9) - 4);
      // Three-quarter view: the face stays readable from the front.
      const wish = s.state === 'plante' ? 0 : s.dir * (s.state === 'bore' ? 1.25 : 0.9);
      p.angle += (wish - p.angle) * 0.18;
      p.turn.rotation.y = p.angle;
      p.turn.rotation.z = moving ? Math.sin(stride) * 0.09 : 0;
      const squash = s.state === 'fall' ? 1.1 : 1 - hop * 0.02;
      p.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      p.leaves.rotation.z = Math.sin(time * 2.4 + s.id) * 0.07
        + (s.state === 'fall' ? 0.2 : 0);
      p.leaves.rotation.x = Math.sin(stride * 2) * (moving ? 0.1 : 0);
      p.feet.forEach((foot, i) => {
        const beat = moving ? Math.sin(stride + i * Math.PI) : 0;
        foot.position.z = beat * 3;
        foot.position.y = Math.max(0, beat) * 1.6;
      });
      const held = {
        pioche: tools.trowel, bore: tools.trowel, plante: tools.sign, pont: tools.board,
      }[s.state];
      p.tool.visible = Boolean(held);
      if (held) {
        p.tool.geometry = held;
        const beat = Math.sin(time * 14) * 0.5;
        if (s.state === 'plante') {
          p.tool.position.set(8.5, 1, 5);
          p.tool.rotation.set(0, 0, 0);
        } else if (s.state === 'pont') {
          p.tool.position.set(0, 9 + beat, 10);
          p.tool.rotation.set(0, 0, 0);
        } else {
          p.tool.position.set(5.5, 7, 8);
          p.tool.rotation.set(s.state === 'bore' ? -1.35 + beat * 0.5 : beat * 0.6, 0, 0);
        }
      }
      p.glider.visible = s.state === 'fall' && Boolean(s.glide);
      const kept = p.beads.filter(([perk]) => s[perk]);
      for (const [, bead] of p.beads) bead.visible = false;
      kept.forEach(([, bead], i) => {
        bead.visible = !p.glider.visible;
        bead.position.set((i - (kept.length - 1) / 2) * 6, 38, 0);
      });
      this.badge(s, p);
      if (G.evac.frozen && ring < 30) {
        const m = new THREE.Matrix4().makeTranslation(
          p.root.position.x, p.root.position.y + 12, WALK_Z + 14,
        );
        this.rings.setMatrixAt(ring, m);
        this.rings.setColorAt(ring, RING[s.next ? 1 : 0]);
        ring += 1;
      }
    }
    this.rings.count = ring;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    for (const [id, p] of this.sprouts) {
      if (!seen.has(id)) {
        this.scene.remove(p.root);
        this.sprouts.delete(id);
      }
    }
  }

  syncWorld(time) {
    const { world } = G;
    this.bells.forEach((model, i) => {
      const { rung } = G.bells[i];
      model.swing.rotation.z = rung
        ? Math.sin(rung / 4) * Math.exp(-rung / 40) * 0.8 : Math.sin(time * 2) * 0.05;
      model.gold.emissiveIntensity = rung ? 0.05 : 0.4 + Math.sin(time * 4) * 0.2;
    });
    this.gates.forEach((model, i) => {
      const g = world.gates[i];
      // The gate shrinks as it slides up, so it never shows above the wall.
      const left = 1 - g.open / 60;
      model.visible = left > 0.02;
      model.scale.y = Math.max(0.02, left);
      model.position.y = -g.y - (g.h * left) / 2;
    });
    if (this.flakes) this.fall(time);
    this.pond.position.y = -G.water;
    this.bed.position.y = -G.water - 640;
    const holes = world.dirty.splice(0);
    if (holes.length) {
      this.terrain.refresh(holes);
      this.scenery?.refresh();
      const solid = (x, y) => world.mask[Math.round(y) * W + Math.round(x)];
      const near = (x, y, pad) => holes.some(
        ([hx, hy, hw, hh]) => x > hx - pad && x < hx + hw + pad
          && y > hy - pad && y < hy + hh + pad,
      );
      this.grassSpots.forEach(([x, y], i) => {
        if (near(x, y, 3) && !solid(x, y + 1)) this.grass.setMatrixAt(i, HIDDEN);
      });
      this.grass.instanceMatrix.needsUpdate = true;
      this.stoneSpots.forEach(([x, y, r], i) => {
        const gone = near(x, y, r + 1) && !(solid(x - r, y) && solid(x + r, y)
          && solid(x, y - r) && solid(x, y + r));
        if (gone) this.stones.setMatrixAt(i, HIDDEN);
      });
      this.stones.instanceMatrix.needsUpdate = true;
      for (const { mesh, spots, r } of this.extras) {
        spots.forEach(([x, y], i) => {
          const kept = r ? solid(x - r, y) && solid(x + r, y) : solid(x, y + 1);
          if (near(x, y, r + 1) && !kept) mesh.setMatrixAt(i, HIDDEN);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (holes.length || this.laid !== world.planks.length) {
      this.laid = world.planks.length;
      const tint = new THREE.Color();
      let n = 0;
      for (const [x, y, w, h] of world.planks.slice(-MAX_BOARDS)) {
        const mid = world.mask[(y + 1) * W + Math.round(x + w / 2)];
        if (mid !== PLANK && mid !== SOIL) continue;
        this.boards.setMatrixAt(n, new THREE.Matrix4().compose(
          new THREE.Vector3(x + w / 2, -y - h / 2, -2),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.sin(x) * 0.05, 0)),
          new THREE.Vector3(w + 1, h, 32 + Math.sin(x * 3) * 3),
        ));
        this.boards.setColorAt(n, tint.setHSL(0.09, 0.5, 0.5 + Math.sin(x * 1.7) * 0.07));
        n += 1;
      }
      this.boards.count = n;
      this.boards.instanceMatrix.needsUpdate = true;
      if (n) this.boards.instanceColor.needsUpdate = true;
    }
  }

  syncBits() {
    const tint = new THREE.Color();
    const m = new THREE.Matrix4();
    let n = 0;
    for (const f of G.fx) {
      if (f.type !== 'bit' || n >= MAX_BITS) continue;
      // Each fragment keeps its own depth, drawn once.
      f.z ??= FRONT - 14 + Math.random() * 26;
      const size = f.size * 0.55 * Math.min(1, (f.life / f.max) * 2);
      m.makeRotationX(f.life * 0.2).scale(new THREE.Vector3(size, size, size));
      m.setPosition(f.x, -f.y, f.z);
      this.bits.setMatrixAt(n, m);
      this.bits.setColorAt(n, tint.setStyle(f.color));
      n += 1;
    }
    this.bits.count = n;
    this.bits.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  render(cam, time, gap) {
    this.place(cam);
    this.syncWorld(time);
    if (G.evac) this.syncSprouts(time);
    else this.syncBattle(time);
    this.syncBits();
    this.syncBlasts();
    this.wind.value = time;
    this.ripples.offset.set(time * 0.012, time * 0.02);
    this.garden.clouds.position.x = Math.sin(time / 50) * 160;
    if (this.effects) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    this.adapt(gap);
  }

  // Lighter rendering when the device cannot keep up.
  adapt(gap) {
    this.slow = this.slow * 0.97 + gap * 0.03;
    this.frames = (this.frames || 0) + 1;
    if (this.frames < 90 || this.slow < 30) return;
    this.frames = 0;
    if (this.ratio > 1.25) this.ratio = Math.max(1.25, this.ratio - 0.4);
    else if (this.effects) this.effects = false;
    else return;
    this.resize();
  }
}
