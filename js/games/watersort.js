import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🧪 FARBEN SORTIEREN – Gieß die Farben so um, dass in jedem Glas nur noch EINE Farbe ist.
// Du darfst nur auf die gleiche Farbe gießen – oder in ein leeres Glas.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const FARBEN_ANZAHL = D(4, 6, 8);   // wie viele Farben
const LEERE_GLAESER = 2;            // wie viele leere Gläser es gibt
const HOEHE         = 4;            // wie viele Schichten in ein Glas passen
const FARBEN = ['#EF4444', '#3B82F6', '#22C55E', '#FACC15', '#A855F7', '#F97316', '#EC4899', '#14B8A6', '#94A3B8', '#84CC16'];
// ------------------------------------

// Darf man von Glas a nach Glas b gießen?
const canPour = (t, a, b) => a !== b && t[a].length && t[b].length < HOEHE && (!t[b].length || t[b][t[b].length - 1] === t[a][t[a].length - 1]);
function pour(t, a, b){
  const n = t.map(x => x.slice()), c = n[a][n[a].length - 1];
  while(n[a].length && n[a][n[a].length - 1] === c && n[b].length < HOEHE) n[b].push(n[a].pop());
  return n;
}
const solvedT = t => t.every(x => !x.length || (x.length === HOEHE && x.every(c => c === x[0])));
// Kleiner Löser: probiert Züge aus und merkt sich schon gesehene Stellungen
function solvable(start, limit = 60000){
  const seen = new Set(), stack = [start]; let n = 0;
  const key = t => t.map(x => x.join('')).sort().join('|');
  while(stack.length && n < limit){
    const t = stack.pop(); n++;
    if(solvedT(t)) return true;
    const k = key(t); if(seen.has(k)) continue; seen.add(k);
    for(let a = 0; a < t.length; a++) for(let b = 0; b < t.length; b++){
      if(!canPour(t, a, b)) continue;
      // nutzlos: ein einfarbiges Glas in ein leeres Glas gießen
      if(!t[b].length && t[a].every(c => c === t[a][0])) continue;
      stack.push(pour(t, a, b));
    }
  }
  return false;
}

export function build(){
  const scoreEl = hud([L('Gelöst', 'Solved'),'wsSolved'], [L('Züge', 'Moves'),'wsMoves']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:12px; min-height:300px; width:100%; max-width:480px;';
  const shelf = document.createElement('div'); shelf.style.cssText = 'display:flex; flex-wrap:wrap; gap:12px; justify-content:center; padding:16px 8px;';
  const row = document.createElement('div'); row.style.cssText = 'display:flex; gap:8px;';
  const undoBtn = mkButton(L('↶ Zurück', '↶ Undo'), '#241C40', '#fff'), resetBtn = mkButton(L('⟲ Von vorn', '⟲ Restart'), '#241C40', '#fff'), newBtn = mkButton(L('🎲 Neues Rätsel', '🎲 New puzzle'));
  row.append(undoBtn, resetBtn, newBtn);
  wrap.append(shelf, row);
  playerBody.append(scoreEl, wrap, mkHint(L('Klick ein Glas an und dann das Glas, in das du gießen willst. Ziel: jedes Glas nur eine Farbe!', 'Click a glass, then the glass to pour into. Goal: one colour per glass!')));
  const over = overMsg(wrap, '', newPuzzle);
  let tubes, startTubes, hist, sel, moves, solvedCount = 0, done;

  function newPuzzle(){
    for(let tries = 0; tries < 30; tries++){
      const balls = [];
      for(let c = 0; c < FARBEN_ANZAHL; c++) for(let i = 0; i < HOEHE; i++) balls.push(c);
      balls.sort(() => Math.random() - 0.5);
      const t = [];
      for(let c = 0; c < FARBEN_ANZAHL; c++) t.push(balls.slice(c * HOEHE, c * HOEHE + HOEHE));
      for(let e = 0; e < LEERE_GLAESER; e++) t.push([]);
      if(solvedT(t)) continue;
      startTubes = t;
      if(solvable(t)) break;
    }
    restart();
  }
  function restart(){
    tubes = startTubes.map(x => x.slice()); hist = []; sel = null; moves = 0; done = false;
    over.classList.remove('show');
    render();
  }
  function click(i){
    if(done) return;
    if(sel === null){ if(tubes[i].length){ sel = i; sfx.pop?.(); } render(); return; }
    if(sel === i){ sel = null; render(); return; }
    if(canPour(tubes, sel, i)){
      hist.push(tubes); tubes = pour(tubes, sel, i); moves++; sel = null; sfx.place?.();
      if(solvedT(tubes)){ done = true; solvedCount++; sfx.win(); over.querySelector('div').textContent = L(`Geschafft in ${moves} Zügen! 🧪🎉`, `Solved in ${moves} moves! 🧪🎉`); over.querySelector('button').textContent = L('Nächstes Rätsel', 'Next puzzle'); setTimeout(() => over.classList.add('show'), 500); }
    } else { sfx.miss?.(); sel = tubes[i].length ? i : null; }
    render();
  }
  function render(){
    document.getElementById('wsSolved').textContent = solvedCount;
    document.getElementById('wsMoves').textContent = moves;
    shelf.innerHTML = '';
    tubes.forEach((t, i) => {
      const g = document.createElement('div');
      const full = t.length === HOEHE && t.every(c => c === t[0]);
      g.style.cssText = `width:40px; height:${HOEHE * 34 + 10}px; border:3px solid ${full ? '#C6FF3D' : 'rgba(255,255,255,0.7)'}; border-top:none; border-radius:0 0 20px 20px; display:flex; flex-direction:column-reverse; padding:3px; box-sizing:border-box; cursor:pointer; gap:2px; overflow:hidden; transition:transform .15s; background:rgba(255,255,255,0.06);`;
      if(sel === i) g.style.transform = 'translateY(-14px)';
      t.forEach((c, k) => { const l = document.createElement('div'); l.style.cssText = `height:32px; background:${FARBEN[c]}; flex-shrink:0; ${k === 0 ? 'border-radius:0 0 15px 15px;' : ''}`; g.appendChild(l); });
      g.onclick = () => click(i);
      shelf.appendChild(g);
    });
  }
  undoBtn.onclick = () => { const h = hist.pop(); if(h && !done){ tubes = h; moves = Math.max(0, moves - 1); sel = null; render(); } };
  resetBtn.onclick = restart;
  newBtn.onclick = newPuzzle;
  const kd = e => { if(e.key === 'z' || e.key === 'Z' || e.key === 'Backspace'){ e.preventDefault(); undoBtn.onclick(); } };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = restart;
  newPuzzle();
  return () => document.removeEventListener('keydown', kd);
}
