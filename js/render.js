// Canvas drawing: sky, terrain, vegetables, weapons and effects.
import { W, H } from './world.js';
import { G, TEAMS, heading, weaponById } from './game.js';

const TAU = Math.PI * 2;

function disc(c, x, y, rx, ry, fill, turn = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry ?? rx, turn, 0, TAU);
  c.fill();
}

function shape(c, fill, points) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 4) {
    c.quadraticCurveTo(...points.slice(i, i + 4));
  }
  c.fill();
}

/* ---------- Weapons, drawn about 24 units wide ---------- */

const ART = {
  pois(c) {
    shape(c, '#3f8f2f', [-15, 2, -4, -13, 15, -3, 4, 13, -15, 2]);
    shape(c, '#7fce4a', [-12, 1, -3, -9, 12, -3, 3, 7, -12, 1]);
    for (const x of [-6, 0, 6]) {
      disc(c, x, -x * 0.1 - 1, 3.5, 3.5, '#c8f27c');
      disc(c, x - 1, -x * 0.1 - 2, 1.2, 1.2, '#f4ffd8');
    }
    shape(c, '#2c6b25', [-13, 2, -20, -6, -20, -4, -17, 2, -20, 7, -16, 6, -13, 2]);
  },
  grenade(c) {
    shape(c, '#b51f35', [-4, -9, -7, -15, -5, -14, 0, -12, 5, -14, 7, -15, 4, -9]);
    disc(c, 0, 1, 11, 10.5, '#d92f45');
    c.save();
    c.clip();
    disc(c, 7, 5, 10, 11, 'rgba(90,0,30,.3)');
    c.restore();
    shape(c, '#ffd9c9', [-5, -3, 1, -8, 6, -1, 4, 7, -2, 6, -7, 3, -5, -3]);
    for (const [x, y] of [[-2, -2], [2, -1], [0, 3], [4, 2], [-3, 2]]) {
      disc(c, x, y, 1.7, 1.9, '#a3122b');
    }
  },
  mais(c) {
    c.save();
    c.rotate(-0.1);
    shape(c, '#4c9a3a', [-16, 1, -8, -9, 3, -5, 0, 0, 3, 5, -8, 10, -16, 1]);
    shape(c, '#ffc928', [-6, -5, 8, -7, 16, 0, 8, 7, -6, 5, -3, 0, -6, -5]);
    for (let i = 0; i < 9; i += 1) {
      disc(c, -2 + (i % 5) * 3.6, i < 5 ? -2 : 2.2, 1.4, 1.5, '#ef9f12');
    }
    shape(c, '#6fbd4a', [-16, 1, -6, 2, 2, 6, -7, 11, -16, 1]);
    c.restore();
  },
  poireau(c) {
    c.save();
    c.rotate(-0.6);
    c.fillStyle = '#f5f8ea';
    c.beginPath();
    c.roundRect(-17, -3.5, 19, 7, 3);
    c.fill();
    c.fillStyle = '#b9dd8b';
    c.fillRect(-2, -3.5, 7, 7);
    shape(c, '#3c8a3a', [4, -3.5, 12, -6, 18, -9, 15, -2, 18, 0, 15, 2, 17, 8,
      11, 6, 4, 3.5]);
    c.strokeStyle = '#cdbf98';
    c.lineWidth = 1;
    for (const y of [-3, 0, 3]) {
      c.beginPath();
      c.moveTo(-16, y * 0.6);
      c.lineTo(-20, y);
      c.stroke();
    }
    c.restore();
  },
  pasteque(c) {
    disc(c, 0, 0, 13, 11, '#2f8a3c');
    c.save();
    c.clip();
    c.strokeStyle = '#14552a';
    c.lineWidth = 3;
    for (const x of [-9, -3, 3, 9]) {
      c.beginPath();
      c.ellipse(x * 0.3, 0, Math.abs(x) + 1, 13, 0, x < 0 ? 1.6 : -1.6,
        x < 0 ? 4.7 : 1.6);
      c.stroke();
    }
    disc(c, 8, 7, 11, 10, 'rgba(0,30,20,.3)');
    c.restore();
    disc(c, -5, -5, 3, 2, 'rgba(255,255,255,.5)', -0.5);
  },
  pepin(c) {
    shape(c, '#2a1a22', [-7, 0, 0, -6, 7, 0, 0, 6, -7, 0]);
    disc(c, -2, -1, 1.5, 1, '#fff');
  },
  citrouille(c) {
    shape(c, '#3f7d32', [-2, -9, -2, -17, 4, -16, 2, -12, 3, -9]);
    disc(c, -7, 1, 8, 10, '#e0701a');
    disc(c, 7, 1, 8, 10, '#c9590f');
    disc(c, 0, 1, 8, 11, '#f58a28');
    for (const s of [-1, 1]) {
      shape(c, '#ffe45c', [s * 3, -1, s * 6, -6, s * 9, -1, s * 6, 0, s * 3, -1]);
    }
    shape(c, '#ffe45c', [-8, 4, 0, 7, 8, 4, 0, 13, -8, 4]);
  },
  noix(c) {
    disc(c, 0, 0, 11, 12, '#b27a43');
    c.save();
    c.clip();
    disc(c, 8, 5, 10, 13, 'rgba(70,30,10,.35)');
    c.restore();
    c.strokeStyle = '#7b4c23';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -12);
    c.quadraticCurveTo(2, 0, 0, 12);
    c.moveTo(-5, -8);
    c.quadraticCurveTo(-9, 0, -4, 8);
    c.moveTo(5, -8);
    c.quadraticCurveTo(8, 0, 5, 8);
    c.stroke();
  },
  truelle(c) {
    c.save();
    c.rotate(-0.5);
    c.fillStyle = '#e8274b';
    c.beginPath();
    c.roundRect(-18, -3, 13, 6, 3);
    c.fill();
    c.fillStyle = '#8496a5';
    c.fillRect(-6, -1.5, 6, 3);
    shape(c, '#c5d3dd', [-1, -6, 10, -8, 18, 0, 10, 8, -1, 6]);
    shape(c, '#93a6b5', [-1, 0, 10, 0, 18, 0, 10, 8, -1, 6]);
    c.restore();
  },
  pissenlit(c) {
    c.strokeStyle = '#4c9a3a';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 15);
    c.quadraticCurveTo(-3, 6, 0, -3);
    c.stroke();
    disc(c, 0, -4, 11, 11, 'rgba(255,255,255,.55)');
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.3;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * TAU;
      c.beginPath();
      c.moveTo(0, -4);
      c.lineTo(Math.cos(a) * 11, -4 + Math.sin(a) * 11);
      c.stroke();
      disc(c, Math.cos(a) * 11, -4 + Math.sin(a) * 11, 1.6, 1.6, '#fff');
    }
    disc(c, 0, -4, 3, 3, '#a8763e');
  },
  bouture(c) {
    shape(c, '#c9603a', [-9, 3, 0, 3, 9, 3, 8, 9, 6, 14, 0, 14, -6, 14, -8, 9, -9, 3]);
    c.fillStyle = '#e88254';
    c.fillRect(-10, 1, 20, 4);
    c.strokeStyle = '#3f8f2f';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(0, 2);
    c.lineTo(0, -8);
    c.stroke();
    shape(c, '#7fce4a', [0, -5, -14, -6, -11, -15, -1, -14, 0, -5]);
    shape(c, '#4fa83a', [0, -7, 13, -7, 12, -16, 1, -15, 0, -7]);
  },
};

