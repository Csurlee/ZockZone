import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🌉 BRÜCKENBAUER – baue eine Brücke über die Schlucht. Hält sie, wenn das Auto drüberfährt?
// Tipp: Dreiecke machen Brücken stabil!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SCHWERKRAFT   = 300;              // wie stark alles nach unten gezogen wird
const AUTO_GEWICHT  = D(8, 10, 12);      // wie schwer das Auto ist
const AUTO_TEMPO    = 55;               // wie schnell das Auto fährt
const GELD_EXTRA    = D(1.4, 1.15, 1);  // Einfach = mehr Geld zum Bauen
const MAX_LAENGE    = 90;               // so lang darf ein Balken höchstens sein
const STRASSE_HAELT = 12000;            // so viel hält ein Stück Straße aus
const BALKEN_HAELT  = 9000;             // so viel hält ein Holzbalken aus
const PREIS_STRASSE = 2;                // € pro Pixel Straße
const PREIS_BALKEN  = 1;                // € pro Pixel Holz
const FARBE_STRASSE = '#3F3F46';
const FARBE_BALKEN  = '#B7791F';
// ------------------------------------

const W = 480, H = 320, GRID = 20, WATER = H - 34;
const ROAD = 'road', WOOD = 'wood';
const SUBSTEPS = 20, DT = 1 / 60, COMPLIANCE = 2e-6;

// Die Level: l/r = Rand der linken/rechten Klippe, yl/yr = Höhe der Klippen,
// anchors = zusätzliche feste Punkte, pillar = Felsen in der Mitte, budget = Geld
const LEVELS = [
  { l: 180, r: 300, yl: 180, yr: 180, anchors: [], budget: 680 },
  { l: 160, r: 320, yl: 180, yr: 180, anchors: [[160, 240], [320, 240]], budget: 960 },
  { l: 140, r: 340, yl: 180, yr: 180, anchors: [], budget: 1300 },
  { l: 120, r: 360, yl: 180, yr: 180, anchors: [[240, 240]], pillar: { x1: 230, x2: 250, y: 240 }, budget: 1400 },
  { l: 140, r: 340, yl: 160, yr: 200, anchors: [[140, 220], [340, 260]], budget: 1250 },
  { l: 100, r: 380, yl: 180, yr: 180, anchors: [[100, 240], [380, 240]], budget: 1850 },
  { l: 80,  r: 400, yl: 180, yr: 180, anchors: [[80, 260], [400, 260]], budget: 2250 },
  { l: 60,  r: 420, yl: 180, yr: 180, anchors: [[60, 260], [420, 260], [240, 220]], pillar: { x1: 230, x2: 250, y: 220 }, budget: 2150 },
];

const inRock = (lv, x, y) =>
  (x <= lv.l && y >= lv.yl) || (x >= lv.r && y >= lv.yr) ||
  (!!lv.pillar && x >= lv.pillar.x1 && x <= lv.pillar.x2 && y >= lv.pillar.y);

const beamLen = (joints, b) => Math.hypot(joints[b.a].x - joints[b.b].x, joints[b.a].y - joints[b.b].y);
const beamCost = (joints, b) => Math.round(beamLen(joints, b) * (b.type === ROAD ? PREIS_STRASSE : PREIS_BALKEN));
const budgetOf = lv => Math.round(lv.budget * GELD_EXTRA / 10) * 10;

// ---------- Physik: Punkte (Gelenke) und Balken ----------
function makeSim(lv, joints, beams){
  const P = joints.map(j => ({ x: j.x, y: j.y, px: j.x, py: j.y, vx: 0, vy: 0, m: 0.3, w: 0, fixed: !!j.fixed }));
  const B = beams.map(b => {
    const rest = beamLen(joints, b), mass = rest * (b.type === ROAD ? 0.012 : 0.006);
    P[b.a].m += mass / 2; P[b.b].m += mass / 2;
    return { a: b.a, b: b.b, type: b.type, rest, s: 0, broken: false };
  });
  P.forEach(p => { p.w = p.fixed ? 0 : 1 / p.m; });
  const startX = Math.max(16, lv.l - 50);
  const car = { x: startX, wheels: [{ y: lv.yl, seg: null }, { y: lv.yl, seg: null }], falling: false, vy: 0, done: null, t: 0 };
  return { lv, P, B, car, sparks: [] };
}

