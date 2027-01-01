// Solid garden scenery: mushrooms, flower pots and signs, turned in full
// volume. Explosions bite into them through a texture of the carved areas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ball, leaf, paint } from './models3d.js';
import { H, W } from './world.js';

const turned = (points, color, sides = 48, smooth = 40) => {
  // Listed from bottom to top, so that the faces look outwards.
  const climb = points[0][1] > points.at(-1)[1] ? points.toReversed() : points;
  const line = new THREE.SplineCurve(climb.map(([x, y]) => new THREE.Vector2(x, y)));
  const path = line.getPoints(smooth);
  for (const p of path) p.x = Math.max(0, p.x);
  return paint(new THREE.LatheGeometry(path, sides), color);
};
const solid = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (parts) => mergeGeometries(parts.map(solid));

// Shades a geometry from one colour to another along its height.
function fade(geometry, low, high, from, to) {
  const { position, color } = geometry.attributes;
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const t = THREE.MathUtils.smoothstep(position.getY(i), from, to);
    c.copy(a).lerp(b, t).toArray(color.array, i * 3);
  }
  return geometry;
}

const CAP = [
  [0, 117], [14, 116], [29, 111.5], [42, 102], [51, 89], [55, 76], [54.5, 70],
  [51, 68.5],
];

// Point of the cap at a given distance from the axis.
function capAt(r) {
  for (let i = 1; i < CAP.length; i += 1) {
    const [x0, y0] = CAP[i - 1];
    const [x1, y1] = CAP[i];
    if (r <= x1) {
      const t = (r - x0) / (x1 - x0);
      return { y: y0 + (y1 - y0) * t, tilt: Math.atan2(y0 - y1, x1 - x0) };
    }
  }
  return { y: 72, tilt: 1.2 };
}

function mushroom(tone, rng) {
  const base = new THREE.Color(tone);
  const dark = base.clone().multiplyScalar(0.8);
  const cap = fade(turned(CAP, tone, 56), dark, base, 70, 104);
  const gills = turned([[51, 68.5], [40, 73], [24, 76], [9, 76]], '#f3dcc0', 96, 12);
  const { position, color } = gills.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const a = Math.atan2(position.getZ(i), position.getX(i));
    const k = Math.sin(a * 48) > 0 ? 1 : 0.72;
    for (let n = 0; n < 3; n += 1) color.array[i * 3 + n] *= k;
  }
  const stem = fade(turned([
    [0, -12], [14, -12], [17.5, -4], [16, 8], [11.5, 24], [9.6, 46], [10, 64],
    [12, 78],
  ], '#fff6e6', 32), '#d9c09a', '#fff6e6', -4, 34);
  const skirt = fade(turned(
    [[10, 60], [15, 57], [20, 51], [21, 48], [19, 49.5], [13, 55], [10, 57]],
    '#fffaf0', 36, 18,
  ), '#e4cfae', '#fffaf0', 47, 58);
  const parts = [cap, gills, stem, skirt];
  // Raised white flakes, laid along the curve of the cap.
  const flakes = [[0, 0, 9]];
  for (const [ring, count, size] of [[24, 6, 7.4], [41, 9, 6], [51, 12, 4.2]]) {
    for (let k = 0; k < count; k += 1) {
      flakes.push([
        ring + (rng() - 0.5) * 6, ((k + rng() * 0.6) / count) * Math.PI * 2,
        size * (0.7 + rng() * 0.5),
      ]);
    }
  }
  for (const [r, a, size] of flakes) {
    const { y, tilt } = capAt(r);
    parts.push(paint(new THREE.IcosahedronGeometry(1, 2)
      .scale(size, size * 0.34, size * (0.8 + rng() * 0.4))
      .rotateZ(-tilt).translate(r, y, 0).rotateY(a), '#fff8ea'));
  }
  return merge(parts);
}