export function drawWeapon(c, id) {
  c.save();
  ART[id](c);
  c.restore();
}

/* ---------- Vegetables ---------- */

export function drawVeg(c, team, o) {
  const {
    face = 1, aim = 0.3, step = 0, squash = 0, t = 0, sad = false, air = false,
    crown = false,
  } = o;
  c.save();
  c.translate(0, 11);
  c.scale((1 + squash * 0.5) * 1.18, (1 - squash * 0.5) * 1.18);
  // Feet
  const swing = Math.sin(step * 2) * 3;
  const foot = team ? '#4f2a78' : '#a3122b';
  disc(c, -4 + swing, -1, 3.6, 2.2, foot);
  disc(c, 4 - swing, -1 - (air ? 2 : 0), 3.6, 2.2, foot);
  c.translate(0, -2);
  // Leaves sway with time and sit behind the bulb.
  const sway = Math.sin(t / 22) * 0.08 - face * (air ? 0.25 : 0);
  for (const [turn, len, tone] of [[-0.6, 15, '#3a8a30'], [0.65, 15, '#2f7a2b'],
    [0.02, 19, '#5cb83f']]) {
    c.save();
    c.translate(0, -18);
    c.rotate(turn + sway);
    shape(c, tone, [0, 3, -7, -len * 0.5, 0, -len, 7, -len * 0.5, 0, 3]);
    c.strokeStyle = 'rgba(230,255,200,.5)';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(0, 1);
    c.lineTo(0, -len * 0.75);
    c.stroke();
    c.restore();
  }
  // Bulb
  c.beginPath();
  c.moveTo(0, -20);
  c.bezierCurveTo(12, -21, 13, -8, 8, -3);
  c.quadraticCurveTo(4, 1, 0, 1);
  c.quadraticCurveTo(-4, 1, -8, -3);
  c.bezierCurveTo(-13, -8, -12, -21, 0, -20);
  c.fillStyle = team ? '#fbf4ee' : '#ee2f55';
  c.fill();
  c.save();
  c.clip();
  if (team) {
    shape(c, '#8d4cc4', [-14, -24, 0, -28, 14, -24, 15, -14, 11, -12,
      0, -8, -11, -12, -15, -14, -14, -24]);
  } else {
    shape(c, '#fff0f0', [-9, -3, 0, -7, 9, -3, 6, 4, 0, 4, -6, 4, -9, -3]);
  }
  disc(c, 10, -6, 7, 14, 'rgba(60,0,60,.18)');
  disc(c, -6, -16, 2.6, 3.6, 'rgba(255,255,255,.5)', 0.5);
  c.restore();
  if (crown) {
    shape(c, '#ffc21a', [-9, -18, -10, -22, -11, -28, -7, -25, -5, -23,
      -3, -27, 0, -30, 3, -27, 5, -23, 7, -25, 11, -28, 10, -22, 9, -18]);
    disc(c, 0, -22, 1.8, undefined, '#e8274b');
  }
  // Eyes follow the aim.
  const px = Math.cos(aim) * face * 1.5;
  const py = -Math.sin(aim) * 1.5;
  const shut = t % 210 < 7;
  for (const s of [-1, 1]) {
    const ex = s * 3.7 + face * 1.8;
    disc(c, ex, -12, 3.5, shut ? 0.8 : 4.3, '#ffffff');
    if (!shut) disc(c, ex + px, -12 + py, 1.8, 2.1, '#1c1230');
    c.strokeStyle = team ? '#4f2a78' : '#8f0f2c';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    const tip = sad ? 1.4 : -1.4;
    c.moveTo(ex - s * 2.6, -17.2 - tip);
    c.lineTo(ex + s * 2.8, -17.2 + tip * 0.6);
    c.stroke();
  }
  c.strokeStyle = '#3a1028';
  c.lineWidth = 1.4;
  c.beginPath();
  if (sad) c.arc(face * 1.8, -3.5, 2.4, Math.PI * 1.15, Math.PI * 1.85);
  else c.arc(face * 1.8, -6.6, 3, 0.25, Math.PI - 0.25);
  c.stroke();
  c.restore();
}

