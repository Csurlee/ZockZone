import { sfx } from '../sfx.js';
import { overMsg, mkHint, mkButton, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🔷 HALMA – Bring alle deine Steine in die gegenüberliegende Ecke!
// Ein Stein zieht 1 Feld in jede Richtung – oder er SPRINGT über andere Steine, auch mehrmals hintereinander.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const COMPUTER_SCHLAU = D(0, 1, 2);      // 0 = zieht oft zufällig, 2 = denkt einen Zug weiter
const FARBE_DU        = '#3B82F6';       // deine Steine
const FARBE_GEGNER    = '#EF4444';       // Steine des Gegners
const N = 8;                             // Spielfeld 8×8
// ------------------------------------
const CAMP = 3;   // Ecke = alle Felder mit x + y <= 3 (10 Felder)
const inCampTL = (x, y) => x + y <= CAMP;                     // oben links
const inCampBR = (x, y) => (N - 1 - x) + (N - 1 - y) <= CAMP;  // unten rechts
// Spieler 1 startet unten rechts und will nach oben links, Spieler 2 umgekehrt
const startCamp = p => p === 1 ? inCampBR : inCampTL;
const goalCamp = p => p === 1 ? inCampTL : inCampBR;
const dist = (p, x, y) => p === 1 ? x + y : (N - 1 - x) + (N - 1 - y);
const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

function targets(b, x, y){
  const out = new Map();   // "x,y" -> true
  const p = b[y][x];
  const ok = (nx, ny) => nx >= 0 && ny >= 0 && nx < N && ny < N;
  for(const [dx, dy] of DIRS){ const nx = x + dx, ny = y + dy; if(ok(nx, ny) && !b[ny][nx]) out.set(nx + ',' + ny, 1); }
  const seen = new Set([x + ',' + y]), stack = [[x, y]];
  while(stack.length){
    const [cx, cy] = stack.pop();
    for(const [dx, dy] of DIRS){
      const mx = cx + dx, my = cy + dy, nx = cx + 2 * dx, ny = cy + 2 * dy;
      if(ok(nx, ny) && b[my][mx] && !b[ny][nx] && !seen.has(nx + ',' + ny)){ seen.add(nx + ',' + ny); out.set(nx + ',' + ny, 2); stack.push([nx, ny]); }
    }
  }
  // Wer schon im Ziel ist, darf es nicht mehr verlassen
  if(goalCamp(p)(x, y)) for(const k of [...out.keys()]){ const [a, c] = k.split(',').map(Number); if(!goalCamp(p)(a, c)) out.delete(k); }
  return [...out.keys()].map(k => k.split(',').map(Number));
}
function allMoves(b, p){
  const ms = [];
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) if(b[y][x] === p) for(const [tx, ty] of targets(b, x, y)) ms.push([x, y, tx, ty]);
  return ms;
}
function won(b, p){
  let mine = 0, full = true;
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) if(goalCamp(p)(x, y)){ if(!b[y][x]) full = false; else if(b[y][x] === p) mine++; }
  return full && mine > 0;
}
const applyM = (b, m) => { const n = b.map(r => r.slice()); n[m[3]][m[2]] = n[m[1]][m[0]]; n[m[1]][m[0]] = 0; return n; };