function pot(rng) {
  const clay = fade(turned([
    [0, -10], [24, -10], [25.6, -8], [28.5, 16], [33.6, 54],
  ], '#d2693c', 52), '#a84d2b', '#d8713f', -8, 50);
  const rim = paint(new THREE.LatheGeometry([
    [33, 53], [38.5, 53.5], [40, 56], [40.4, 71], [39, 74], [35.5, 74], [34.6, 72],
    [34.4, 66],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 52), '#e07d4c');
  const band = paint(new THREE.TorusGeometry(31.2, 1.1, 8, 52)
    .rotateX(Math.PI / 2).translate(0, 36, 0), '#b9582f');
  const earth = paint(new THREE.CylinderGeometry(35, 35, 3, 40)
    .translate(0, 71.4, 0), '#5a3524');
  const parts = [clay, rim, band, earth];
  // Seedlings at the back leave room to stand in front.
  for (let k = 0; k < 7; k += 1) {
    const a = Math.PI + (k / 6) * Math.PI;
    const r = 20 + rng() * 9;
    for (let n = 0; n < 3; n += 1) {
      parts.push(paint(leaf(13 + rng() * 9, 3, 0.9).rotateY(n * 2.1 + rng())
        .translate(Math.cos(a) * r, 72, Math.sin(a) * r), n % 2 ? '#4da836' : '#6cc24a'));
    }
  }
  return merge(parts);
}

function sign() {
  const parts = [
    fade(paint(new RoundedBoxGeometry(13, 112, 12, 3, 2).translate(0, 40, -5), '#b98848'),
      '#7d5530', '#c99a5b', -8, 60),
    paint(new RoundedBoxGeometry(74, 37, 9, 4, 3).translate(0, 80, 5), '#8f6537'),
    paint(new RoundedBoxGeometry(67, 30, 4, 3, 2).translate(0, 80, 9.2), '#fbf3dd'),
    ball(8.6, '#e8274b', -18, 77.5, 11.5, 1, 0.95, 0.45),
  ];
  for (const turn of [-0.6, 0, 0.6]) {
    parts.push(paint(leaf(10, 2.4, 0.2).rotateZ(turn).translate(-18, 84, 12.5), '#4c9a3a'));
  }
  for (const [y, w] of [[88, 28], [80, 22], [72, 26]]) {
    parts.push(paint(new RoundedBoxGeometry(w, 3.2, 1.6, 2, 0.7)
      .translate(1 + w / 2, y, 11.6), '#b9a67f'));
  }
  for (const s of [-1, 1]) {
    parts.push(ball(1.6, '#5d6973', s * 30, 91, 11.6), ball(1.6, '#5d6973', s * 30, 69, 11.6));
  }
  return merge(parts);
}

// Same bite for the picture and for the shadow.
function bitten(material, map, flesh) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCarved = { value: map };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec2 vLevel;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 spot = modelMatrix * vec4(transformed, 1.0);
        vLevel = vec2(spot.x / ${W}.0, -spot.y / ${H}.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec2 vLevel;
        uniform sampler2D uCarved;
        void main() {
          float bite = texture2D(uCarved, vLevel).r;
          if (bite > 0.5) discard;`);
    if (flesh) {
      const c = new THREE.Color(flesh);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
          if (!gl_FrontFacing) diffuseColor.rgb = vec3(${c.r}, ${c.g}, ${c.b});
          diffuseColor.rgb *= 1.0 - smoothstep(0.12, 0.45, bite) * 0.65;`,
      );
    }
  };
  return material;
}

export class Scenery {
  constructor(world) {
    this.group = new THREE.Group();
    this.carved = world.carved;
    this.map = new THREE.DataTexture(
      world.carved, W / 2, H / 2, THREE.RedFormat, THREE.UnsignedByteType,
    );
    this.map.minFilter = THREE.LinearFilter;
    this.map.magFilter = THREE.LinearFilter;
    this.map.needsUpdate = true;
    const placed = [];
    world.items.forEach((item, i) => {
      let seed = Math.round(item.x * 7 + i * 131);
      const rng = () => {
        seed = (seed * 16807 + 11) % 2147483647;
        return seed / 2147483647;
      };
      const made = {
        mushroom: () => [mushroom(item.cap, rng), '#f6e3c4', 0.42],
        pot: () => [pot(rng), '#8a3f24', 0.8],
        stake: () => [sign(), '#8a6238', 0.75],
      }[item.type]();
      const [geometry, flesh, roughness] = made;
      const skin = bitten(new THREE.MeshStandardMaterial({
        vertexColors: true, roughness, side: THREE.DoubleSide,
      }), this.map, flesh);
      const mesh = new THREE.Mesh(geometry, skin);
      mesh.customDepthMaterial = bitten(new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide,
      }), this.map);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Neighbours stand one behind the other instead of merging.
      const reach = item.type === 'mushroom' ? 56 : 40;
      let z = item.type === 'stake' ? -2 : -10;
      for (const p of placed) {
        const close = Math.abs(p.x - item.x) < p.reach + reach * item.size;
        if (close && Math.abs(p.y - item.y) < 130) z = Math.min(z, p.z - 62);
      }
      placed.push({
        x: item.x, y: item.y, z, reach: reach * item.size,
      });
      mesh.position.set(item.x, -item.y, Math.max(-118, z));
      mesh.scale.setScalar(item.size);
      mesh.rotation.y = item.type === 'stake' ? 0 : (rng() - 0.5) * 0.8;
      this.group.add(mesh);
    });
  }

  refresh() {
    this.map.needsUpdate = true;
  }
}