/* ---------- Evacuation ---------- */

const ROLE_ART = {
  pioche(c) {
    c.rotate(Math.PI / 2 + 0.5);
    drawWeapon(c, 'truelle');
  },
  foreur(c) {
    c.rotate(0.5);
    drawWeapon(c, 'truelle');
  },
  planeur(c) {
    drawWeapon(c, 'pissenlit');
  },
  plante(c) {
    c.fillStyle = '#c99a5b';
    c.fillRect(-2, 0, 4, 16);
    disc(c, 0, -3, 12, undefined, '#ffffff');
    disc(c, 0, -3, 10.5, undefined, '#e8274b');
    c.fillStyle = '#ffffff';
    c.fillRect(-7, -5.5, 14, 5);
  },
  pont(c) {
    for (let i = 0; i < 4; i += 1) {
      c.fillStyle = '#d9a75f';
      c.fillRect(-16 + i * 7, 9 - i * 6, 13, 5);
      c.fillStyle = '#8a5f30';
      c.fillRect(-16 + i * 7, 13 - i * 6, 13, 1.5);
    }
  },
  grimpeur(c) {
    c.fillStyle = '#8b98a5';
    c.fillRect(4, -15, 12, 30);
    c.fillStyle = '#b5c0ca';
    c.fillRect(4, -15, 12, 4);
    c.strokeStyle = '#3f8f2f';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(1, 15);
    c.quadraticCurveTo(5, 5, 0, -3);
    c.quadraticCurveTo(-3, -9, 2, -15);
    c.stroke();
    for (const [x, y] of [[-4, 8], [-5, -1], [-5, -10]]) {
      shape(c, '#5cb83f', [x + 6, y + 3, x - 2, y + 6, x - 7, y, x + 1, y - 4,
        x + 6, y + 3]);
    }
  },
};

export function drawRole(c, id) {
  c.save();
  ROLE_ART[id](c);
  c.restore();
}

function drawGreenhouse(c, [x, y]) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(255,246,190,.9)';
  c.beginPath();
  c.moveTo(-28, 0);
  c.lineTo(-28, -36);
  c.lineTo(0, -58);
  c.lineTo(28, -36);
  c.lineTo(28, 0);
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4;
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-28, -36);
  c.lineTo(28, -36);
  c.moveTo(0, -58);
  c.lineTo(0, -36);
  c.stroke();
  c.fillStyle = '#12372a';
  c.beginPath();
  c.roundRect(-12, -29, 24, 29, [12, 12, 0, 0]);
  c.fill();
  const glow = 0.4 + Math.sin(G.clock / 18) * 0.15;
  disc(c, 0, -12, 9, 12, `rgba(255,210,63,${glow})`);
  c.restore();
}

function drawHatch(c, [x, y]) {
  c.save();
  c.translate(x, y - 26);
  c.fillStyle = '#d2693c';
  c.beginPath();
  c.moveTo(-15, -26);
  c.lineTo(15, -26);
  c.lineTo(23, 6);
  c.lineTo(-23, 6);
  c.fill();
  c.fillStyle = '#a94a2b';
  c.beginPath();
  c.moveTo(5, -26);
  c.lineTo(15, -26);
  c.lineTo(23, 6);
  c.lineTo(8, 6);
  c.fill();
  c.fillStyle = '#e88254';
  c.fillRect(-27, 4, 54, 12);
  disc(c, 0, 16, 20, 4, '#3b1c1c');
  c.restore();
}

