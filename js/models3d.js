// Every model is built by code: vegetables, greenhouse, pot, bricks, garden.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const paint = (geometry, color) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const list = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  g.deleteAttribute('uv');
  return g;
};
export const ball = (r, color, x, y, z, sx = 1, sy = 1, sz = 1) => paint(
  new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z), color,
);

// Turned profiles: a pink radish with a white tip, or a squat white turnip
// with a violet top.
const SHAPES = [
  {
    top: '#f02552', tip: '#fff1ee', from: 3, to: 6, brow: '#8f0f2c', foot: '#b3173a',
    line: [
      [0, 0], [1.2, 0.3], [3.6, 1.6], [6.3, 4.6], [7.9, 8.4], [8, 11.6],
      [6.7, 14.6], [4, 16.6], [1.4, 17.2], [0, 17.2],
    ],
  },
  {
    top: '#8d4cc4', tip: '#fbf4ee', from: 7.4, to: 9.6, brow: '#4f2a78',
    foot: '#4f2a78',
    line: [
      [0, 0], [1.4, 0.3], [5, 1.8], [8, 5], [8.9, 8.6], [8.5, 12],
      [6.9, 14.8], [4, 16.6], [1.4, 17.2], [0, 17.2],
    ],
  },
];

function bulb(shape) {
  const profile = shape.line.map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(profile).getPoints(28);
  for (const p of curve) p.x = Math.max(0, p.x);
  const g = new THREE.LatheGeometry(curve, 28).toNonIndexed();
  const { position } = g.attributes;
  const top = new THREE.Color(shape.top);
  const tip = new THREE.Color(shape.tip);
  const c = new THREE.Color();
  const list = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const wave = Math.sin(Math.atan2(position.getZ(i), position.getX(i)) * 5) * 0.5;
    const t = THREE.MathUtils.smoothstep(position.getY(i) + wave, shape.from, shape.to);
    c.copy(tip).lerp(top, t).toArray(list, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  g.deleteAttribute('uv');
  return g;
}

export function leaf(length, width, bend) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 10);
  const { position } = g.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getX(i) * 2;
    const t = position.getY(i) + 0.5;
    const half = width * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.8
      * (1 + 0.14 * Math.sin(t * 24));
    position.setXYZ(
      i, u * half, t * length * Math.cos(bend * t),
      t * length * Math.sin(bend * t) + Math.abs(u) * width * 0.35,
    );
  }
  g.computeVertexNormals();
  return g;
}

// Body of a vegetable, face included: 0 for radishes, 1 for turnips.
function bodyGeometry(team) {
  const shape = SHAPES[team];
  const face = [
    ball(2.9, '#ffffff', -2.9, 10.6, 6.2, 1, 1.25, 0.7),
    ball(2.9, '#ffffff', 2.9, 10.6, 6.2, 1, 1.25, 0.7),
    ball(1.45, '#1c1230', -2.5, 10.4, 8, 1, 1.25, 0.6),
    ball(1.45, '#1c1230', 3.3, 10.4, 8, 1, 1.25, 0.6),
    ball(0.45, '#ffffff', -2, 11.3, 8.8),
    ball(0.45, '#ffffff', 3.8, 11.3, 8.8),
    ball(1, shape.brow, 0.2, 6.7, 7.1, 1.7, 0.55, 0.5),
  ];
  for (const s of [-1, 1]) {
    const brow = new THREE.CapsuleGeometry(0.5, 2.8, 4, 8)
      .rotateZ(Math.PI / 2 + s * 0.28).translate(s * 3, 14.6, 6.1);
    face.push(paint(brow, shape.brow));
  }
  return mergeGeometries([bulb(shape), ...face]);
}

const shared = {};
export function sproutParts() {
  if (shared.bodies) return shared;
  shared.bodies = [bodyGeometry(0), bodyGeometry(1)];
  const tones = ['#4da836', '#3c9230', '#63bd45', '#358329', '#56b03c'];
  shared.leaves = mergeGeometries(tones.map((tone, i) => {
    const g = leaf(i === 2 ? 15 : 12, 3, i === 2 ? 0.25 : 0.95);
    return paint(g.rotateY((i / 5) * Math.PI * 2 + 0.3), tone);
  }));
  shared.feet = SHAPES.map(
    ({ foot }) => ball(2.3, foot, 0, 1, 1, 1, 0.62, 1.5),
  );
  shared.skin = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.38, clearcoat: 0.55,
    clearcoatRoughness: 0.35,
  });
  shared.green = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.6, side: THREE.DoubleSide,
  });
  shared.tools = tools();
  return shared;
}