// Wo steht ein Rad bei x? Auf der Klippe oder auf einem Stück Straße.
function support(sim, x, prevY){
  const { lv, P, B } = sim;
  if(x <= lv.l) return { y: lv.yl, seg: null };
  if(x >= lv.r) return { y: lv.yr, seg: null };
  let best = null;
  for(const b of B){
    if(b.broken || b.type !== ROAD) continue;
    const A = P[b.a], C = P[b.b];
    const x1 = Math.min(A.x, C.x), x2 = Math.max(A.x, C.x);
    if(x < x1 || x > x2 || x2 - x1 < 1) continue;
    const t = (x - A.x) / (C.x - A.x), y = A.y + (C.y - A.y) * t;
    const d = Math.abs(y - prevY);
    if(d < 16 && (!best || d < best.d)) best = { y, seg: { b, t }, d };
  }
  return best;
}

function stepSim(sim){
  const { lv, P, B, car } = sim;
  const h = DT / SUBSTEPS, alpha = COMPLIANCE / (h * h);
  // Auto: stehen beide Räder auf etwas?
  if(!car.done && !car.falling){
    for(let i = 0; i < 2; i++){
      const s = support(sim, car.x + (i ? 10 : -10), car.wheels[i].y);
      if(!s){ car.falling = true; car.vy = 0; sfx.lose?.(); break; }
      car.wheels[i].y = s.y; car.wheels[i].seg = s.seg;
    }
    if(!car.falling) car.x += AUTO_TEMPO * DT;
  }
  const load = AUTO_GEWICHT * SCHWERKRAFT / 2;
  for(let k = 0; k < SUBSTEPS; k++){
    for(const p of P){
      if(p.fixed) continue;
      p.vy += SCHWERKRAFT * h;
      p.px = p.x; p.py = p.y;
    }
    if(!car.falling) for(const wh of car.wheels){
      const sg = wh.seg; if(!sg || sg.b.broken) continue;
      P[sg.b.a].vy += load * (1 - sg.t) * P[sg.b.a].w * h;
      P[sg.b.b].vy += load * sg.t * P[sg.b.b].w * h;
    }
    for(const p of P){ if(p.fixed) continue; p.x += p.vx * h; p.y += p.vy * h; }
    for(const b of B){
      if(b.broken) continue;
      const A = P[b.a], C = P[b.b];
      let dx = C.x - A.x, dy = C.y - A.y; const len = Math.hypot(dx, dy) || 1e-6;
      dx /= len; dy /= len;
      const c = len - b.rest, ws = A.w + C.w;
      const dl = -c / (ws + alpha);
      A.x -= dx * dl * A.w; A.y -= dy * dl * A.w;
      C.x += dx * dl * C.w; C.y += dy * dl * C.w;
      const stress = Math.abs(c) / COMPLIANCE / (b.type === ROAD ? STRASSE_HAELT : BALKEN_HAELT);
      b.s = b.s * 0.8 + stress * 0.2;
      if(b.s > 1){
        b.broken = true; sfx.explosion?.();
        for(let i = 0; i < 8; i++) sim.sparks.push({ x: (A.x + C.x) / 2, y: (A.y + C.y) / 2, vx: (Math.random() - .5) * 120, vy: -Math.random() * 100, t: 0, c: b.type === ROAD ? '#71717A' : FARBE_BALKEN });
      }
    }
    for(const p of P){
      if(p.fixed) continue;
      p.vx = (p.x - p.px) / h; p.vy = (p.y - p.py) / h;
      // Trümmer bleiben nicht im Felsen stecken
      if(inRock(lv, p.x, p.y)){
        const top = p.x <= lv.l ? lv.yl : p.x >= lv.r ? lv.yr : lv.pillar.y;
        if(p.py <= top + 1){ p.y = top; p.vy = 0; p.vx *= 0.5; }
        else { p.x = p.px; p.vx = 0; }
      }
    }
    // Dämpfung entlang der Balken, damit nichts ewig wackelt
    for(const b of B){
      if(b.broken) continue;
      const A = P[b.a], C = P[b.b], ws = A.w + C.w; if(!ws) continue;
      let dx = C.x - A.x, dy = C.y - A.y; const len = Math.hypot(dx, dy) || 1e-6; dx /= len; dy /= len;
      const rv = (C.vx - A.vx) * dx + (C.vy - A.vy) * dy, imp = rv * 0.3 / ws;
      A.vx += dx * imp * A.w; A.vy += dy * imp * A.w;
      C.vx -= dx * imp * C.w; C.vy -= dy * imp * C.w;
    }
  }
  // Räder bewegen sich mit der Brücke mit
  if(!car.falling) for(const wh of car.wheels){
    const sg = wh.seg; if(!sg) continue;
    if(sg.b.broken){ car.falling = true; car.vy = 0; break; }
    const A = P[sg.b.a], C = P[sg.b.b]; wh.y = A.y + (C.y - A.y) * sg.t;
  }
  if(car.falling && !car.done){
    car.vy += SCHWERKRAFT * DT; car.x += AUTO_TEMPO * DT * 0.4;
    car.wheels.forEach(wh => { wh.y += car.vy * DT; });
    if(car.wheels[0].y > H + 20) car.done = 'fail';
  }
  if(!car.done && !car.falling && car.x - 10 > lv.r + 12) car.done = 'win';
  car.t++;
  sim.sparks = sim.sparks.filter(s => { s.vy += SCHWERKRAFT * DT; s.x += s.vx * DT; s.y += s.vy * DT; return ++s.t < 60; });
}