// Nettles: a dark, toothed clump with pale stings.
function drawWeeds(c, [x, y, w]) {
  const stalks = Math.round(w / 9);
  for (let i = 0; i <= stalks; i += 1) {
    const root = x + (w * i) / stalks;
    const tall = 20 + ((i * 11) % 13);
    const lean = Math.sin(G.clock / 30 + i) * 2;
    c.strokeStyle = '#1d4a22';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(root, y + 2);
    c.quadraticCurveTo(root, y - tall / 2, root + lean, y - tall);
    c.stroke();
    for (let k = 0; k < 3; k += 1) {
      const h = 6 + k * (tall / 3.4);
      const reach = 10 - k * 2;
      for (const s of [-1, 1]) {
        c.fillStyle = (i + k) % 2 ? '#2c7434' : '#3f9440';
        c.beginPath();
        c.moveTo(root, y - h);
        c.lineTo(root + s * reach * 0.5, y - h - 5);
        c.lineTo(root + s * reach, y - h - 6);
        c.lineTo(root + s * reach * 0.6, y - h + 1);
        c.fill();
      }
    }
    disc(c, root + lean, y - tall, 2.2, undefined, '#d9f08a');
  }
}

function drawSprout(c, s) {
  c.save();
  c.translate(s.x, s.y);
  const lean = s.state === 'climb' ? -s.dir * 0.5 : 0;
  c.rotate(lean);
  const falling = s.state === 'fall';
  if (G.evac.frozen) {
    // While time is frozen, circle the sprouts waiting for a job.
    c.strokeStyle = s.next ? '#ffd23f' : 'rgba(255,255,255,.9)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, -11, 19, 0, TAU);
    c.stroke();
  }
  if (s.next) {
    c.save();
    c.translate(0, -44);
    disc(c, 0, 0, 10, undefined, '#ffd23f');
    c.scale(0.5, 0.5);
    drawRole(c, s.next);
    c.restore();
  }
  if (falling && s.glide) {
    c.save();
    c.translate(0, -33);
    drawWeapon(c, 'pissenlit');
    c.restore();
  }
  c.save();
  c.translate(0, -8);
  c.scale(0.72, 0.72);
  drawVeg(c, 0, {
    face: s.dir, aim: s.state === 'pioche' ? -1.2 : 0.1, step: s.step,
    t: G.clock + s.id * 37, air: falling,
  });
  c.restore();
  const tool = { pioche: 'pioche', bore: 'foreur', plante: 'plante', pont: 'pont' };
  const held = tool[s.state];
  if (held) {
    const beat = s.state === 'plante' ? 0 : Math.sin(G.clock / 4) * 2;
    c.translate(s.dir * 9 + beat * s.dir, -7);
    c.scale(0.55 * s.dir, 0.55);
    drawRole(c, held);
  } else {
    // Small badges recall the jobs kept in reserve.
    const kept = ['drill', 'glide', 'climb'].filter((k) => s[k]);
    kept.forEach((k, i) => {
      const color = { drill: '#ffd23f', glide: '#ffffff', climb: '#5cb83f' }[k];
      const x = (i - (kept.length - 1) / 2) * 9;
      disc(c, x, -36, 4, undefined, '#12372a');
      disc(c, x, -36, 2.8, undefined, color);
    });
  }
  c.restore();
}

/* ---------- Scene ---------- */

