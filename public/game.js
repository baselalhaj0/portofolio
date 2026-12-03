// Isometric pixel park. Everyone who ever joined (stored in D1 via /api/people) walks around as an NPC.

const ME_KEY = 'park.me';            // this device's own visitor, so the popup only shows once
const SKIP_KEY = 'park.skip';        // visitor chose to only watch: don't ask again on every visit
const N = 18;                         // map is N x N tiles
const TW = 32, TH = 16;               // tile size in art pixels
const OY = 56;                        // headroom above the map for trees and hedges
const W0 = N * TW + 16, H0 = N * TH + OY + 28;
const OX = W0 / 2;
const NAME_RE = /^[\p{L}\p{N} ._-]{1,16}$/u;

const canvas = document.getElementById('park');
const ctx = canvas.getContext('2d');
const low = document.createElement('canvas');
low.width = W0; low.height = H0;
const g = low.getContext('2d');

/* ---------------- helpers ---------------- */
function hash(a, b, s = 0) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function strHash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
const iso = (x, y) => [(x - y) * (TW / 2) + OX, (x + y) * (TH / 2) + OY];
function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
function ellipse(c, cx, cy, rx, ry, col) {
  c.fillStyle = col;
  for (let dy = -ry; dy <= ry; dy++) {
    const hw = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.0001)));
    c.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
  }
}
// pixel-exact diamond: tile whose top vertex is (sx, sy)
function diamond(c, sx, sy, col) {
  c.fillStyle = col;
  for (let i = 0; i < TH; i++) {
    const half = i < TH / 2 ? (i + 1) * 2 : (TH - i) * 2;
    c.fillRect(sx - half, sy + i, half * 2, 1);
  }
}
// box standing on tile (x, y): top + the two faces visible to the camera
function box(c, x, y, h, top, left, right) {
  const [sx, sy] = iso(x, y);
  for (let i = 0; i < TW / 2; i++) {
    rect(c, sx - TW / 2 + i, sy + TH / 2 - h + i / 2, 1, h, left);
    rect(c, sx + i, sy + TH - h - i / 2, 1, h, right);
  }
  diamond(c, sx, sy - h, top);
}

/* ---------------- map ---------------- */
const GRASS = 0, PATH = 1, FLOWERS = 2, BLOCK = 3;
const C = N / 2;
const tiles = Array.from({ length: N }, () => new Array(N).fill(GRASS));
const props = [];                     // static things drawn depth-sorted with people

for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - C, y + 0.5 - C);
    const cross = x === C - 1 || x === C || y === C - 1 || y === C;
    const edge = x === 0 || y === 0 || x === N - 1 || y === N - 1;
    let t = GRASS;
    if (d < 1.5) t = BLOCK;                                   // fountain
    else if (cross || (d >= 2.2 && d < 3.4)) t = PATH;        // paths + ring around the fountain
    else if (edge) t = BLOCK;                                 // hedge
    else if (d >= 3.4 && d < 4.6 && hash(x, y, 1) > 0.3) t = FLOWERS;
    tiles[y][x] = t;
    if (t === BLOCK && edge) props.push({ depth: x + y + 1, draw: () => box(g, x, y, 9, '#4c9a3f', '#367a2e', '#2c6826') });
  }
}

function place(list, make) {
  for (const [x, y] of list) {
    if (tiles[y][x] !== GRASS) continue;
    tiles[y][x] = BLOCK;
    const [cx, cy] = iso(x + 0.5, y + 0.5);
    props.push({ depth: x + y + 1, draw: (t) => make(cx, cy, x, y, t) });
  }
}

place([[2, 2], [3, 5], [5, 2], [2, 14], [4, 15], [14, 2], [15, 4], [12, 3], [15, 14], [13, 15], [14, 12], [3, 11], [11, 15], [6, 14], [15, 9.5 | 0]], (cx, cy, x, y) => {
  const big = hash(x, y, 7) > 0.5;
  ellipse(g, cx, cy, 9, 4, 'rgba(0,0,0,0.18)');
  rect(g, cx - 2, cy - 12, 4, 12, '#7a4b2a');
  rect(g, cx - 2, cy - 12, 1, 12, '#93603a');
  const r = big ? 12 : 10, top = cy - 14 - r;
  ellipse(g, cx, top + 3, r, r, '#2f7a33');
  ellipse(g, cx - 1, top, r - 1, r - 2, '#3e8e3a');
  ellipse(g, cx - 4, top - 3, r - 5, r - 6, '#57a94b');
  rect(g, cx - 6, top - 6, 2, 2, '#7cc65f');
});