export function build(){
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:10px;';
  const modeRow = document.createElement('div'); modeRow.style.cssText = 'display:flex; gap:8px;';
  const cpuBtn = mkButton(L('🤖 Gegen Computer', '🤖 Vs computer'));
  const twoBtn = mkButton(L('👥 Zu zweit', '👥 Two players'), '#241C40', '#fff');
  modeRow.append(cpuBtn, twoBtn);
  const status = document.createElement('div'); status.style.cssText = 'font-family:Fredoka; font-weight:600; min-height:24px;';
  const board = document.createElement('div');
  board.style.cssText = `display:grid; grid-template-columns:repeat(${N}, 42px); grid-template-rows:repeat(${N}, 42px); gap:2px; background:#1E1836; padding:4px; border-radius:10px;`;
  wrap.append(modeRow, status, board);
  playerBody.append(wrap, mkHint(L('Klick einen deiner Steine und dann ein grünes Feld. Springen geht über jeden Stein – auch mehrmals! Ziel: die Ecke gegenüber.', 'Click one of your pieces, then a green square. You can jump over any piece – even several times! Goal: the opposite corner.')));
  const over = overMsg(wrap, '', start);
  let b, turn, sel, vsCpu = true, done, timer, last, moves;

  function start(){
    clearTimeout(timer);
    b = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => inCampBR(x, y) ? 1 : inCampTL(x, y) ? 2 : 0));
    turn = 1; sel = null; done = false; last = null; moves = 0;
    over.classList.remove('show');
    cpuBtn.style.opacity = vsCpu ? '1' : '.5'; twoBtn.style.opacity = vsCpu ? '.5' : '1';
    render();
  }
  function doMove(m){
    b = applyM(b, m); last = m; sel = null; moves++;
    sfx.place?.();
    if(won(b, turn)) return finish(turn);
    if(moves >= 300) return finish(0);
    turn = 3 - turn;
    if(!allMoves(b, turn).length){ turn = 3 - turn; }
    render();
    if(vsCpu && turn === 2) timer = setTimeout(cpuMove, 500);
  }
  function score(bb, p){ let s = 0; for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) if(bb[y][x] === p){ const d = dist(p, x, y); s -= d + (d > 6 ? (d - 6) * 1.5 : 0); } return s; }
  function cpuMove(){
    if(done) return;
    const ms = allMoves(b, 2).sort(() => Math.random() - 0.5);
    if(!ms.length) return;
    let best = ms[0], bv = -Infinity;
    for(const m of ms){
      const nb = applyM(b, m);
      if(won(nb, 2)){ best = m; break; }
      let v = score(nb, 2);
      if(COMPUTER_SCHLAU === 0) v += Math.random() * 6;
      if(COMPUTER_SCHLAU >= 2){
        let f = -Infinity;
        for(const m2 of allMoves(nb, 2)) f = Math.max(f, score(applyM(nb, m2), 2));
        v = v * 0.5 + f * 0.5;
      }
      if(v > bv){ bv = v; best = m; }
    }
    doMove(best);
  }
  function finish(w){
    done = true; render();
    const txt = w === 0 ? L('Unentschieden – zu viele Züge!', 'Draw – too many moves!')
      : vsCpu ? (w === 1 ? L('Du hast gewonnen! 🔷🎉', 'You won! 🔷🎉') : L('Der Computer hat gewonnen!', 'The computer won!'))
      : (w === 1 ? L('Blau gewinnt! 🎉', 'Blue wins! 🎉') : L('Rot gewinnt! 🎉', 'Red wins! 🎉'));
    (vsCpu && w === 2 ? sfx.lose : sfx.win)();
    over.querySelector('div').textContent = txt;
    timer = setTimeout(() => over.classList.add('show'), 700);
  }
  function click(x, y){
    if(done || (vsCpu && turn === 2)) return;
    if(sel && targets(b, sel[0], sel[1]).some(([tx, ty]) => tx === x && ty === y)){ doMove([sel[0], sel[1], x, y]); return; }
    sel = b[y][x] === turn ? [x, y] : null;
    render();
  }
  function render(){
    const who = turn === 1 ? L('🔵 Blau', '🔵 Blue') : L('🔴 Rot', '🔴 Red');
    status.textContent = done ? '' : who + L(' ist dran', ' to move') + (vsCpu ? (turn === 1 ? L(' (du)', ' (you)') : L(' (Computer)', ' (computer)')) : '');
    const tg = sel ? targets(b, sel[0], sel[1]) : [];
    board.innerHTML = '';
    for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){
      const d = document.createElement('div');
      const camp = inCampTL(x, y) ? 'rgba(239,68,68,0.18)' : inCampBR(x, y) ? 'rgba(59,130,246,0.18)' : '';
      d.style.cssText = `display:flex; align-items:center; justify-content:center; cursor:pointer; border-radius:6px; background:${(x + y) % 2 ? '#2E2650' : '#352C5C'};`;
      if(camp) d.style.background = `linear-gradient(${camp},${camp}), ${(x + y) % 2 ? '#2E2650' : '#352C5C'}`;
      const isLast = last && ((last[0] === x && last[1] === y) || (last[2] === x && last[3] === y));
      if(isLast) d.style.boxShadow = 'inset 0 0 0 2px rgba(250,204,21,0.7)';
      if(b[y][x]){
        const s = document.createElement('div');
        s.style.cssText = `width:30px; height:30px; border-radius:50%; background:${b[y][x] === 1 ? FARBE_DU : FARBE_GEGNER}; box-shadow:inset -3px -4px 0 rgba(0,0,0,0.3);${sel && sel[0] === x && sel[1] === y ? ' outline:3px solid #C6FF3D; outline-offset:2px;' : ''}`;
        d.appendChild(s);
      }
      if(tg.some(([tx, ty]) => tx === x && ty === y)){ const dot = document.createElement('div'); dot.style.cssText = 'width:14px; height:14px; border-radius:50%; background:#22C55E;'; d.appendChild(dot); }
      d.onclick = () => click(x, y);
      board.appendChild(d);
    }
  }
  cpuBtn.onclick = () => { vsCpu = true; start(); };
  twoBtn.onclick = () => { vsCpu = false; start(); };
  window.__restartCurrent = start;
  start();
  return () => clearTimeout(timer);
}