function drawBack(c, cam, vw, vh) {
  const { theme, back, sunX } = G.world;
  const sky = c.createLinearGradient(0, 0, 0, vh);
  sky.addColorStop(0, theme.sky[0]);
  sky.addColorStop(0.85, theme.sky[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, vw, vh);
  const night = theme.name === 'Nuit de lune';
  if (night) {
    for (let i = 0; i < 60; i += 1) {
      const x = (i * 197.3) % vw;
      const y = (i * 91.7) % (vh * 0.6);
      disc(c, x, y, i % 5 ? 1 : 1.8, undefined, 'rgba(255,255,255,.75)');
    }
  }
  const unit = Math.min(vw, vh);
  const sx = vw * sunX - (cam.x - W / 2) * 0.04;
  const sy = vh * 0.2;
  disc(c, sx, sy, unit * 0.15, undefined, 'rgba(255,255,255,.16)');
  disc(c, sx, sy, unit * 0.11, undefined, 'rgba(255,255,255,.2)');
  disc(c, sx, sy, unit * 0.075, undefined, theme.sun);
  if (night) {
    disc(c, sx - 8, sy + 4, unit * 0.014, undefined, '#cfdcf0');
    disc(c, sx + 9, sy - 8, unit * 0.02, undefined, '#cfdcf0');
  }
  const z = cam.z;
  c.globalAlpha = 0.85;
  for (let i = 0; i < 5; i += 1) {
    const drift = G.clock * (0.06 + i * 0.03) * (G.wind >= 0 ? 1 : -1);
    const span = vw + 400;
    const raw = i * 330 + drift - cam.x * 0.1 * z;
    const x = ((raw % span) + span) % span - 200;
    const y = vh * (0.1 + 0.075 * ((i * 3) % 5));
    const s = 0.7 + (i % 3) * 0.3;
    for (const [dx, dy, r] of [[-38, 6, 20], [-12, -6, 28], [20, 0, 25], [44, 8, 16]]) {
      disc(c, x + dx * s, y + dy * s, r * s, r * 0.72 * s, theme.cloud);
    }
  }
  c.globalAlpha = 1;
  const horizon = (k) => vh * 0.5 + (620 - cam.y) * z * k;
  const roll = (k, base, amp, wide, fill, bumps) => {
    const y0 = horizon(k) + base * z;
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, vh);
    for (let x = 0; x <= vw + 12; x += 12) {
      const wx = x / z + cam.x * k;
      let y = y0 + back.fbm(wx / wide, k * 50) * amp * z;
      if (bumps) y -= Math.abs(Math.sin(wx / 38 + back.noise(wx / 90, 7))) * 34 * z;
      c.lineTo(x, y);
    }
    c.lineTo(vw, vh);
    c.fill();
  };
  roll(0.12, -70, 190, 420, theme.hills[0]);
  roll(0.22, 20, 130, 300, theme.hills[1], true);
  fence(c, cam, horizon(0.36) + 60 * z, vw, theme);
  roll(0.36, 120, 60, 260, theme.hills[2]);
}

// Picket fence, then sunflowers in front of it.
function fence(c, cam, y, vw, theme) {
  const z = cam.z;
  const gap = 46;
  const shift = cam.x * 0.36;
  const first = Math.floor(shift / gap) - 1;
  const last = first + Math.ceil(vw / z / gap) + 3;
  c.fillStyle = theme.fence;
  c.globalAlpha = 0.9;
  c.fillRect(0, y - 84 * z, vw, 10 * z);
  c.fillRect(0, y - 30 * z, vw, 10 * z);
  for (let i = first; i < last; i += 1) {
    const x = (i * gap - shift) * z;
    c.beginPath();
    c.moveTo(x, y + 120 * z);
    c.lineTo(x, y - 112 * z);
    c.lineTo(x + 14 * z, y - 130 * z);
    c.lineTo(x + 28 * z, y - 112 * z);
    c.lineTo(x + 28 * z, y + 120 * z);
    c.fill();
  }
  c.globalAlpha = 1;
  for (let i = first; i < last; i += 1) {
    if (G.world.back.noise(i * 3.7, 90) < 0.35) continue;
    const x = (i * gap - shift + 20) * z;
    const top = y - (120 + 60 * G.world.back.noise(i * 1.3, 40)) * z;
    c.strokeStyle = theme.hills[2];
    c.lineWidth = 6 * z;
    c.beginPath();
    c.moveTo(x, y + 120 * z);
    c.lineTo(x, top);
    c.stroke();
    for (let p = 0; p < 11; p += 1) {
      const a = (p / 11) * TAU;
      disc(c, x + Math.cos(a) * 20 * z, top + Math.sin(a) * 20 * z, 11 * z,
        6 * z, '#f5bd2e', a);
    }
    disc(c, x, top, 15 * z, undefined, '#7a4a2a');
  }
}

function drawWater(c, left, right, front) {
  const { water } = G.world.theme;
  const y = G.water + (front ? 7 : -3);
  const t = G.clock / (front ? 26 : 34);
  c.fillStyle = front ? water[1] : water[0];
  c.globalAlpha = front ? 0.86 : 1;
  c.beginPath();
  c.moveTo(left, H + 1200);
  for (let x = left; x <= right + 16; x += 16) {
    c.lineTo(x, y + Math.sin(x / 42 + t) * 4 + Math.sin(x / 19 - t) * 1.5);
  }
  c.lineTo(right, H + 1200);
  c.fill();
  c.globalAlpha = 1;
  if (!front) return;
  // Fade to solid colour before the terrain bitmap ends.
  const murk = c.createLinearGradient(0, y + 8, 0, H - 4);
  murk.addColorStop(0, `${water[1]}00`);
  murk.addColorStop(1, water[1]);
  c.fillStyle = murk;
  c.fillRect(left, y + 8, right - left, H + 1200);
}