place([[7, 4], [10, 13], [4, 10], [13, 7]], (cx, cy) => {
  ellipse(g, cx, cy + 1, 9, 3, 'rgba(0,0,0,0.15)');
  rect(g, cx - 8, cy - 3, 2, 4, '#4a3324');
  rect(g, cx + 6, cy - 3, 2, 4, '#4a3324');
  rect(g, cx - 9, cy - 5, 18, 3, '#b0743f');
  rect(g, cx - 9, cy - 5, 18, 1, '#c98d52');
  rect(g, cx - 9, cy - 10, 18, 2, '#9b6233');
  rect(g, cx - 9, cy - 13, 18, 2, '#9b6233');
  rect(g, cx - 8, cy - 13, 2, 9, '#4a3324');
  rect(g, cx + 6, cy - 13, 2, 9, '#4a3324');
});

place([[7, 13], [10, 4], [4, 7], [13, 10]], (cx, cy) => {
  ellipse(g, cx, cy, 4, 2, 'rgba(0,0,0,0.18)');
  rect(g, cx - 1, cy - 24, 2, 24, '#2d2d36');
  rect(g, cx - 3, cy - 28, 6, 5, '#2d2d36');
  rect(g, cx - 2, cy - 27, 4, 3, '#ffe9a3');
});

// fountain: one object in the middle of the 2x2 block
props.push({
  depth: 2 * C,
  draw: (t) => {
    const [cx, cy] = iso(C, C);
    ellipse(g, cx, cy + 4, 28, 14, '#8e897d');
    ellipse(g, cx, cy, 28, 14, '#cfc9bb');
    ellipse(g, cx, cy, 24, 11, '#4aa3df');
    ellipse(g, cx, cy + 2, 20, 8, '#3b8fcc');
    for (let i = 0; i < 6; i++) {
      const a = t * 0.8 + i * 1.05;
      rect(g, cx + Math.cos(a) * 16, cy + Math.sin(a) * 6, 2, 1, '#bfe6ff');
    }
    rect(g, cx - 2, cy - 14, 4, 14, '#b9b4a8');
    ellipse(g, cx, cy - 14, 8, 3, '#cfc9bb');
    ellipse(g, cx, cy - 14, 6, 2, '#4aa3df');
    for (let i = 0; i < 14; i++) {
      const k = (t * 0.9 + i / 14) % 1;
      const side = i % 2 ? 1 : -1;
      const dx = side * (2 + k * 9 * (0.6 + (i % 5) / 10));
      const dy = -22 + k * 20 + -14 * Math.sin(k * Math.PI);
      rect(g, cx + dx, cy - 14 + dy + 14, 1, 2, k < 0.85 ? '#d8f1ff' : '#8ccaf0');
    }
    rect(g, cx - 1, cy - 26, 2, 12, '#d8f1ff');
  },
});