function tools() {
  const trowel = mergeGeometries([
    paint(new THREE.CapsuleGeometry(1.1, 5, 4, 10).translate(0, 4, 0), '#e8274b'),
    paint(new THREE.CylinderGeometry(0.5, 0.5, 3, 8).translate(0, -0.6, 0), '#8496a5'),
    paint(new THREE.ConeGeometry(3, 8, 4).scale(1, 1, 0.25).rotateX(Math.PI)
      .translate(0, -5.6, 0), '#c5d3dd'),
  ]);
  const sign = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.7, 0.7, 15, 8).translate(0, 6, 0), '#c99a5b'),
    paint(new THREE.CylinderGeometry(6.4, 6.4, 1.2, 28).rotateX(Math.PI / 2)
      .translate(0, 15, 0), '#ffffff'),
    paint(new THREE.CylinderGeometry(5.6, 5.6, 1.5, 28).rotateX(Math.PI / 2)
      .translate(0, 15, 0), '#e8274b'),
    paint(new THREE.BoxGeometry(7.4, 2.2, 1.9).translate(0, 15, 0), '#ffffff'),
  ]);
  const board = paint(new THREE.BoxGeometry(11, 1.6, 4), '#d9a75f');
  return { trowel, sign, board, dandelion: dandelion() };
}

export function makeSprout(team = 0) {
  const p = sproutParts();
  const root = new THREE.Group();
  const turn = new THREE.Group();
  const body = new THREE.Mesh(p.bodies[team], p.skin);
  const leaves = new THREE.Mesh(p.leaves, p.green);
  const feet = [-1, 1].map((s) => {
    const foot = new THREE.Mesh(p.feet[team], p.skin);
    foot.position.x = s * 3;
    turn.add(foot);
    return foot;
  });
  body.position.y = 1.4;
  leaves.position.y = 17.6;
  const tool = new THREE.Mesh(p.tools.trowel, p.skin);
  tool.position.set(6.4, 7, 6.4);
  turn.add(body, leaves, tool);
  root.add(turn);
  root.traverse((o) => {
    o.castShadow = true;
  });
  body.receiveShadow = true;
  const glider = new THREE.Mesh(p.tools.dandelion, p.green);
  glider.position.y = 22;
  glider.castShadow = true;
  // Small beads recall the jobs kept in reserve.
  const beads = [['drill', '#ffd23f'], ['glide', '#ffffff'], ['climb', '#5cb83f']]
    .map(([perk, color]) => {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(2, 12, 8), new THREE.MeshBasicMaterial({ color }),
      );
      root.add(bead);
      return [perk, bead];
    });
  root.add(glider);
  return {
    root, turn, body, leaves, feet, tool, glider, beads, angle: 0,
  };
}

