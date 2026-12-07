import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, playerBody } from '../core.js';

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 📦 KISTENSCHIEBER – Schieb alle Kisten auf die Zielfelder! Du kannst Kisten nur SCHIEBEN, nicht ziehen.
// Tipp: Eine Kiste in einer Ecke bekommst du nie wieder heraus.
// ---------- 🛠️ LUKI-ECKE ----------
// Eigene Level bauen: # = Wand, . = Ziel, $ = Kiste, @ = du, * = Kiste auf Ziel, + = du auf Ziel
// Achte darauf, dass es genauso viele Kisten wie Ziele gibt!
const LEVELS = [
  ['#######',
   '#@ $ .#',
   '#######'],
  ['######',
   '#    #',
   '# $$ #',
   '#@#..#',
   '######'],
  ['#######',
   '#.    #',
   '#.$$ @#',
   '#  #  #',
   '#######'],
  [' ####',
   '##  ####',
   '#  $   #',
   '# #  # #',
   '# . $@ #',
   '###.####',
   '  ###'],
  ['#######',
   '#     #',
   '# $.$ #',
   '# .@. #',
   '# $.$ #',
   '#     #',
   '#######'],
  ['########',
   '#  .   #',
   '# #$## #',
   '# $ @  #',
   '## . $.#',
   ' #   ###',
   ' #####'],
  ['#########',
   '#   #   #',
   '# $ . $ #',
   '#  #@#  #',
   '# $ . $ #',
   '#.  #  .#',
   '#########'],
  ['  #####',
   '###   #',
   '#.@$  #',
   '### $.#',
   '#.##$ #',
   '# # . ##',
   '#$ *$$.#',
   '#   .  #',
   '########'],
];
// ------------------------------------
const KEY = 'zz_boxpush';
const CELL = 40;