// ground never changes: render it once
const ground = document.createElement('canvas');
ground.width = W0; ground.height = H0;
{
  const c = ground.getContext('2d');
  // island sides under the two front edges
  for (let i = 0; i < N; i++) {
    let [sx, sy] = iso(i, N - 1);
    for (let k = 0; k < TW / 2; k++) rect(c, sx - TW / 2 + k, sy + TH / 2 + k / 2, 1, 14, k % 4 ? '#7b5233' : '#6e482c');
    [sx, sy] = iso(N - 1, i);
    for (let k = 0; k < TW / 2; k++) rect(c, sx + k, sy + TH - k / 2, 1, 14, k % 4 ? '#6a4529' : '#5d3c24');
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const [sx, sy] = iso(x, y);
      const t = tiles[y][x];
      if (t === PATH) {
        diamond(c, sx, sy, (x + y) % 2 ? '#dcc79e' : '#d5bf94');
        for (let k = 0; k < 4; k++) rect(c, sx - 8 + hash(x, y, k) * 16, sy + 4 + hash(y, x, k) * 8, 2, 1, '#bfa67a');
      } else {
        diamond(c, sx, sy, (x + y) % 2 ? '#62b04c' : '#5aa745');
        for (let k = 0; k < 5; k++) rect(c, sx - 10 + hash(x, y, k + 9) * 20, sy + 3 + hash(y, x, k + 9) * 10, 1, 2, k % 2 ? '#78c65d' : '#4b9339');
        if (t === FLOWERS) {
          const cols = ['#ff5d73', '#ffd23f', '#ff9ad5', '#b07cff', '#ffffff'];
          for (let k = 0; k < 16; k++) {
            const fx = sx - 10 + hash(x, y, k + 20) * 20, fy = sy + 3 + hash(y, x, k + 20) * 10;
            rect(c, fx, fy + 1, 1, 2, '#2f7a33');
            rect(c, fx - 1, fy, 3, 1, cols[(hash(x, y, k + 40) * cols.length) | 0]);
            rect(c, fx, fy - 1, 1, 3, cols[(hash(x, y, k + 40) * cols.length) | 0]);
          }
        }
      }
    }
  }
}

/* ---------------- people ---------------- */
const SHIRTS = ['#e74c3c', '#3498db', '#f1c40f', '#9b59b6', '#1abc9c', '#e67e22', '#ff7eb6', '#ecf0f1', '#34495e'];
const HAIRS = ['#2b1d14', '#5a3825', '#a0642e', '#e3c16f', '#1c1c1c', '#c0392b'];
const SKINS = ['#f6d1b0', '#e8b48f', '#c98d63', '#8d5a3b'];
const walkable = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (tiles[y][x] === GRASS || tiles[y][x] === PATH);
const people = new Map();
let me = null;
try { me = JSON.parse(localStorage.getItem(ME_KEY)); } catch { me = null; }

function randomWalkableTile() {
  for (;;) {
    const x = (Math.random() * N) | 0, y = (Math.random() * N) | 0;
    if (walkable(x, y)) return [x, y];
  }
}

