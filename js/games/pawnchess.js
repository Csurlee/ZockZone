import { sfx } from '../sfx.js';
import { overMsg, mkHint, mkButton, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// ♟️ BAUERNSCHACH – Schach nur mit Bauern! Wer zuerst die andere Seite erreicht, gewinnt.
// Bauern ziehen 1 Feld nach vorn (am Anfang auch 2) und schlagen schräg nach vorn.
// Wer nicht mehr ziehen kann, verliert.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const COMPUTER_TIEFE = D(1, 3, 4);    // wie weit der Computer vorausdenkt (Züge)
const GROESSE        = 8;             // Spielfeld 8×8
const FELD_HELL      = '#F0D9B5';
const FELD_DUNKEL    = '#B58863';
// ------------------------------------
const N = GROESSE;

// Weiß (1) zieht nach oben (Reihe kleiner), Schwarz (-1) nach unten
function movesOf(b, p){
  const out = [], dir = p === 1 ? -1 : 1, startRow = p === 1 ? N - 2 : 1;
  for(let r = 0; r < N; r++) for(let c = 0; c < N; c++){
    if(b[r][c] !== p) continue;
    const r1 = r + dir;
    if(r1 < 0 || r1 >= N) continue;
    if(b[r1][c] === 0){
      out.push([r, c, r1, c]);
      const r2 = r + 2 * dir;
      if(r === startRow && b[r2][c] === 0) out.push([r, c, r2, c]);
    }
    for(const dc of [-1, 1]){ const c1 = c + dc; if(c1 >= 0 && c1 < N && b[r1][c1] === -p) out.push([r, c, r1, c1]); }
  }
  return out;
}
const apply = (b, m) => { const n = b.map(row => row.slice()); n[m[2]][m[3]] = n[m[0]][m[1]]; n[m[0]][m[1]] = 0; return n; };
function winner(b, toMove){
  if(b[0].includes(1)) return 1;
  if(b[N - 1].includes(-1)) return -1;
  if(!movesOf(b, toMove).length) return -toMove;
  return 0;
}
// Bewertung aus Sicht von Schwarz (Computer)
function evaluate(b){
  let s = 0;
  for(let r = 0; r < N; r++) for(let c = 0; c < N; c++){
    if(b[r][c] === -1) s += 10 + r * r * 0.6;
    else if(b[r][c] === 1) s -= 10 + (N - 1 - r) * (N - 1 - r) * 0.6;
  }
  return s;
}
function search(b, depth, p, alpha, beta){
  const w = winner(b, p);
  if(w) return w === -1 ? 1000 + depth : -1000 - depth;
  if(depth === 0) return evaluate(b);
  const ms = movesOf(b, p);
  if(p === -1){
    let best = -Infinity;
    for(const m of ms){ best = Math.max(best, search(apply(b, m), depth - 1, 1, alpha, beta)); alpha = Math.max(alpha, best); if(alpha >= beta) break; }
    return best;
  }
  let best = Infinity;
  for(const m of ms){ best = Math.min(best, search(apply(b, m), depth - 1, -1, alpha, beta)); beta = Math.min(beta, best); if(alpha >= beta) break; }
  return best;
}

export function build(){
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:10px;';
  const modeRow = document.createElement('div'); modeRow.style.cssText = 'display:flex; gap:8px;';
  const cpuBtn = mkButton(L('🤖 Gegen Computer', '🤖 Vs computer'));
  const twoBtn = mkButton(L('👥 Zu zweit', '👥 Two players'), '#241C40', '#fff');
  modeRow.append(cpuBtn, twoBtn);
  const status = document.createElement('div'); status.style.cssText = 'font-family:Fredoka; font-weight:600; min-height:24px;';
  const board = document.createElement('div');
  board.style.cssText = `display:grid; grid-template-columns:repeat(${N}, 44px); grid-template-rows:repeat(${N}, 44px); border:4px solid #5C3A1E; border-radius:6px;`;
  wrap.append(modeRow, status, board);
  playerBody.append(wrap, mkHint(L('Klick einen weißen Bauern und dann das Zielfeld. Grüne Punkte zeigen, wohin er darf.', 'Click a white pawn and then the target square. Green dots show where it can go.')));
  const over = overMsg(wrap, '', start);
  let b, turn, sel, vsCpu = true, done, timer, last;

  function start(){
    clearTimeout(timer);
    b = Array.from({ length: N }, (_, r) => Array(N).fill(r === 1 ? -1 : r === N - 2 ? 1 : 0));
    turn = 1; sel = null; done = false; last = null;
    over.classList.remove('show');
    cpuBtn.style.opacity = vsCpu ? '1' : '.5'; twoBtn.style.opacity = vsCpu ? '.5' : '1';
    render();
  }
  function doMove(m){
    const capture = b[m[2]][m[3]] !== 0;
    b = apply(b, m); last = m; sel = null;
    capture ? sfx.hit?.() : sfx.place?.();
    turn = -turn;
    const w = winner(b, turn);
    if(w){ finish(w); return; }
    render();
    if(vsCpu && turn === -1) timer = setTimeout(cpuMove, 450);
  }
  function cpuMove(){
    if(done) return;
    const ms = movesOf(b, -1).sort(() => Math.random() - 0.5);
    let best = null, bestV = -Infinity;
    for(const m of ms){
      const v = search(apply(b, m), COMPUTER_TIEFE - 1, 1, -Infinity, Infinity) + Math.random() * D(8, 0.5, 0.1);
      if(v > bestV){ bestV = v; best = m; }
    }
    if(best) doMove(best);
  }
  function finish(w){
    done = true; render();
    const txt = vsCpu ? (w === 1 ? L('Du hast gewonnen! ♟️🎉', 'You won! ♟️🎉') : L('Der Computer hat gewonnen!', 'The computer won!'))
                      : (w === 1 ? L('Weiß gewinnt! 🎉', 'White wins! 🎉') : L('Schwarz gewinnt! 🎉', 'Black wins! 🎉'));
    (vsCpu && w === -1 ? sfx.lose : sfx.win)();
    over.querySelector('div').textContent = txt;
    timer = setTimeout(() => over.classList.add('show'), 600);
  }
  function click(r, c){
    if(done || (vsCpu && turn === -1)) return;
    if(sel){
      const m = movesOf(b, turn).find(m => m[0] === sel[0] && m[1] === sel[1] && m[2] === r && m[3] === c);
      if(m){ doMove(m); return; }
    }
    sel = b[r][c] === turn ? [r, c] : null;
    render();
  }
  function render(){
    status.textContent = done ? '' : turn === 1 ? L('⚪ Weiß ist dran', '⚪ White to move') + (vsCpu ? L(' (du)', ' (you)') : '') : L('⚫ Schwarz ist dran', '⚫ Black to move') + (vsCpu ? L(' (Computer denkt …)', ' (computer thinking …)') : '');
    const targets = sel ? movesOf(b, turn).filter(m => m[0] === sel[0] && m[1] === sel[1]) : [];
    board.innerHTML = '';
    for(let r = 0; r < N; r++) for(let c = 0; c < N; c++){
      const d = document.createElement('div');
      const isLast = last && ((last[0] === r && last[1] === c) || (last[2] === r && last[3] === c));
      d.style.cssText = `display:flex; align-items:center; justify-content:center; cursor:pointer; position:relative; font-size:32px; line-height:1; background:${(r + c) % 2 ? FELD_DUNKEL : FELD_HELL};`;
      if(isLast) d.style.boxShadow = 'inset 0 0 0 3px rgba(250,204,21,0.7)';
      if(sel && sel[0] === r && sel[1] === c) d.style.boxShadow = 'inset 0 0 0 3px #22C55E';
      if(b[r][c]){
        const s = document.createElement('span');
        s.textContent = '♟';
        s.style.cssText = b[r][c] === 1 ? 'color:#fff; text-shadow:0 0 2px #000, 0 0 2px #000;' : 'color:#111; text-shadow:0 0 2px #fff;';
        d.appendChild(s);
      }
      if(targets.some(m => m[2] === r && m[3] === c)){
        const dot = document.createElement('div');
        dot.style.cssText = `position:absolute; width:14px; height:14px; border-radius:50%; background:rgba(34,197,94,0.85);${b[r][c] ? ' width:36px; height:36px; background:none; border:3px solid rgba(34,197,94,0.85);' : ''}`;
        d.appendChild(dot);
      }
      d.onclick = () => click(r, c);
      board.appendChild(d);
    }
  }
  cpuBtn.onclick = () => { vsCpu = true; start(); };
  twoBtn.onclick = () => { vsCpu = false; start(); };
  window.__restartCurrent = start;
  start();
  return () => clearTimeout(timer);
}