export function build(){
  const scoreEl = hud([L('Level', 'Level'),'bpLevel'], [L('Schritte', 'Moves'),'bpMoves'], [L('Kisten', 'Boxes'),'bpBoxes']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = 9 * CELL; canvas.height = 9 * CELL;
  wrap.appendChild(canvas);
  const row = document.createElement('div'); row.style.cssText = 'display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:8px;';
  const prevBtn = mkButton('◀', '#241C40', '#fff'), undoBtn = mkButton(L('↶ Zurück', '↶ Undo'), '#241C40', '#fff');
  const resetBtn = mkButton(L('⟲ Neu', '⟲ Reset'), '#241C40', '#fff'), nextBtn = mkButton('▶', '#241C40', '#fff');
  row.append(prevBtn, undoBtn, resetBtn, nextBtn);
  const pad = document.createElement('div'); pad.style.cssText = 'display:grid; grid-template-columns:repeat(3, 52px); gap:6px; margin-top:8px;';
  const arrows = {};
  [['', null], ['⬆️', [0, -1]], ['', null], ['⬅️', [-1, 0]], ['⬇️', [0, 1]], ['➡️', [1, 0]]].forEach(([t, d]) => {
    const b = document.createElement(t ? 'button' : 'div');
    if(t){ b.textContent = t; b.style.cssText = 'height:46px; font-size:22px; border:none; border-radius:10px; background:#241C40; cursor:pointer; touch-action:manipulation;'; b.onclick = () => move(d[0], d[1]); arrows[t] = b; }
    pad.appendChild(b);
  });
  playerBody.append(scoreEl, wrap, row, pad, mkHint(L('Pfeiltasten/WASD oder Wischen bewegen dich. Z = zurück, R = Level neu.', 'Arrow keys/WASD or swipe to move. Z = undo, R = restart level.')));
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', () => { if(level < LEVELS.length - 1) level++; load(); });
  let level = 0, walls, goals, boxes, me, moves, hist, won, W, H, solved = 0;
  try { solved = Math.min(LEVELS.length, parseInt(localStorage.getItem(KEY), 10) || 0); } catch {}
  level = Math.min(solved, LEVELS.length - 1);

  function load(){
    const rows = LEVELS[level];
    H = rows.length; W = Math.max(...rows.map(r => r.length));
    walls = new Set(); goals = new Set(); boxes = new Set(); moves = 0; hist = []; won = false;
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const k = x + ',' + y;
      if(ch === '#') walls.add(k);
      if(ch === '.' || ch === '*' || ch === '+') goals.add(k);
      if(ch === '$' || ch === '*') boxes.add(k);
      if(ch === '@' || ch === '+') me = [x, y];
    }));
    canvas.width = W * CELL; canvas.height = H * CELL;
    over.classList.remove('show');
    draw();
  }
  function move(dx, dy){
    if(won) return;
    const nx = me[0] + dx, ny = me[1] + dy, nk = nx + ',' + ny;
    if(walls.has(nk)) return;
    if(boxes.has(nk)){
      const bk = (nx + dx) + ',' + (ny + dy);
      if(walls.has(bk) || boxes.has(bk)) return;
      hist.push({ me: [...me], boxes: new Set(boxes) });
      boxes.delete(nk); boxes.add(bk);
      sfx.place?.();
    } else hist.push({ me: [...me], boxes: new Set(boxes) });
    me = [nx, ny]; moves++;
    if([...boxes].every(b => goals.has(b))) win();
    draw();
  }
  function undo(){ const h = hist.pop(); if(!h || won) return; me = h.me; boxes = h.boxes; moves = Math.max(0, moves - 1); draw(); }
  function win(){
    won = true; sfx.win();
    if(level + 1 > solved){ solved = level + 1; try { localStorage.setItem(KEY, String(solved)); } catch {} }
    over.querySelector('div').textContent = level < LEVELS.length - 1
      ? L(`Level ${level + 1} geschafft! 📦 (${moves} Schritte)`, `Level ${level + 1} solved! 📦 (${moves} moves)`)
      : L('Alle Level geschafft! Du bist ein Kisten-Profi! 🏆', 'All levels solved! You are a box pro! 🏆');
    over.querySelector('button').textContent = level < LEVELS.length - 1 ? L('Nächstes Level ▶', 'Next level ▶') : L('Nochmal', 'Again');
    setTimeout(() => { if(won) over.classList.add('show'); }, 400);
  }
  function draw(){
    document.getElementById('bpLevel').textContent = (level + 1) + '/' + LEVELS.length;
    document.getElementById('bpMoves').textContent = moves;
    document.getElementById('bpBoxes').textContent = [...boxes].filter(b => goals.has(b)).length + '/' + boxes.size;
    prevBtn.style.opacity = level > 0 ? '1' : '.4';
    nextBtn.style.opacity = level < solved && level < LEVELS.length - 1 ? '1' : '.4';
    ctx.fillStyle = '#14101F'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
      const k = x + ',' + y, px = x * CELL, py = y * CELL;
      if(walls.has(k)){
        ctx.fillStyle = '#7C2D12'; ctx.fillRect(px, py, CELL, CELL);
        ctx.strokeStyle = '#431407'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, CELL / 2 - 1, CELL / 2 - 2); ctx.strokeRect(px + CELL / 2, py + 1, CELL / 2 - 1, CELL / 2 - 2);
        ctx.strokeRect(px + 1, py + CELL / 2, CELL - 2, CELL / 2 - 1);
        continue;
      }
      if(!insideRoom(x, y)) continue;
      ctx.fillStyle = (x + y) % 2 ? '#3F3A56' : '#46405F'; ctx.fillRect(px, py, CELL, CELL);
      if(goals.has(k)){ ctx.strokeStyle = '#FACC15'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px + CELL / 2, py + CELL / 2, 9, 0, 7); ctx.stroke(); }
    }
    for(const b of boxes){
      const [x, y] = b.split(',').map(Number), px = x * CELL, py = y * CELL, on = goals.has(b);
      ctx.fillStyle = on ? '#16A34A' : '#D97706'; ctx.fillRect(px + 4, py + 4, CELL - 8, CELL - 8);
      ctx.strokeStyle = on ? '#14532D' : '#78350F'; ctx.lineWidth = 3; ctx.strokeRect(px + 4, py + 4, CELL - 8, CELL - 8);
      ctx.beginPath(); ctx.moveTo(px + 6, py + 6); ctx.lineTo(px + CELL - 6, py + CELL - 6); ctx.moveTo(px + CELL - 6, py + 6); ctx.lineTo(px + 6, py + CELL - 6); ctx.stroke();
    }
    ctx.font = '28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🧑', me[0] * CELL + CELL / 2, me[1] * CELL + CELL / 2 + 1);
  }
  // Boden nur dort zeichnen, wo man hinkommen kann (innerhalb der Mauern)
  function insideRoom(x, y){
    const rows = LEVELS[level], r = rows[y] || '';
    const first = r.indexOf('#'), lastW = r.lastIndexOf('#');
    return x > first && x < lastW;
  }
  const kd = e => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[e.key];
    if(m){ e.preventDefault(); move(m[0], m[1]); }
    else if(e.key === 'z' || e.key === 'Z' || e.key === 'Backspace'){ e.preventDefault(); undo(); }
    else if(e.key === 'r' || e.key === 'R'){ load(); }
  };
  let sx = null, sy = null;
  canvas.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  canvas.addEventListener('pointerup', e => {
    if(sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if(Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    Math.abs(dx) > Math.abs(dy) ? move(Math.sign(dx), 0) : move(0, Math.sign(dy));
  });
  canvas.style.touchAction = 'none';
  undoBtn.onclick = undo; resetBtn.onclick = load;
  prevBtn.onclick = () => { if(level > 0){ level--; load(); } };
  nextBtn.onclick = () => { if(level < solved && level < LEVELS.length - 1){ level++; load(); } };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = load;
  load();
  return () => document.removeEventListener('keydown', kd);
}
