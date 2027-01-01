// Models of the artillery modes: weapons, crates, bags, aphids and effects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ball, leaf, paint, sproutParts,
} from './models3d.js';
import { drawWeapon } from './render.js';

const rod = (r0, r1, h, color, sides = 10) => paint(
  new THREE.CylinderGeometry(r0, r1, h, sides), color,
);

// Every weapon points to the right, about 24 units long, like its 2D drawing.
const MAKE = {
  pois() {
    const parts = [
      ball(1, '#3f8f2f', 0, 0, 0, 15, 5.6, 4.6),
      ball(1, '#7fce4a', 0, 0.8, 1.4, 13, 4, 4),
      paint(new THREE.ConeGeometry(4, 8, 5).rotateZ(-Math.PI / 2)
        .translate(-16, 0, 0), '#2c6b25'),
    ];
    for (const x of [-6, 0, 6]) parts.push(ball(3.3, '#c8f27c', x, 0.6, 4));
    return parts;
  },
  grenade() {
    const parts = [ball(10, '#d92f45', 0, 0, 0)];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      parts.push(paint(new THREE.ConeGeometry(2, 6, 6).rotateX(0.35).rotateY(a)
        .translate(Math.sin(a) * 2.6, 11.5, Math.cos(a) * 2.6), '#b51f35'));
    }
    parts.push(ball(4, '#ffd9c9', -1, 1, 7.4, 1.2, 1, 0.8));
    for (const [x, y] of [[-3, 1], [0, 3], [2, 0], [-1, -1.6]]) {
      parts.push(ball(1.5, '#a3122b', x, y, 10));
    }
    return parts;
  },
  mais() {
    const parts = [paint(
      new THREE.CapsuleGeometry(5, 15, 6, 14).rotateZ(Math.PI / 2)
        .translate(5, 0, 0), '#ef9f12',
    )];
    for (let i = 0; i < 7; i += 1) {
      for (let k = 0; k < 9; k += 1) {
        const a = (k / 9) * Math.PI * 2 + i * 0.2;
        parts.push(paint(new THREE.IcosahedronGeometry(1.5, 1).translate(
          -3 + i * 2.7, Math.cos(a) * 4.9, Math.sin(a) * 4.9,
        ), '#ffd02e'));
      }
    }
    for (let k = 0; k < 4; k += 1) {
      parts.push(paint(leaf(17, 4.5, 0.5).rotateZ(-Math.PI / 2)
        .rotateX(k * 1.57).translate(-14, 0, 0), k % 2 ? '#4c9a3a' : '#6fbd4a'));
    }
    return parts;
  },
  poireau() {
    const parts = [
      rod(3.4, 3.4, 20, '#f5f8ea', 14).rotateZ(Math.PI / 2).translate(-7, 0, 0),
      rod(3.5, 3.4, 8, '#b9dd8b', 14).rotateZ(-Math.PI / 2).translate(6, 0, 0),
    ];
    for (let k = 0; k < 5; k += 1) {
      parts.push(paint(leaf(15, 2.8, 0.7).rotateZ(-Math.PI / 2)
        .rotateX(k * 1.26).translate(9, 0, 0), k % 2 ? '#3c8a3a' : '#56a548'));
    }
    return parts;
  },
  pasteque() {
    const g = new THREE.SphereGeometry(12.5, 36, 20).scale(1, 0.88, 1).toNonIndexed();
    const painted = paint(g, '#2f8a3c');
    const { position, color } = painted.attributes;
    const dark = new THREE.Color('#14552a');
    for (let i = 0; i < position.count; i += 1) {
      const a = Math.atan2(position.getZ(i), position.getX(i));
      if (Math.sin(a * 9 + Math.sin(position.getY(i)) * 0.5) > 0.25) {
        dark.toArray(color.array, i * 3);
      }
    }
    return [painted, rod(0.8, 1, 4, '#6b4a2b').translate(0, 12, 0)];
  },
  pepin: () => [ball(1, '#2a1a22', 0, 0, 0, 7, 4, 3), ball(1.2, '#ffffff', -2, 1.5, 2.6)],
  citrouille() {
    const parts = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      parts.push(ball(
        1, k % 2 ? '#e0701a' : '#f58a28',
        Math.cos(a) * 6.4, 0, Math.sin(a) * 6.4, 6.6, 10, 6.6,
      ));
    }
    parts.push(rod(1.2, 2, 7, '#3f7d32').translate(0, 12, 0));
    for (const s of [-1, 1]) {
      parts.push(paint(new THREE.ConeGeometry(2.8, 4.6, 3).scale(1, 1, 0.5)
        .translate(s * 4.6, 2.6, 12.4), '#ffe45c'));
    }
    parts.push(paint(new THREE.TorusGeometry(5, 1.2, 8, 16, Math.PI)
      .rotateZ(Math.PI).translate(0, -1, 12.2), '#ffe45c'));
    return parts;
  },
  noix() {
    return [
      ball(1, '#b27a43', 0, 0, 0, 11, 12, 10.5),
      paint(new THREE.TorusGeometry(11, 1.1, 8, 30).rotateY(Math.PI / 2)
        .scale(1, 1.07, 0.96), '#7b4c23'),
      paint(new THREE.TorusGeometry(10.4, 0.6, 6, 30).rotateY(Math.PI / 3)
        .scale(1, 1.08, 1), '#94602f'),
      paint(new THREE.TorusGeometry(10.4, 0.6, 6, 30).rotateY(-Math.PI / 3)
        .scale(1, 1.08, 1), '#94602f'),
    ];
  },
  truelle: () => [sproutParts().tools.trowel.clone()
    .rotateZ(Math.PI / 2).scale(1.7, 1.7, 1.7)],
  pissenlit: () => [sproutParts().tools.dandelion.clone().translate(0, -16, 0)],
  bouture() {
    const parts = [
      rod(9, 6, 11, '#c9603a', 20).translate(0, -8, 0),
      rod(10, 10, 4, '#e88254', 20).translate(0, -3, 0),
      rod(1, 1.2, 11, '#3f8f2f').translate(0, 3, 0),
    ];
    for (let k = 0; k < 4; k += 1) {
      parts.push(paint(leaf(14, 4, 0.9).rotateY(k * 1.57 + 0.8)
        .translate(0, 3 + k, 0), k % 2 ? '#7fce4a' : '#4fa83a'));
    }
    return parts;
  },
};