function drawCrate(c, o) {
  c.save();
  c.translate(o.x, o.y);
  if (o.chute) {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.2;
    for (const x of [-22, -8, 8, 22]) {
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(x, -42);
      c.stroke();
    }
    shape(c, '#ffffff', [-28, -40, -24, -72, 0, -72, 24, -72, 28, -40,
      0, -50, -28, -40]);
    shape(c, '#e8274b', [-10, -45, -12, -68, 0, -72, 12, -68, 10, -45,
      0, -48, -10, -45]);
  }
  c.fillStyle = '#c99a5b';
  c.fillRect(-13, -12, 26, 24);
  c.fillStyle = '#a87941';
  c.fillRect(-13, -4, 26, 2);
  c.fillRect(-13, 4, 26, 2);
  c.fillStyle = '#8a5f30';
  c.fillRect(-13, -12, 4, 24);
  c.fillRect(9, -12, 4, 24);
  disc(c, 0, 0, 8, undefined, '#fff8e6');
  if (o.gift === 'soin') {
    c.fillStyle = '#2f9e44';
    c.fillRect(-1.8, -5.5, 3.6, 11);
    c.fillRect(-5.5, -1.8, 11, 3.6);
  } else {
    c.scale(0.45, 0.45);
    drawWeapon(c, o.gift);
  }
  c.restore();
}

// Aphid: the pest to clear in puzzles.
export function drawBug(c, b) {
  c.save();
  c.translate(b.x, b.y + 1);
  const hop = Math.abs(Math.sin(G.clock / 16 + b.x)) * 2;
  c.translate(0, -hop);
  c.strokeStyle = '#3c6b1c';
  c.lineWidth = 1.6;
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(s * 3, -8);
    c.quadraticCurveTo(s * 5, -17, s * 10, -17);
    for (const x of [-5, 1, 7]) {
      c.moveTo(x, 4);
      c.lineTo(x + s * 2, 9 + hop);
    }
  }
  c.stroke();
  disc(c, 0, 0, 11, 9, '#9bd332');
  c.save();
  c.clip();
  disc(c, 6, 6, 11, 8, 'rgba(20,80,10,.3)');
  c.restore();
  disc(c, -4, -4, 3, 2, 'rgba(255,255,255,.55)', -0.5);
  for (const x of [-4, 3]) {
    disc(c, x, -3, 3.4, 3.8, '#ffffff');
    disc(c, x - 0.8, -2.6, 1.6, 1.8, '#1c1230');
  }
  c.strokeStyle = '#2f5a12';
  c.beginPath();
  c.moveTo(-4, 4);
  c.lineTo(3, 3);
  c.stroke();
  c.restore();
}

function drawBell(c, b) {
  c.save();
  c.translate(b.x, b.y - 12);
  c.strokeStyle = '#6b4a2b';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -12);
  c.stroke();
  c.rotate(b.rung ? Math.sin(b.rung / 4) * Math.exp(-b.rung / 40) * 0.7 : 0);
  if (!b.rung) {
    disc(c, 0, 11, 21 + Math.sin(G.clock / 14) * 2, undefined,
      'rgba(255,240,150,.35)');
  }
  disc(c, 0, 23, 3.6, undefined, '#7a4a12');
  shape(c, b.rung ? '#c9b98c' : '#ffc928', [-13, 21, -8, 14, -8, 7, -7, 0, 0, 0,
    7, 0, 8, 7, 8, 14, 13, 21]);
  shape(c, 'rgba(120,60,0,.28)', [2, 21, 4, 10, 2, 0, 7, 0, 8, 7, 8, 14, 13, 21]);
  c.restore();
}

function drawGate(c, g) {
  const lift = (g.open / 60) * g.h;
  if (lift >= g.h) return;
  c.save();
  c.beginPath();
  c.rect(g.x, g.y, g.w, g.h);
  c.clip();
  c.translate(g.x, g.y - lift);
  c.fillStyle = '#8a5f30';
  c.fillRect(0, 0, g.w, g.h);
  c.fillStyle = '#b5813f';
  const plank = g.w / Math.max(2, Math.round(g.w / 14));
  for (let x = 0; x < g.w; x += plank) c.fillRect(x + 1, 0, plank - 2, g.h);
  c.fillStyle = '#4b5560';
  for (const y of [0.15, 0.75]) c.fillRect(0, g.h * y, g.w, 9);
  c.restore();
}

export function drawGoldSeed(c, t) {
  c.save();
  disc(c, 0, 0, 24 + Math.sin(t / 15) * 2, undefined, 'rgba(255,244,170,.35)');
  disc(c, 0, 0, 17, undefined, 'rgba(255,244,170,.5)');
  c.rotate(0.35 + Math.sin(t / 30) * 0.12);
  shape(c, '#ffc21a', [0, -15, 13, -2, 9, 8, 0, 16, -9, 8, -13, -2, 0, -15]);
  shape(c, 'rgba(170,80,0,.35)', [0, -15, 13, -2, 9, 8, 4, 14, 0, 16,
    7, 2, 0, -15]);
  disc(c, -4, 0, 2, 5, 'rgba(255,255,255,.8)', 0.3);
  c.restore();
}