export function build(){
  const scoreEl = hud([L('Level', 'Level'), 'bbLevel'], [L('Geld', 'Money'), 'bbMoney'], [L('Punkte', 'Points'), 'bbScore']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  canvas.style.touchAction = 'none'; canvas.style.cursor = 'crosshair';
  wrap.appendChild(canvas);
  const row = (...bs) => {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin-top:6px;';
    bs.forEach(b => { b.style.touchAction = 'manipulation'; b.style.padding = '8px 12px'; d.appendChild(b); });
    return d;
  };
  const bRoad = mkButton(L('🛣️ Straße', '🛣️ Road')), bWood = mkButton(L('🪵 Balken', '🪵 Beam')), bDel = mkButton(L('🗑️ Löschen', '🗑️ Delete')), bUndo = mkButton('↩️', 'var(--card)', '#fff');
  const bPrev = mkButton('◀', 'var(--card)', '#fff'), bTest = mkButton(L('▶️ Testen', '▶️ Test'), '#FF6B4A'), bNext = mkButton('▶', 'var(--card)', '#fff'), bClear = mkButton(L('🧹 Alles weg', '🧹 Clear'), 'var(--card)', '#fff');
  const bGo = mkButton(L('Nächstes Level ➜', 'Next level ➜')); bGo.style.display = 'none';
  playerBody.append(scoreEl, wrap, row(bRoad, bWood, bDel, bUndo), row(bPrev, bTest, bNext, bClear, bGo),
    mkHint(L('Tippe auf einen roten Punkt und dann daneben: so baust du Balken. Das Auto fährt nur auf 🛣️ Straße. Tipp: Dreiecke machen Brücken stabil! Tasten: 1/2/3 Werkzeug, Z rückgängig, Leertaste testen.',
             'Tap a red dot, then a spot next to it to build a beam. The car only drives on 🛣️ road. Tip: triangles make bridges strong! Keys: 1/2/3 tool, Z undo, Space test.')));
  addLeaderboardUI('bridge', 'Brückenbauer');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', () => { best = []; score = 0; goLevel(0); });

  let unlocked = 0; try { unlocked = Math.min(LEVELS.length - 1, parseInt(localStorage.getItem('zz_bridge') || '0', 10) || 0); } catch {}
  let cur = 0, lv, joints, beams, history, sel, hover, tool = ROAD, mode = 'build', sim = null, flash = null, loopId, alive = true;
  let score = 0, best = [], won = false;

  const spent = () => beams.reduce((s, b) => s + beamCost(joints, b), 0);
  const left = () => budgetOf(lv) - spent();
  function updateHud(){
    document.getElementById('bbLevel').textContent = (cur + 1) + ' / ' + LEVELS.length;
    document.getElementById('bbMoney').textContent = left() + ' €';
    document.getElementById('bbScore').textContent = score;
  }
  function paintButtons(){
    [[bRoad, ROAD], [bWood, WOOD], [bDel, 'del']].forEach(([b, t]) => {
      const on = tool === t && mode === 'build';
      b.style.background = on ? 'var(--lime)' : 'var(--card)'; b.style.color = on ? '#14101F' : '#fff';
    });
    bTest.textContent = mode === 'build' ? L('▶️ Testen', '▶️ Test') : L('✏️ Bauen', '✏️ Build');
    bPrev.style.opacity = cur > 0 ? '1' : '.4';
    bNext.style.opacity = cur < unlocked ? '1' : '.4';
    bGo.style.display = won && cur < LEVELS.length - 1 ? '' : 'none';
  }
  const say = (text, color) => { flash = { text, color: color || '#FDE68A', t: 0 }; };

  function goLevel(i){
    cur = Math.max(0, Math.min(LEVELS.length - 1, i)); lv = LEVELS[cur];
    joints = [[lv.l, lv.yl], [lv.r, lv.yr], ...lv.anchors].map(([x, y]) => ({ x, y, fixed: true }));
    beams = []; history = []; sel = null; hover = null; mode = 'build'; sim = null; won = false; flash = null;
    over.classList.remove('show');
    updateHud(); paintButtons();
    say(L('Level ' + (cur + 1) + ': Bau eine Brücke! 🌉', 'Level ' + (cur + 1) + ': build a bridge! 🌉'));
  }
  const snapshot = () => JSON.stringify({ joints, beams });
  function restore(s){ const o = JSON.parse(s); joints = o.joints; beams = o.beams; sel = null; }
  function removeBeam(i){
    history.push(snapshot());
    beams.splice(i, 1);
    // Punkte ohne Balken (außer feste) verschwinden
    const used = new Set(); beams.forEach(b => { used.add(b.a); used.add(b.b); });
    const map = []; const nj = [];
    joints.forEach((j, k) => { if(j.fixed || used.has(k)){ map[k] = nj.length; nj.push(j); } });
    beams.forEach(b => { b.a = map[b.a]; b.b = map[b.b]; });
    joints = nj; sel = null;
    sfx.blip?.(); updateHud();
  }

  function toCanvas(e){
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / (r.width || W), y: (e.clientY - r.top) * H / (r.height || H) };
  }
  const snap = p => ({ x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID });
  function jointAt(p){
    let bi = -1, bd = 13;
    joints.forEach((j, i) => { const d = Math.hypot(j.x - p.x, j.y - p.y); if(d < bd){ bd = d; bi = i; } });
    if(bi >= 0) return bi;
    const s = snap(p);
    return joints.findIndex(j => j.x === s.x && j.y === s.y);
  }
  // Was würde ein Klick bei p bauen? (für Vorschau und echtes Bauen)
  function plan(p){
    if(sel === null) return null;
    const ji = jointAt(p);
    const to = ji >= 0 ? joints[ji] : snap(p);
    const from = joints[sel];
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    let err = null;
    if(ji === sel || len < 1) err = 'same';
    else if(len > MAX_LAENGE) err = L('Zu lang! ✋', 'Too long! ✋');
    else if(ji < 0 && (to.x < 0 || to.x > W || to.y < 20 || to.y > WATER - 6 || inRock(lv, to.x, to.y))) err = L('Da kann man nicht bauen', "You can't build there");
    else if(ji >= 0 && beams.some(b => (b.a === sel && b.b === ji) || (b.b === sel && b.a === ji))) err = 'dup';
    const cost = Math.round(len * (tool === ROAD ? PREIS_STRASSE : PREIS_BALKEN));
    if(!err && cost > left()) err = L('Nicht genug Geld! 💸', 'Not enough money! 💸');
    return { ji, to, len, cost, err };
  }

  function onDown(e){
    e.preventDefault?.();
    if(mode !== 'build' || !lv) return;
    const p = toCanvas(e); hover = p;
    if(tool === 'del'){
      let bi = -1, bd = 9;
      beams.forEach((b, i) => {
        const A = joints[b.a], C = joints[b.b], dx = C.x - A.x, dy = C.y - A.y;
        const t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.y - A.y) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(A.x + dx * t - p.x, A.y + dy * t - p.y);
        if(d < bd){ bd = d; bi = i; }
      });
      if(bi >= 0) removeBeam(bi);
      return;
    }
    if(sel === null){
      const ji = jointAt(p);
      if(ji >= 0){ sel = ji; sfx.blip?.(); }
      else say(L('Fang an einem roten Punkt an! 🔴', 'Start at a red dot! 🔴'));
      return;
    }
    const pl = plan(p);
    if(pl.err === 'same'){ sel = null; return; }
    if(pl.err === 'dup'){ sel = pl.ji; return; }
    if(pl.err){ say(pl.err, '#FCA5A5'); sfx.lose?.(); return; }
    history.push(snapshot());
    let ji = pl.ji;
    if(ji < 0){ joints.push({ x: pl.to.x, y: pl.to.y, fixed: false }); ji = joints.length - 1; }
    beams.push({ a: sel, b: ji, type: tool });
    sel = ji; sfx.place?.(); updateHud();
  }
  const onMove = e => { hover = toCanvas(e); };

  function startTest(){
    if(mode === 'build'){
      if(!beams.some(b => b.type === ROAD)){ say(L('Du brauchst 🛣️ Straße, sonst kann das Auto nicht fahren!', 'You need 🛣️ road for the car to drive on!'), '#FCA5A5'); return; }
      sel = null; mode = 'test'; won = false; sim = makeSim(lv, joints, beams); sfx.whoosh?.();
    } else { mode = 'build'; sim = null; }
    paintButtons();
  }
  function onWin(){
    won = true;
    const pts = 100 + Math.round(left() / 5) + cur * 20;
    if(pts > (best[cur] || 0)){ score += pts - (best[cur] || 0); best[cur] = pts; }
    window.zzSaveHighScore?.('bridge', 'Brückenbauer', score);
    if(cur + 1 > unlocked && cur + 1 < LEVELS.length){ unlocked = cur + 1; try { localStorage.setItem('zz_bridge', String(unlocked)); } catch {} }
    sfx.win?.(); updateHud(); paintButtons();
    if(cur === LEVELS.length - 1){
      over.querySelector('div').textContent = L('Alle Brücken gebaut! 🏆 ' + score + ' Punkte', 'All bridges built! 🏆 ' + score + ' points');
      over.classList.add('show');
    }
  }

  bRoad.onclick = () => { tool = ROAD; paintButtons(); };
  bWood.onclick = () => { tool = WOOD; paintButtons(); };
  bDel.onclick = () => { tool = 'del'; sel = null; paintButtons(); };
  bUndo.onclick = () => { if(mode === 'build' && history.length){ restore(history.pop()); updateHud(); } };
  bClear.onclick = () => { if(mode !== 'build' || !beams.length) return; history.push(snapshot()); joints = joints.filter(j => j.fixed); beams = []; sel = null; updateHud(); };
  bTest.onclick = startTest;
  bPrev.onclick = () => { if(cur > 0) goLevel(cur - 1); };
  bNext.onclick = () => { if(cur < unlocked) goLevel(cur + 1); };
  bGo.onclick = () => goLevel(cur + 1);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);

  const kd = e => {
    const tg = e.target?.tagName; if(tg === 'INPUT' || tg === 'TEXTAREA') return;
    const k = e.key;
    if(k === '1') bRoad.onclick(); else if(k === '2') bWood.onclick(); else if(k === '3') bDel.onclick();
    else if(k === 'z' || k === 'Z') bUndo.onclick();
    else if(k === ' ' || k === 'Enter'){ e.preventDefault(); if(won && cur < LEVELS.length - 1 && mode === 'test') bGo.onclick(); else startTest(); }
    else if(k === 'Escape') sel = null;
    else return;
  };
  document.addEventListener('keydown', kd);

  // ---------- Zeichnen ----------
  function drawScene(){
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1E1B4B'); g.addColorStop(1, '#7C3AED');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Wasser
    ctx.fillStyle = '#1D4ED8'; ctx.fillRect(0, WATER, W, H - WATER);
    ctx.strokeStyle = 'rgba(147,197,253,.6)'; ctx.lineWidth = 2; ctx.beginPath();
    const ph = (performance.now() / 400) % 6.28;
    for(let x = 0; x <= W; x += 8) ctx.lineTo(x, WATER + Math.sin(x / 18 + ph) * 2);
    ctx.stroke();
    // Klippen
    const rock = (x, y, w) => {
      ctx.fillStyle = '#78350F'; ctx.fillRect(x, y, w, H - y);
      ctx.fillStyle = '#92400E'; for(let yy = y + 14; yy < H; yy += 22) ctx.fillRect(x, yy, w, 3);
      ctx.fillStyle = '#65A30D'; ctx.fillRect(x, y - 4, w, 6);
    };
    rock(0, lv.yl, lv.l); rock(lv.r, lv.yr, W - lv.r);
    if(lv.pillar){ ctx.fillStyle = '#57534E'; ctx.fillRect(lv.pillar.x1, lv.pillar.y, lv.pillar.x2 - lv.pillar.x1, H - lv.pillar.y); }
    // Ziel-Fahne
    ctx.fillStyle = '#E5E7EB'; ctx.fillRect(W - 30, lv.yr - 34, 2, 34);
    ctx.fillStyle = '#C6FF3D'; ctx.beginPath(); ctx.moveTo(W - 28, lv.yr - 34); ctx.lineTo(W - 12, lv.yr - 28); ctx.lineTo(W - 28, lv.yr - 22); ctx.fill();
  }
  function stressColor(s){
    s = Math.min(1, s);
    const r = Math.round(s < .5 ? s * 2 * 255 : 255), gg = Math.round(s < .5 ? 220 : 220 * (1 - (s - .5) * 2));
    return `rgb(${r},${gg},60)`;
  }
  function drawBeam(A, C, type, s){
    ctx.lineCap = 'round';
    if(type === ROAD){
      ctx.strokeStyle = FARBE_STRASSE; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(C.x, C.y); ctx.stroke();
      ctx.strokeStyle = s === undefined ? '#FACC15' : stressColor(s); ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(C.x, C.y); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = s === undefined ? FARBE_BALKEN : stressColor(s); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(C.x, C.y); ctx.stroke();
    }
  }
  function drawJoint(p, fixed, selected){
    ctx.fillStyle = selected ? '#C6FF3D' : fixed ? '#EF4444' : '#F5F5F4';
    ctx.beginPath(); ctx.arc(p.x, p.y, fixed ? 5 : 3.5, 0, 7); ctx.fill();
    if(fixed || selected){ ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  function drawCar(c){
    const xr = c.x - 10, xf = c.x + 10, yr = c.wheels[0].y, yf = c.wheels[1].y;
    const ang = Math.atan2(yf - yr, 20) + (c.falling ? c.vy * 0.002 : 0);
    ctx.save(); ctx.translate((xr + xf) / 2, (yr + yf) / 2 - 4); ctx.rotate(ang);
    ctx.fillStyle = '#F43F5E'; ctx.fillRect(-15, -12, 30, 9);
    ctx.fillStyle = '#FB7185'; ctx.fillRect(-7, -19, 14, 8);
    ctx.fillStyle = '#BAE6FD'; ctx.fillRect(-5, -17, 10, 5);
    ctx.fillStyle = '#111'; [-10, 10].forEach(x => { ctx.beginPath(); ctx.arc(x, 0, 4, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#9CA3AF'; [-10, 10].forEach(x => { ctx.beginPath(); ctx.arc(x, 0, 1.6, 0, 7); ctx.fill(); });
    ctx.restore();
  }
  function draw(){
    drawScene();
    if(mode === 'build'){
      ctx.fillStyle = 'rgba(255,255,255,.13)';
      for(let x = 0; x <= W; x += GRID) for(let y = 20; y < WATER; y += GRID) if(!inRock(lv, x, y)) ctx.fillRect(x - 1, y - 1, 2, 2);
      beams.forEach(b => drawBeam(joints[b.a], joints[b.b], b.type));
      if(sel !== null && hover){
        const pl = plan(hover);
        if(pl && pl.err !== 'same'){
          const ok = !pl.err || pl.err === 'dup', A = joints[sel];
          ctx.strokeStyle = ok ? '#C6FF3D' : '#F87171'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(pl.to.x, pl.to.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.font = 'bold 12px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = ok ? '#C6FF3D' : '#F87171';
          ctx.fillText(pl.cost + ' €', pl.to.x, pl.to.y - 10);
        }
      }
      joints.forEach((j, i) => drawJoint(j, j.fixed, i === sel));
      // Auto wartet am Start
      drawCar({ x: Math.max(16, lv.l - 50), wheels: [{ y: lv.yl }, { y: lv.yl }], falling: false, vy: 0 });
    } else if(sim){
      sim.B.forEach(b => { if(!b.broken) drawBeam(sim.P[b.a], sim.P[b.b], b.type, b.s); });
      sim.P.forEach(p => drawJoint(p, p.fixed, false));
      sim.sparks.forEach(s => { ctx.fillStyle = s.c; ctx.globalAlpha = 1 - s.t / 60; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); });
      ctx.globalAlpha = 1;
      drawCar(sim.car);
      ctx.textAlign = 'center';
      if(sim.car.done === 'win'){
        ctx.fillStyle = '#C6FF3D'; ctx.font = 'bold 28px Fredoka, sans-serif';
        ctx.fillText(L('Geschafft! 🎉', 'You made it! 🎉'), W / 2, 60);
        ctx.font = 'bold 14px Fredoka, sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(cur < LEVELS.length - 1 ? L('Drück „Nächstes Level ➜“', 'Press "Next level ➜"') : L('Alle Level geschafft!', 'All levels done!'), W / 2, 84);
      } else if(sim.car.done === 'fail' || (sim.car.falling && sim.car.t > 0)){
        ctx.fillStyle = '#FCA5A5'; ctx.font = 'bold 26px Fredoka, sans-serif';
        ctx.fillText(L('Eingestürzt! 💥', 'Collapsed! 💥'), W / 2, 60);
        ctx.font = 'bold 14px Fredoka, sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(L('Drück ✏️ Bauen und mach die Brücke stärker', 'Press ✏️ Build and make it stronger'), W / 2, 84);
      }
    }
    if(flash){
      flash.t++;
      ctx.globalAlpha = Math.min(1, (120 - flash.t) / 30);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 6, W, 26);
      ctx.fillStyle = flash.color; ctx.font = 'bold 15px Fredoka, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(flash.text, W / 2, 24); ctx.globalAlpha = 1;
      if(flash.t > 120) flash = null;
    }
  }
  function loop(){
    if(!alive) return;
    if(mode === 'test' && sim){
      const before = sim.car.done;
      stepSim(sim);
      if(!before && sim.car.done === 'win') onWin();
    }
    draw();
    loopId = requestAnimationFrame(loop);
  }

  window.__restartCurrent = () => goLevel(cur);
  goLevel(unlocked);
  loop();
  return () => { alive = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); };
}