const merge = (parts) => mergeGeometries(
  parts.map((g) => (g.index ? g.toNonIndexed() : g)),
);
const cache = {};
export function weaponGeometry(id) {
  cache[id] = cache[id] || merge(MAKE[id]());
  return cache[id];
}

let clay = null;
const surface = () => {
  clay = clay || new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.5, side: THREE.DoubleSide,
  });
  return clay;
};

export function weaponMesh(id) {
  const mesh = new THREE.Mesh(weaponGeometry(id), surface());
  mesh.castShadow = true;
  return mesh;
}

function built(key, make) {
  cache[key] = cache[key] || merge(make());
  const mesh = new THREE.Mesh(cache[key], surface());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Explosive fertiliser bag: glows once its fuse is lit.
export function bag() {
  const group = new THREE.Group();
  group.add(built('bag', () => [
    ball(1, '#f1e3bd', 0, 0, 0, 14, 12, 9.5),
    ball(1, '#e2cf9f', 0, 11, 0, 7, 4, 4.5),
    rod(3.4, 3.4, 2, '#b88a4a').translate(0, 10, 0),
    paint(new THREE.CylinderGeometry(7.4, 7.4, 1.4, 3).rotateX(-Math.PI / 2)
      .translate(0, -1.4, 9.3), '#e8274b'),
    paint(new THREE.BoxGeometry(1.5, 4.4, 1).translate(0, 0.6, 10.2), '#ffffff'),
    paint(new THREE.BoxGeometry(1.5, 1.5, 1).translate(0, -3.2, 10.2), '#ffffff'),
  ]));
  return { root: group };
}

export function bug() {
  const group = new THREE.Group();
  group.add(built('bug', () => {
    const parts = [
      ball(1, '#9bd332', -1, 0, 0, 11, 8.6, 8),
      ball(1, '#aee04a', 7, 2, 0, 6.4, 6, 6),
    ];
    for (const s of [-1, 1]) {
      parts.push(ball(2.5, '#ffffff', 10.4, 4.6, s * 3.2));
      parts.push(ball(1.2, '#1c1230', 12.4, 4.6, s * 3.2));
      parts.push(rod(0.5, 0.5, 11, '#3c6b1c', 6).rotateZ(-0.5)
        .rotateX(s * 0.4).translate(10, 11, s * 4));
      for (const x of [-6, 0, 6]) {
        parts.push(rod(0.7, 0.5, 8, '#3c6b1c', 6).rotateX(s * 0.5)
          .translate(x, -6, s * 6));
      }
    }
    return parts;
  }));
  return { root: group };
}

const plates = {};
function plate(gift) {
  if (plates[gift]) return plates[gift];
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff8e6';
  c.beginPath();
  c.arc(64, 64, 60, 0, 7);
  c.fill();
  if (gift === 'soin') {
    c.fillStyle = '#2f9e44';
    c.fillRect(52, 22, 24, 84);
    c.fillRect(22, 52, 84, 24);
  } else {
    c.translate(64, 64);
    c.scale(2.6, 2.6);
    drawWeapon(c, gift);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  plates[gift] = new THREE.MeshStandardMaterial({ map, transparent: true });
  return plates[gift];
}

export function crate(gift) {
  const root = new THREE.Group();
  root.add(built('crate', () => {
    const parts = [paint(new THREE.BoxGeometry(23, 22, 20), '#b98848')];
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        parts.push(paint(new THREE.BoxGeometry(4, 24, 4)
          .translate(s * 11, 0, t * 9), '#8a5f30'));
      }
      parts.push(paint(new THREE.BoxGeometry(26, 4, 4)
        .translate(0, s * 10, 9), '#9c6d38'));
    }
    return parts;
  }));
  const front = new THREE.Mesh(new THREE.CircleGeometry(8, 28), plate(gift));
  front.position.z = 11.6;
  const chute = built('chute', () => {
    const dome = paint(new THREE.SphereGeometry(
      28, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2,
    ).scale(1, 1.1, 1).translate(0, 40, 0), '#ffffff');
    const { position, color } = dome.attributes;
    const red = new THREE.Color('#e8274b');
    for (let i = 0; i < position.count; i += 1) {
      const a = Math.atan2(position.getZ(i), position.getX(i));
      if (Math.sin(a * 4) > 0) red.toArray(color.array, i * 3);
    }
    const parts = [dome];
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      const g = new THREE.CylinderGeometry(0.4, 0.4, 41, 4).translate(0, 20, 0)
        .rotateZ(-0.72).rotateY(a).translate(0, 10, 0);
      parts.push(paint(g, '#f4efe2'));
    }
    return parts;
  });
  root.add(front, chute);
  return { root, chute };
}