// Explosive fertiliser bag.
function drawBag(c, b) {
  c.save();
  c.translate(b.x, b.y + 2);
  shape(c, '#f1e3bd', [-11, -12, 0, -16, 11, -12, 15, 0, 12, 11, 0, 13,
    -12, 11, -15, 0, -11, -12]);
  shape(c, 'rgba(120,80,30,.25)', [3, -13, 9, -14, 11, -12, 15, 0, 12, 11,
    8, 12, 3, 12, 7, 0, 3, -13]);
  c.fillStyle = b.lit ? '#ffffff' : '#e8274b';
  c.beginPath();
  c.moveTo(0, -7);
  c.lineTo(8, 7);
  c.lineTo(-8, 7);
  c.fill();
  c.fillStyle = '#ffffff';
  c.fillRect(-1, -2, 2, 5);
  c.fillRect(-1, 4, 2, 2);
  c.restore();
}

function drawUnit(c, u) {
  const on = u === G.active && (G.phase === 'play' || G.phase === 'retreat');
  c.save();
  c.translate(u.x, u.y);
  c.save();
  c.scale(u.r / 11, u.r / 11);
  drawVeg(c, u.team, {
    ...u, aim: on ? u.aim : 0.1, t: G.clock + u.x * 3,
    sad: u.hp < 35 || u.hurt > 0, air: !u.ground,
  });
  c.restore();
  if (on && G.fly > 0) {
    c.translate(0, -44);
    c.scale(1.7, 1.7);
    drawWeapon(c, 'pissenlit');
  } else if (on && (G.swing > 0
    || (G.phase === 'play' && G.ammo[G.side][G.weapon] > 0))) {
    const hit = G.swing > 0 ? Math.sin((G.swing / 16) * Math.PI) * 1.6 : 0;
    const a = u.aim + hit;
    c.translate(Math.cos(a) * u.face * 11, 1 - Math.sin(a) * 11);
    c.scale(u.face * 0.82, 0.82);
    c.rotate(-a);
    drawWeapon(c, G.weapon);
  }
  c.restore();
}

function label(c, u, z) {
  const k = Math.max(1, 0.95 / z);
  const on = u === G.active && G.phase !== 'settle';
  c.save();
  c.translate(u.x, u.y - 42 * (u.r / 11));
  c.scale(k, k);
  c.font = '800 12px Nunito, system-ui, sans-serif';
  c.textAlign = 'center';
  const text = `${u.name}  ${Math.ceil(u.shown)}`;
  const w = c.measureText(text).width + 14;
  c.fillStyle = TEAMS[u.team].color;
  c.beginPath();
  c.roundRect(-w / 2, -11, w, 18, 9);
  c.fill();
  c.fillStyle = '#ffffff';
  c.fillText(text, 0, 2.5);
  if (on) {
    const y = -24 + Math.sin(G.clock / 9) * 3;
    c.fillStyle = '#ffd23f';
    c.strokeStyle = '#12372a';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-8, y - 7);
    c.lineTo(8, y - 7);
    c.lineTo(0, y + 5);
    c.closePath();
    c.stroke();
    c.fill();
  }
  c.restore();
}

function drawAim(c, z) {
  const u = G.active;
  if (!u || G.phase !== 'play' || G.fly || G.dig) return;
  if (!G.charging && G.ammo[G.side][G.weapon] <= 0) return;
  if (weaponById(G.weapon).mode === 'map') return;
  const [dx, dy] = heading(u);
  const k = Math.max(1, 0.9 / z);
  const reach = 92 * k;
  if (G.charging) {
    for (let i = 0; i < 12 * G.power; i += 1) {
      const d = 24 + i * 6.4 * k;
      disc(c, u.x + dx * d, u.y - 3 + dy * d, (3 + i * 0.75) * k, undefined,
        `hsl(${52 - i * 4.6} 100% ${62 - i}%)`);
    }
  } else {
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (let d = 28; d < reach - 12; d += 11) {
      disc(c, u.x + dx * d, u.y - 3 + dy * d, 1.8 * k, undefined,
        'rgba(255,255,255,.85)');
    }
  }
  c.save();
  c.translate(u.x + dx * reach, u.y - 3 + dy * reach);
  c.scale(k, k);
  for (const [color, width] of [['#12372a', 5], ['#ffffff', 2.4]]) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(0, 0, 9, 0, TAU);
    c.moveTo(-14, 0);
    c.lineTo(-5, 0);
    c.moveTo(14, 0);
    c.lineTo(5, 0);
    c.moveTo(0, -14);
    c.lineTo(0, -5);
    c.moveTo(0, 14);
    c.lineTo(0, 5);
    c.stroke();
  }
  c.restore();
}

function drawFx(c) {
  for (const f of G.fx) {
    const t = f.life / f.max;
    if (f.type === 'flash') {
      const grow = 1 - t * t;
      disc(c, f.x, f.y, f.rad * (0.5 + grow * 0.75), undefined,
        `rgba(255,122,40,${t * 0.8})`);
      disc(c, f.x, f.y, f.rad * (0.35 + grow * 0.5), undefined,
        `rgba(255,226,92,${t})`);
      disc(c, f.x, f.y, f.rad * 0.5 * t, undefined, '#ffffff');
    } else if (f.type === 'smoke') {
      disc(c, f.x, f.y, f.size * (1.5 - t * 0.7), undefined,
        `rgba(255,250,240,${t * 0.5})`);
    } else if (f.type === 'bit') {
      c.globalAlpha = Math.min(1, t * 2);
      disc(c, f.x, f.y, f.size, f.size * 0.6, f.color, f.life * 0.2);
      c.globalAlpha = 1;
    } else {
      c.strokeStyle = `rgba(255,236,130,${t})`;
      c.lineWidth = 4 * t;
      c.beginPath();
      c.moveTo(f.x, f.y);
      c.lineTo(f.tx, f.ty);
      c.stroke();
    }
  }
}