function addPerson(p, spawn) {
  if (people.has(p.id)) return;
  const h = strHash(p.name + p.id);
  const [x, y] = spawn || randomWalkableTile();
  people.set(p.id, {
    ...p,
    x: x + 0.5, y: y + 0.5, tx: x, ty: y, dir: [1, 0], pause: Math.random() * 2,
    speed: 0.9 + (h % 50) / 100, anim: Math.random(),
    shirt: SHIRTS[h % SHIRTS.length], hair: HAIRS[(h >>> 4) % HAIRS.length], skin: SKINS[(h >>> 8) % SKINS.length],
  });
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function nextTarget(p) {
  if (Math.random() < 0.18) { p.pause = 0.8 + Math.random() * 3; return; }
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  const opts = DIRS.filter(([dx, dy]) => walkable(cx + dx, cy + dy));
  if (!opts.length) return;
  // keep going straight most of the time, prefer paths, avoid turning straight back
  const weighted = opts.map((d) => {
    let w = 1;
    if (d[0] === p.dir[0] && d[1] === p.dir[1]) w += 4;
    if (d[0] === -p.dir[0] && d[1] === -p.dir[1]) w *= 0.2;
    if (tiles[cy + d[1]][cx + d[0]] === PATH) w *= 2;
    return [d, w];
  });
  let r = Math.random() * weighted.reduce((s, [, w]) => s + w, 0);
  for (const [d, w] of weighted) { if ((r -= w) <= 0) { p.dir = d; break; } }
  p.tx = cx + p.dir[0]; p.ty = cy + p.dir[1];
}

function update(p, dt) {
  if (p.pause > 0) { p.pause -= dt; p.moving = false; return; }
  const gx = p.tx + 0.5, gy = p.ty + 0.5;
  const dx = gx - p.x, dy = gy - p.y, dist = Math.hypot(dx, dy);
  const step = p.speed * dt;
  if (dist <= step) { p.x = gx; p.y = gy; nextTarget(p); }
  else { p.x += (dx / dist) * step; p.y += (dy / dist) * step; }
  p.moving = p.pause <= 0;
  p.anim += dt * p.speed;
}

function drawPerson(p) {
  const [sx, sy] = iso(p.x, p.y);
  const fx = Math.round(sx), fy = Math.round(sy);
  const step = p.moving ? Math.floor(p.anim * 6) % 2 : -1;
  const lLift = step === 1 ? 1 : 0, rLift = step === 0 ? 1 : 0;
  // screen-space facing: moving +x or -y goes right on screen
  const right = p.dir[0] - p.dir[1] > 0;
  const girl = p.gender === 'f';
  const legs = girl ? p.skin : '#3b4a6b';

  ellipse(g, fx, fy, 5, 2, 'rgba(0,0,0,0.25)');
  rect(g, fx - 3, fy - 5, 2, 5 - lLift, legs);
  rect(g, fx + 1, fy - 5, 2, 5 - rLift, legs);
  rect(g, fx - 3, fy - 1 - lLift, 2, 1, '#2a2a2a');
  rect(g, fx + 1, fy - 1 - rLift, 2, 1, '#2a2a2a');

  if (girl) {
    rect(g, fx - 4, fy - 12, 8, 4, p.shirt);
    rect(g, fx - 5, fy - 8, 10, 3, p.shirt);
    rect(g, fx - 5, fy - 11, 1, 4, p.skin);
    rect(g, fx + 4, fy - 11, 1, 4, p.skin);
  } else {
    rect(g, fx - 4, fy - 12, 8, 7, p.shirt);
    rect(g, fx - 5, fy - 11, 1, 5, p.shirt);
    rect(g, fx + 4, fy - 11, 1, 5, p.shirt);
    rect(g, fx - 5, fy - 6, 1, 1, p.skin);
    rect(g, fx + 4, fy - 6, 1, 1, p.skin);
  }

  rect(g, fx - 4, fy - 19, 8, 7, p.skin);
  const ex = right ? 1 : 0;
  rect(g, fx - 2 + ex, fy - 16, 1, 1, '#222');
  rect(g, fx + 1 + ex, fy - 16, 1, 1, '#222');
  if (girl) {
    rect(g, fx - 5, fy - 20, 10, 3, p.hair);
    rect(g, fx - 5, fy - 17, 2, 8, p.hair);
    rect(g, fx + 3, fy - 17, 2, 8, p.hair);
    rect(g, fx + (right ? -6 : 4), fy - 21, 2, 2, '#ff5d73');
  } else {
    rect(g, fx - 4, fy - 20, 8, 3, p.hair);
    rect(g, fx - 4, fy - 17, 1, 2, p.hair);
    rect(g, fx + 3, fy - 17, 1, 2, p.hair);
  }
  return [fx, fy - 24];
}

/* ---------------- render ---------------- */
let scale = 1, offX = 0, offY = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const fit = Math.min(w / W0, h / H0) * 0.98;
  scale = fit >= 2 ? Math.floor(fit) : fit;   // whole-number zoom keeps pixels square once there is room for it
  offX = (w - W0 * scale) / 2;
  offY = (h - H0 * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;

  g.clearRect(0, 0, W0, H0);
  g.drawImage(ground, 0, 0);
  const list = [...props.map((o) => ({ depth: o.depth, draw: o.draw }))];
  const labels = [];
  for (const p of people.values()) {
    update(p, dt);
    list.push({ depth: p.x + p.y, draw: () => labels.push([p, drawPerson(p)]) });
  }
  list.sort((a, b) => a.depth - b.depth);
  for (const o of list) o.draw(t);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(low, offX, offY, W0 * scale, H0 * scale);

  // name tags in screen space so they stay readable at any zoom
  const fs = scale >= 3 ? 16 : 8 * Math.max(1, Math.round(scale));
  ctx.font = `${Math.min(fs, 16)}px 'Pixelify Sans', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const [p, [lx, ly]] of labels) {
    const isMe = me && p.id === me.id;
    const x = offX + lx * scale, y = offY + ly * scale;
    const w = ctx.measureText(p.name).width + 8, h = Math.min(fs, 16) + 4;
    ctx.fillStyle = isMe ? '#ffd36e' : 'rgba(255,248,231,0.9)';
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - h), Math.round(w), h);
    ctx.strokeStyle = '#2b2233';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(x - w / 2), Math.round(y - h), Math.round(w), h);
    ctx.fillStyle = '#2b2233';
    ctx.fillText(p.name, Math.round(x), Math.round(y - 1));
    if (isMe) {
      const b = Math.sin(t * 5) * 2;
      ctx.beginPath();
      ctx.moveTo(x - 5, y - h - 8 + b); ctx.lineTo(x + 5, y - h - 8 + b); ctx.lineTo(x, y - h - 2 + b);
      ctx.fill();
    }
  }
  requestAnimationFrame(frame);
}

/* ---------------- data ---------------- */
const hud = document.getElementById('hud');
const countEl = document.getElementById('count');
function updateCount() {
  hud.hidden = false;
  countEl.textContent = `${people.size} ${people.size === 1 ? 'vizitator' : 'vizitatori'} în parc`;
}

const API_LIMIT = 300; // must match LIMIT in worker.js
// The database is the source of truth: add newcomers, drop anyone who was deleted (this device's own visitor too).
async function syncPeople(first) {
  let list;
  try {
    const res = await fetch('/api/people', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    list = await res.json();
  } catch (e) {
    // offline: keep what we have, never forget the visitor over a network error
    if (first && me) addPerson(me, [C, N - 2]);
    if (first) updateCount();
    return;
  }
  const ids = new Set(list.map((p) => p.id));
  // newcomers walk in through the front entrance; on first load everyone is already somewhere in the park
  for (const p of list) addPerson(p, first ? null : [C, N - 1]);
  // shortcut: past API_LIMIT the oldest visitors fall off the list, so we can't tell deleted from old; paginate if the park gets that big
  if (list.length < API_LIMIT) {
    for (const id of people.keys()) if (!ids.has(id)) people.delete(id);
    if (me && !ids.has(me.id)) {
      me = null;
      try { localStorage.removeItem(ME_KEY); localStorage.removeItem(SKIP_KEY); } catch { /* nothing stored */ }
      openJoin();
    }
  }
  if (first && me) addPerson(me, [C, N - 2]);
  updateCount();
}

const modal = document.getElementById('join');
const form = document.getElementById('join-form');
const nameInput = document.getElementById('name');
const errorEl = document.getElementById('error');
const submitBtn = document.getElementById('submit');
const openJoinBtn = document.getElementById('open-join');

function openJoin() { modal.hidden = false; nameInput.focus(); }
function closeJoin() {
  modal.hidden = true;
  openJoinBtn.hidden = !!me;
}
document.getElementById('skip').addEventListener('click', () => {
  try { localStorage.setItem(SKIP_KEY, '1'); } catch { /* fine: they'll just be asked again */ }
  closeJoin();
});
openJoinBtn.addEventListener('click', openJoin);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) document.getElementById('skip').click(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = nameInput.value.trim().replace(/\s+/g, ' ');
  const gender = form.gender.value;
  if (!NAME_RE.test(name)) { errorEl.textContent = 'Numele: 1–16 litere, cifre, spații sau . _ -'; nameInput.focus(); return; }
  if (gender !== 'f' && gender !== 'm') { errorEl.textContent = 'Alege fată sau băiat.'; return; }
  errorEl.textContent = '';
  submitBtn.disabled = true;
  try {
    const res = await fetch('/api/people', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, gender }),
    });
    if (!res.ok) throw new Error(res.status);
    me = await res.json();
    try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch { /* private mode: they'll just see the popup again next time */ }
    addPerson(me, [C, N - 2]);
    updateCount();
    closeJoin();
  } catch {
    errorEl.textContent = 'Nu am putut salva numele. Mai încearcă o dată.';
  } finally {
    submitBtn.disabled = false;
  }
});

document.fonts.load("16px 'Pixelify Sans'").finally(() => {
  syncPeople(true);
  let skipped = false;
  try { skipped = localStorage.getItem(SKIP_KEY) === '1'; } catch { /* ask */ }
  if (me) openJoinBtn.hidden = true;
  else if (skipped) openJoinBtn.hidden = false;
  else modal.hidden = false;
  setInterval(() => syncPeople(false), 20000);
  requestAnimationFrame(frame);
});