export function greenhouse() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
  const bars = [];
  const bar = (x0, y0, z0, x1, y1, z1, t = 1.5) => {
    const a = new THREE.Vector3(x0, y0, z0);
    const b = new THREE.Vector3(x1, y1, z1);
    const g = new THREE.CylinderGeometry(t, t, a.distanceTo(b) + t, 6);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize(),
    );
    bars.push(g.applyQuaternion(q).translate(
      (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
    ));
  };
  const front = 9;
  const back = -58;
  for (const z of [front, (front + back) / 2, back]) {
    for (const s of [-1, 1]) {
      bar(s * 29, 0, z, s * 29, 38, z);
      bar(s * 29, 38, z, 0, 62, z);
    }
  }
  for (const [x, y] of [[-29, 38], [29, 38], [0, 62], [-29, 1], [29, 1]]) {
    bar(x, y, front, x, y, back);
  }
  bar(-29, 38, front, 29, 38, front);
  bar(-13, 0, front, -13, 30, front);
  bar(13, 0, front, 13, 30, front);
  bar(-13, 30, front, 13, 30, front);
  bar(0, 30, front, 0, 62, front, 1);
  const frame = new THREE.Mesh(mergeGeometries(bars), white);
  frame.castShadow = true;
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#e9fbff', transparent: true, opacity: 0.2, roughness: 0.05,
    metalness: 0, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false,
  });
  const shell = new THREE.Shape([
    [-29, 0], [-29, 38], [0, 62], [29, 38], [29, 0],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  const box = new THREE.ExtrudeGeometry(shell, {
    depth: front - back, bevelEnabled: false,
  });
  const panes = new THREE.Mesh(box.translate(0, 0, back), glass);
  panes.renderOrder = 3;
  const plants = [];
  for (let i = 0; i < 9; i += 1) {
    const pot = [((i % 3) - 1) * 17, 0, -22 - Math.floor(i / 3) * 13];
    plants.push(paint(new THREE.CylinderGeometry(4, 3, 7, 12)
      .translate(pot[0], 3.5, pot[2]), '#d2693c'));
    for (let k = 0; k < 4; k += 1) {
      const g = leaf(13 + (i % 3) * 3, 2.6, 0.7).rotateY(k * 1.57 + i);
      plants.push(paint(g.translate(pot[0], 6, pot[2]), k % 2 ? '#4da836' : '#63bd45'));
    }
  }
  const green = new THREE.Mesh(mergeGeometries(plants), sproutParts().green);
  const lamp = new THREE.PointLight('#ffd27a', 2600, 150, 2);
  lamp.position.set(0, 34, -16);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.4) }),
  );
  glow.position.copy(lamp.position).setY(44);
  group.add(frame, panes, green, lamp, glow);
  return group;
}

export function hatchPot() {
  const points = [
    [0, 32], [14, 32], [15, 31], [22, 2], [27, 2], [28, 1], [28, -9], [27, -10],
    [23.5, -10], [22.5, -4], [20, 0], [13, 28], [0, 28],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const pot = new THREE.Mesh(
    new THREE.LatheGeometry(points, 40),
    new THREE.MeshStandardMaterial({
      color: '#d2693c', roughness: 0.75, side: THREE.DoubleSide,
    }),
  );
  pot.castShadow = true;
  pot.receiveShadow = true;
  const group = new THREE.Group();
  const ropes = [-1, 1].map((s) => new THREE.CylinderGeometry(0.7, 0.7, 260, 6)
    .translate(s * 9, 160, 0));
  group.add(pot, new THREE.Mesh(
    mergeGeometries(ropes),
    new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 1 }),
  ));
  return group;
}

