import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🥤 HÜTCHENSPIEL – Unter einem Becher liegt die Kugel. Die Becher werden vertauscht …
// Behalte den richtigen Becher im Auge und klick ihn an!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const BECHER       = D(3, 3, 4);        // wie viele Becher
const START_TAUSCH = D(4, 6, 8);        // wie oft am Anfang getauscht wird
const START_DAUER  = D(34, 26, 20);     // wie lange ein Tausch dauert (Bilder; kleiner = schneller)
const LEBEN        = 3;
// ------------------------------------
const W = 420, H = 260, CY = 170;

export function build(){
  const scoreEl = hud([L('Runde', 'Round'),'shRound'], [L('Leben', 'Lives'),'shLives'], [L('Bestwert', 'Best'),'shBest']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Merk dir, unter welchem Becher die Kugel liegt. Nach dem Mischen: klick den Becher (oder drück 1–4).', 'Remember which cup hides the ball. After the shuffle: click the cup (or press 1–4).')));
  addLeaderboardUI('shellgame', 'Hütchenspiel');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  // slot[i] = an welcher Stelle Becher i gerade steht; ball = welcher Becher die Kugel hat
  let slot, ball, phase, t, swaps, swapIdx, cur, dur, round, lives, best = 0, lift, picked, loopId, running, msg;

  const slotX = s => W / (BECHER + 1) * (s + 1);
  function start(){
    round = 0; lives = LEBEN; running = true;
    over.classList.remove('show');
    nextRound();
    cancelAnimationFrame(loopId); loop();
  }
  function nextRound(){
    round++;
    slot = Array.from({ length: BECHER }, (_, i) => i);
    ball = Math.floor(Math.random() * BECHER);
    const n = START_TAUSCH + round;
    dur = Math.max(8, START_DAUER - round * 2);
    swaps = [];
    for(let i = 0; i < n; i++){ let a = Math.floor(Math.random() * BECHER), b; do { b = Math.floor(Math.random() * BECHER); } while(b === a); swaps.push([a, b]); }
    phase = 'show'; t = 0; lift = 1; picked = null; msg = '';
    hudUpd();
  }
  function loop(){
    if(!running) return;
    t++;
    if(phase === 'show'){ lift = t < 60 ? 1 : Math.max(0, 1 - (t - 60) / 15); if(t > 80){ phase = 'shuffle'; swapIdx = 0; t = 0; } }
    else if(phase === 'shuffle'){
      if(t >= dur){
        const [a, b] = swaps[swapIdx];
        // Becher an den Stellen a und b tauschen ihre Plätze
        const ia = slot.indexOf(a), ib = slot.indexOf(b); slot[ia] = b; slot[ib] = a;
        swapIdx++; t = 0; sfx.pop?.();
        if(swapIdx >= swaps.length){ phase = 'pick'; msg = L('Wo ist die Kugel?', 'Where is the ball?'); }
      }
    } else if(phase === 'reveal'){
      lift = Math.min(1, t / 15);
      if(t > 90){
        if(lives <= 0) return end();
        nextRound();
      }
    }
    draw();
    loopId = requestAnimationFrame(loop);
  }
  function pick(s){
    if(phase !== 'pick') return;
    const cup = slot.indexOf(s);
    picked = cup; phase = 'reveal'; t = 0;
    if(cup === ball){ msg = L('Richtig! 🎉', 'Correct! 🎉'); sfx.coin?.(); if(round > best) best = round; }
    else { lives--; msg = L('Leider falsch!', 'Wrong!'); sfx.miss?.(); }
    hudUpd();
  }
  function end(){
    running = false; sfx.lose?.();
    const score = round - 1;
    if(score > best) best = score;
    hudUpd();
    over.querySelector('div').textContent = L(`Du hast ${score} Runden geschafft! 🥤`, `You made it through ${score} rounds! 🥤`);
    over.classList.add('show');
    window.zzSaveHighScore?.('shellgame', 'Hütchenspiel', score);
  }
  function hudUpd(){
    document.getElementById('shRound').textContent = round;
    document.getElementById('shLives').textContent = '❤️'.repeat(Math.max(0, lives)) || '0';
    document.getElementById('shBest').textContent = best;
  }
  // x-Position eines Bechers – während eines Tauschs auf einem Bogen
  function cupPos(i){
    const s = slot[i];
    if(phase === 'shuffle' && swaps[swapIdx]){
      const [a, b] = swaps[swapIdx], k = Math.min(1, t / dur), e = k * k * (3 - 2 * k);
      if(s === a){ return { x: slotX(a) + (slotX(b) - slotX(a)) * e, y: CY - Math.sin(e * Math.PI) * 30 }; }
      if(s === b){ return { x: slotX(b) + (slotX(a) - slotX(b)) * e, y: CY + Math.sin(e * Math.PI) * 30 }; }
    }
    return { x: slotX(s), y: CY };
  }
  function draw(){
    ctx.fillStyle = '#7F1D1D'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#166534'; ctx.beginPath(); ctx.ellipse(W / 2, CY + 20, W / 2 - 10, 70, 0, 0, 7); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for(let i = 0; i < BECHER; i++){
      const p = cupPos(i);
      const up = (phase === 'show' || (phase === 'reveal' && (i === picked || i === ball))) ? lift * 46 : 0;
      if(i === ball && up > 4){ ctx.fillStyle = '#FACC15'; ctx.beginPath(); ctx.arc(p.x, p.y + 18, 11, 0, 7); ctx.fill(); ctx.fillStyle = '#FEF9C3'; ctx.beginPath(); ctx.arc(p.x - 3, p.y + 15, 4, 0, 7); ctx.fill(); }
      const cy = p.y - up;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 30, 34, 8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2563EB';
      ctx.beginPath(); ctx.moveTo(p.x - 34, cy + 28); ctx.lineTo(p.x - 22, cy - 34); ctx.lineTo(p.x + 22, cy - 34); ctx.lineTo(p.x + 34, cy + 28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1D4ED8'; ctx.fillRect(p.x - 30, cy + 10, 60, 7);
      ctx.fillStyle = '#93C5FD'; ctx.fillRect(p.x - 18, cy - 26, 6, 40);
      if(phase === 'pick'){ ctx.fillStyle = '#fff'; ctx.font = 'bold 16px Fredoka, sans-serif'; ctx.fillText(slot[i] + 1, p.x, cy - 48); }
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Fredoka, sans-serif';
    ctx.fillText(phase === 'show' ? L('Hier ist die Kugel – pass gut auf!', 'Here is the ball – watch closely!') : phase === 'shuffle' ? L('Mischen …', 'Shuffling …') : msg, W / 2, 34);
  }
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    let bestS = 0, bd = Infinity;
    for(let s = 0; s < BECHER; s++){ const d = Math.abs(x - slotX(s)); if(d < bd){ bd = d; bestS = s; } }
    pick(bestS);
  });
  const kd = e => { const n = parseInt(e.key, 10); if(n >= 1 && n <= BECHER){ e.preventDefault(); pick(n - 1); } };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); };
}