function countdown(c, s) {
  if (s.fuse !== undefined) {
    c.font = '900 15px Nunito, system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.strokeStyle = '#12372a';
    c.fillStyle = '#ffffff';
    const n = Math.ceil(s.fuse / 60);
    c.strokeText(n, 0, -20);
    c.fillText(n, 0, -20);
  }
}

function drawShot(c, s) {
  c.save();
  c.translate(s.x, s.y);
  countdown(c, s);
  const grow = { grenade: 0.75, pepin: 0.8, pois: 0.85, noix: 0.8 }[s.id] || 1;
  c.scale(grow, grow);
  c.rotate(s.id === 'pois' ? Math.atan2(s.vy, s.vx) : s.spin);
  drawWeapon(c, s.id);
  c.restore();
}

// Names, aim and figures, laid flat over the 2.5D view. project gives the
// screen position of a point of the level.
export function drawOverlay(c, cam, vw, vh, dpr, project) {
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, vw, vh);
  const z = cam.z;
  // Everything is drawn in level units, pinned on the given point.
  const pin = (o) => {
    const p = project(o.x, o.y);
    const k = dpr * z;
    c.setTransform(k, 0, 0, k, dpr * p.x - o.x * k, dpr * p.y - o.y * k);
  };
  for (const u of G.units) {
    if (u.hp <= 0) continue;
    pin(u);
    label(c, u, z);
  }
  for (const s of G.shots) {
    pin(s);
    c.save();
    c.translate(s.x, s.y);
    countdown(c, s);
    c.restore();
  }
  if (G.active) {
    pin(G.active);
    drawAim(c, z);
  }
  for (const t of G.texts) {
    pin(t);
    drawText(c, t, z);
  }
  c.globalAlpha = 1;
}

function drawText(c, t, z) {
  c.textAlign = 'center';
  c.font = `900 ${22 / Math.min(1, z)}px Nunito, system-ui, sans-serif`;
  c.globalAlpha = Math.min(1, t.life / 25);
  c.lineWidth = 5;
  c.strokeStyle = '#ffffff';
  c.fillStyle = t.color;
  c.strokeText(t.text, t.x, t.y);
  c.fillText(t.text, t.x, t.y);
}

export function draw(c, cam, vw, vh, dpr) {
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const z = cam.z;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const amp = still ? 0 : G.shake;
  const jx = (Math.random() - 0.5) * amp;
  const jy = (Math.random() - 0.5) * amp;
  drawBack(c, cam, vw, vh);
  const ox = vw / 2 - cam.x * z + jx;
  const oy = vh / 2 - cam.y * z + jy;
  c.translate(ox, oy);
  c.scale(z, z);
  const left = -ox / z - 10;
  const right = (vw - ox) / z + 10;
  drawWater(c, left, right, false);
  const sx = Math.max(0, Math.floor(left));
  const sy = Math.max(0, Math.floor(-oy / z));
  const sw = Math.min(W, Math.ceil(right)) - sx;
  const sh = Math.min(H, Math.ceil((vh - oy) / z)) - sy;
  if (sw > 0 && sh > 0) {
    c.drawImage(G.world.canvas, sx, sy, sw, sh, sx, sy, sw, sh);
  }
  for (const g of G.world.gates) drawGate(c, g);
  for (const b of G.bells) drawBell(c, b);
  if (G.goal) {
    c.save();
    c.translate(G.goal.x, G.goal.y + Math.sin(G.clock / 20) * 3);
    drawGoldSeed(c, G.clock);
    c.restore();
  }
  for (const b of G.objects) (b.kind === 'bug' ? drawBug : drawBag)(c, b);
  for (const o of G.crates) drawCrate(c, o);
  if (G.evac) {
    drawGreenhouse(c, G.evac.level.exit);
    for (const patch of G.evac.level.weeds || []) drawWeeds(c, patch);
    for (const s of G.evac.list) drawSprout(c, s);
    const { hatch, hatch2 } = G.evac.level;
    for (const pot of [hatch, hatch2]) if (pot) drawHatch(c, pot);
  }
  const live = G.units.filter((u) => u.hp > 0);
  for (const u of live) drawUnit(c, u);
  for (const s of G.shots) drawShot(c, s);
  drawFx(c);
  drawWater(c, left, right, true);
  if (G.phase !== 'menu') for (const u of live) label(c, u, z);
  drawAim(c, z);
  for (const t of G.texts) drawText(c, t, z);
  c.globalAlpha = 1;
}