// Real bricks, laid over the indestructible boxes of the map. The mask has
// the last word: later map operations may have cut through a wall.
export function bricks(map, isRock, front, back) {
  const list = [];
  for (const [kind, x, y, w, h] of map) {
    if (kind !== 'rock') continue;
    const rows = Math.max(1, Math.round(h / 13));
    const rh = h / rows;
    for (let r = 0; r < rows; r += 1) {
      const cols = Math.max(1, Math.round(w / 24));
      const cw = w / cols;
      const shift = cols > 1 && r % 2 ? cw / 2 : 0;
      for (let c = shift ? -1 : 0; c < cols; c += 1) {
        const left = Math.max(x, x + c * cw + shift);
        const right = Math.min(x + w, x + (c + 1) * cw + shift);
        const mid = y + (r + 0.5) * rh;
        let from = -1;
        for (let px = Math.ceil(left); px <= Math.ceil(right); px += 1) {
          const on = px < right && isRock(px, mid);
          if (on && from < 0) from = px;
          if (!on && from >= 0) {
            if (px - from > 2) list.push([(from + px) / 2, mid, px - from, rh]);
            from = -1;
          }
        }
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(1, 1, 1, 2, 0.09),
    new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    Math.max(1, list.length),
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tint = new THREE.Color();
  const deep = front - back;
  list.forEach(([x, y, w, h], i) => {
    const jut = Math.random() * 3;
    m.compose(
      new THREE.Vector3(x, -y, (front + back) / 2 + jut),
      q, new THREE.Vector3(w - 0.8, h - 0.8, deep),
    );
    mesh.setMatrixAt(i, m);
    tint.setHSL(0.6, 0.12, 0.27 + Math.random() * 0.13);
    mesh.setColorAt(i, tint);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Nettles: toothed leaves around a stem, with pale tips.
export function nettles(patches, back) {
  const parts = [paint(
    new THREE.CylinderGeometry(0.5, 0.8, 24, 5).translate(0, 12, 0), '#1d4a22',
  )];
  for (let k = 0; k < 6; k += 1) {
    for (const s of [0, Math.PI]) {
      const g = leaf(10 - k, 2.4, 0.9).rotateY(s + k * 1.3);
      parts.push(paint(g.translate(0, 4 + k * 3.4, 0), k % 2 ? '#2c7434' : '#3f9440'));
    }
  }
  parts.push(ball(1.3, '#d9f08a', 0, 24.5, 0));
  const spots = [];
  for (const [x, y, w] of patches) {
    for (let px = 2; px < w; px += 6) {
      for (let z = 12; z > back; z -= 15) {
        spots.push([x + px + Math.random() * 2, y, z + Math.random() * 6]);
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    mergeGeometries(parts), sproutParts().green, Math.max(1, spots.length),
  );
  mesh.count = spots.length;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  spots.forEach(([x, y, z], i) => {
    const s = 0.75 + Math.random() * 0.45;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6);
    m.compose(new THREE.Vector3(x, -y - 1, z), q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  return mesh;
}

export function bell(hung) {
  const points = [
    [0, 15], [3, 15], [6, 13], [7, 8], [8, 3], [12, -1], [12, -2.4], [9.6, -1.6],
    [6.6, 2], [5.6, 8], [0, 12],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const gold = new THREE.MeshStandardMaterial({
    color: '#ffb81f', roughness: 0.25, metalness: 0.75, side: THREE.DoubleSide,
    emissive: '#a05a00', emissiveIntensity: 0.35,
  });
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5f30', roughness: 0.8 });
  const swing = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.LatheGeometry(points, 28), gold);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), wood);
  clapper.position.y = -2;
  swing.add(dome, clapper);
  swing.children.forEach((o) => {
    o.position.y -= 15;
  });
  swing.position.y = 16;
  const post = hung
    ? [new THREE.CylinderGeometry(0.9, 0.9, 16, 8).translate(0, 23, 0)]
    : [
      new THREE.CylinderGeometry(1.3, 1.3, 36, 8).translate(0, 4, -16),
      new THREE.CylinderGeometry(1.1, 1.1, 20, 8).rotateX(Math.PI / 2)
        .translate(0, 20, -8),
    ];
  const stand = new THREE.Mesh(mergeGeometries(post), wood);
  const group = new THREE.Group();
  group.add(swing, stand);
  group.traverse((o) => {
    o.castShadow = true;
  });
  return { group, swing, gold };
}

// Sliding gate. It sinks back into the wall above when it opens.
export function gate(w, h, deep) {
  const planks = 3;
  const parts = Array.from({ length: planks }, (_, i) => paint(
    new RoundedBoxGeometry(w / planks - 0.6, h, deep, 2, 1)
      .translate((i - 1) * (w / planks), 0, 0), i % 2 ? '#a8763a' : '#b5813f',
  ));
  for (const y of [-0.3, 0.3]) {
    parts.push(paint(new THREE.BoxGeometry(w + 1.5, 5, deep + 2)
      .translate(0, y * h, 0), '#4b5560'));
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Dandelion clock used as a parachute.
function dandelion() {
  const parts = [
    paint(new THREE.CylinderGeometry(0.5, 0.5, 20, 6).translate(0, 10, 0), '#4c9a3a'),
    ball(2.2, '#a8763e', 0, 21, 0),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 46; i += 1) {
    const y = 1 - (i / 45) * 2;
    const r = Math.sqrt(1 - y * y);
    const way = new THREE.Vector3(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r);
    const q = new THREE.Quaternion().setFromUnitVectors(up, way);
    parts.push(paint(new THREE.CylinderGeometry(0.14, 0.14, 9, 3).translate(0, 6, 0)
      .applyQuaternion(q).translate(0, 21, 0), '#ffffff'));
    parts.push(ball(1.1, '#ffffff', way.x * 11, 21 + way.y * 11, way.z * 11));
  }
  return mergeGeometries(parts);
}

// Look of each setting: light, water and what grows along the fence.
export const MOODS = {
  'Plein midi': {
    sun: ['#fff1d6', 3], fill: ['#bfe6ff', 0.6], water: '#1787b8', exposure: 1,
  },
  Aurore: {
    sun: ['#ffd9a0', 2.9], fill: ['#ffc4a8', 0.55], water: '#15808a', exposure: 1,
  },
  'Nuit de lune': {
    sun: ['#a9c4ff', 1.9], fill: ['#6f95d8', 0.8], water: '#163c78', exposure: 1.2,
    night: true,
  },
  Automne: {
    sun: ['#ffdca6', 2.9], fill: ['#ffe2bd', 0.5], water: '#1f7f86', exposure: 1,
  },
  'Gel blanc': {
    sun: ['#fff4e6', 2.3], fill: ['#cfe4ff', 0.6], water: '#2f7fb0',
    exposure: 0.95, winter: true,
  },
};

function pine() {
  const parts = [paint(
    new THREE.CylinderGeometry(7, 11, 240, 8).translate(0, -260, 0), '#6b4a33',
  )];
  for (let i = 0; i < 5; i += 1) {
    const r = 62 - i * 11;
    const y = -130 + i * 42;
    parts.push(paint(new THREE.ConeGeometry(r, 72, 14).translate(0, y, 0), '#3f7466'));
    parts.push(paint(new THREE.ConeGeometry(r * 0.72, 48, 14)
      .translate(0, y + 15, 0), '#f4faff'));
  }
  return mergeGeometries(parts);
}

// Fence, sunflowers, hills and clouds behind the level.
export function garden(theme, [x0, x1], ground) {
  const group = new THREE.Group();
  const wide = x1 - x0 + 1500;
  const middle = (x0 + x1) / 2;
  const posts = Math.ceil(wide / 46);
  const shape = new THREE.Shape([[-14, 0], [14, 0], [14, 250], [0, 272], [-14, 250]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
  const picket = new THREE.ExtrudeGeometry(shape, {
    depth: 6, bevelSize: 1.5, bevelThickness: 1.5, bevelSegments: 2,
  });
  const mood = MOODS[theme.name];
  const tone = new THREE.Color(theme.fence)
    .lerp(new THREE.Color(theme.hills[1]), 0.5).multiplyScalar(0.82);
  const white = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.9 });
  const fence = new THREE.InstancedMesh(picket, white, posts);
  const m = new THREE.Matrix4();
  for (let i = 0; i < posts; i += 1) {
    m.makeRotationZ((Math.random() - 0.5) * 0.03);
    m.setPosition(middle - wide / 2 + i * 46, -ground - 20, -300);
    fence.setMatrixAt(i, m);
  }
  fence.receiveShadow = true;
  for (const y of [70, 190]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(wide, 14, 6), white);
    rail.position.set(middle, -ground - 20 + y, -306);
    group.add(rail);
  }
  group.add(fence);

  const petal = new THREE.SphereGeometry(1, 10, 8).scale(13, 5.5, 2).translate(24, 0, 0);
  const ring = mergeGeometries(Array.from({ length: 16 }, (_, i) => paint(
    petal.clone().rotateX(0.3).rotateZ((i / 16) * Math.PI* 2),
    i % 2 ? '#ffc21a' : '#f7a912',
  )));
  const head = mergeGeometries([
    ring, ball(17, '#6b3d1e', 0, 0, 1, 1, 1, 0.45),
    paint(new THREE.CylinderGeometry(2.6, 3.6, 460, 8).translate(0, -235, -4), '#3f8a35'),
    ball(20, '#4da03a', 22, -80, 0, 1.1, 0.35, 0.3),
    ball(20, '#57ab42', -22, -120, 0, 1.1, 0.35, 0.3),
  ]);
  const count = Math.ceil(wide / 120);
  const flowers = new THREE.InstancedMesh(
    mood.winter ? pine() : head, sproutParts().green, count,
  );
  const e = new THREE.Euler();
  for (let i = 0; i < count; i += 1) {
    const s = 0.85 + Math.random() * 0.5;
    m.compose(
      new THREE.Vector3(
        middle - wide / 2 + (i + Math.random() * 0.7) * 120,
        -ground + 190 + Math.random() * 110, -225 - Math.random() * 35,
      ),
      new THREE.Quaternion().setFromEuler(
        e.set(0.1, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.2),
      ),
      new THREE.Vector3(s, s, s),
    );
    flowers.setMatrixAt(i, m);
  }
  flowers.castShadow = true;
  group.add(flowers);

  theme.hills.forEach((tone, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: tone, roughness: 1 });
    for (let k = -3; k <= 3; k += 1) {
      const r = 420 + ((k * 7 + i * 5 + 40) % 5) * 60;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), mat);
      hill.scale.set(1.5, 0.62 - i * 0.07, 0.4);
      hill.position.set(
        middle + k * 620 + i * 210, -ground - 90 - i * 30, -1500 + i * 420,
      );
      group.add(hill);
    }
  });

  const puff = new THREE.MeshStandardMaterial({
    color: mood.night ? '#4d6f9c' : '#f1f5f6', emissive: theme.cloud, emissiveIntensity: 0.34, roughness: 1,
  });
  const clouds = new THREE.Group();
  for (let i = 0; i < 14; i += 1) {
    // Large puffs on a flat base, dressed with many small ones.
    const lumps = Array.from({ length: 26 }, (_, k) => {
      const big = k < 6;
      const along = big ? (k - 2.5) * 40 : (Math.random() - 0.5) * 260;
      const rise = Math.max(0, 1 - (along / 150) ** 2);
      const size = big ? 30 + rise * 34 : 14 + Math.random() * 20;
      return new THREE.SphereGeometry(size, 18, 12).scale(1, 0.82, 0.8).translate(
        along, big ? size * 0.5 : 8 + Math.random() * 62 * rise,
        big ? 0 : (Math.random() - 0.3) * 60,
      );
    });
    const cloud = new THREE.Mesh(mergeGeometries(lumps), puff);
    cloud.position.set(
      middle - 1500 + (i % 7) * 440 + (i > 6 ? 200 : 0),
      -ground + (i > 6 ? 620 : 300) + ((i * 137) % 150), -900 - (i % 3) * 160,
    );
    cloud.scale.setScalar(0.9 + (i % 3) * 0.35);
    clouds.add(cloud);
  }
  group.add(clouds);
  return { group, clouds };
}

// Small plants for the meadow, one unit being one level pixel.
export function bloom(kind) {
  const parts = [paint(
    new THREE.CylinderGeometry(0.4, 0.6, 15, 5).translate(0, 7.5, 0), '#3f8f35',
  )];
  for (const turn of [0.4, 2.6, 4.6]) {
    parts.push(paint(leaf(8, 1.3, 0.8).rotateY(turn), '#57ab42'));
  }
  if (kind === 'daisy') {
    for (let k = 0; k < 9; k += 1) {
      parts.push(ball(1, '#ffffff', 2.9, 0, 0, 2.1, 0.45, 1).rotateY((k / 9) * 6.283)
        .rotateX(0.7).translate(0, 15.4, 0));
    }
    parts.push(ball(1.7, '#ffc21a', 0, 15.9, 0.4, 1, 0.8, 1));
  } else if (kind === 'poppy') {
    for (let k = 0; k < 4; k += 1) {
      parts.push(ball(1, '#f0442e', 2.3, 0.7, 0, 2.8, 1, 2.6).rotateY(k * 1.57)
        .rotateX(0.5).translate(0, 15, 0));
    }
    parts.push(ball(1.2, '#2a1420', 0, 16.4, 0.6));
  } else {
    for (let k = 0; k < 3; k += 1) {
      parts.push(ball(1, k ? '#b06be0' : '#c98bf0', 1, 0, 0, 1.9, 3.4, 1.9)
        .rotateY(k * 2.1).translate(0, 17, 0));
    }
  }
  return mergeGeometries(parts);
}

// Finds from another age, seen in the cut of the soil.
export function relic(kind) {
  if (kind === 'bone') {
    const parts = [paint(new THREE.CapsuleGeometry(2, 17, 4, 10)
      .rotateZ(Math.PI / 2), '#efe2c4')];
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) parts.push(ball(3, '#f6ebd2', s * 10.5, t * 2.3, 0));
    }
    return mergeGeometries(parts);
  }
  const parts = [];
  for (let k = 0; k < 34; k += 1) {
    const a = k * 0.42;
    const far = 1.4 + k * 0.28;
    parts.push(ball(0.9 + k * 0.085, k % 2 ? '#d9b98a' : '#c19a66',
      Math.cos(a) * far, Math.sin(a) * far, 0, 1, 1, 0.8));
  }
  return mergeGeometries(parts);
}