function halo() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  const glow = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,240,160,.9)');
  glow.addColorStop(1, 'rgba(255,220,90,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, 128, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), depthWrite: false,
  }));
  sprite.scale.setScalar(80);
  sprite.position.z = -8;
  return sprite;
}

export function goldSeed() {
  const points = [[0, -16], [5, -13], [9, -6], [10, 0], [7.5, 7], [3, 13], [0, 17]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const seed = new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve(points).getPoints(20), 28),
    new THREE.MeshStandardMaterial({
      color: '#ffb81f', metalness: 0.7, roughness: 0.2, side: THREE.DoubleSide,
      emissive: '#b86a00', emissiveIntensity: 0.5,
    }),
  );
  seed.castShadow = true;
  const root = new THREE.Group();
  root.add(halo(), seed);
  return { root, seed };
}

export function crown() {
  const gold = new THREE.MeshStandardMaterial({
    color: '#ffc21a', metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide,
  });
  const parts = [new THREE.CylinderGeometry(5.6, 5, 3.4, 20, 1, true)];
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2;
    parts.push(new THREE.ConeGeometry(1.6, 4.4, 8)
      .translate(Math.sin(a) * 5.3, 3.4, Math.cos(a) * 5.3));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), gold);
  mesh.castShadow = true;
  return mesh;
}
