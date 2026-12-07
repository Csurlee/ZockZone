import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🔍 SUCH DAS ANDERE – Alle Bilder sind gleich … bis auf EINS! Finde es so schnell du kannst.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const START_ZEIT   = D(40, 30, 25);   // Sekunden am Anfang
const BONUS_ZEIT   = D(3, 2, 1.5);    // Sekunden extra pro gefundenem Bild
const STRAFE       = D(2, 3, 4);      // Sekunden Abzug bei falschem Klick
const MAX_GROESSE  = D(6, 7, 8);      // größtes Gitter (z. B. 7 = 7×7)
// Paare: [viele davon, das eine andere] – neue Paare einfach dazuschreiben!
const PAARE = [
  ['😀','😃'], ['😊','☺️'], ['🐶','🐕'], ['🐱','🐈'], ['🍎','🍅'], ['🌕','🌝'], ['⭐','🌟'], ['🍊','🍑'],
  ['🌲','🌳'], ['🐟','🐠'], ['🚗','🚙'], ['⚽','🏐'], ['🌸','💮'], ['🙂','🙃'], ['🐻','🐨'], ['🍪','🍩'],
  ['❄️','✳️'], ['🔵','🔷'], ['🐸','🐢'], ['🦁','🐯'], ['🍀','☘️'], ['🎈','🎀'], ['👀','👁️'], ['🐝','🐞'],
];
// ------------------------------------

export function build(){
  const scoreEl = hud([L('Gefunden', 'Found'),'odScore'], [L('Zeit', 'Time'),'odTime'], [L('Bestwert', 'Best'),'odBest']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; justify-content:center; align-items:center; width:360px; max-width:100%; height:360px;';
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid; gap:4px; width:100%; height:100%;';
  wrap.appendChild(grid);
  playerBody.append(scoreEl, wrap, mkHint(L('Klick auf das Bild, das anders ist. Jeder Treffer gibt Extra-Zeit, ein falscher Klick kostet Zeit!', 'Click the picture that is different. Each find gives extra time, a wrong click costs time!')));
  addLeaderboardUI('oddone', 'Such das Andere');
  const over = overMsg(wrap, '', start);
  let score, time, tick, best = 0, running, oddIdx, lastPair = -1;

  function start(){
    clearInterval(tick);
    score = 0; time = START_ZEIT; running = true;
    over.classList.remove('show');
    round();
    tick = setInterval(() => {
      if(!running) return;
      time = Math.max(0, time - 0.1); hudUpd();
      if(time <= 0) end();
    }, 100);
  }
  function round(){
    const n = Math.min(MAX_GROESSE, 3 + Math.floor(score / 3));
    let p; do { p = Math.floor(Math.random() * PAARE.length); } while(p === lastPair);
    lastPair = p;
    const [many, odd] = Math.random() < 0.5 ? PAARE[p] : [PAARE[p][1], PAARE[p][0]];
    oddIdx = Math.floor(Math.random() * n * n);
    grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    grid.innerHTML = '';
    const size = Math.floor(260 / n);
    for(let i = 0; i < n * n; i++){
      const b = document.createElement('button');
      b.textContent = i === oddIdx ? odd : many;
      b.style.cssText = `font-size:${size}px; line-height:1; background:#241C40; border:none; border-radius:8px; cursor:pointer; padding:0; display:flex; align-items:center; justify-content:center;`;
      b.onclick = () => pick(i, b);
      grid.appendChild(b);
    }
    hudUpd();
  }
  function pick(i, b){
    if(!running) return;
    if(i === oddIdx){
      score++; time += BONUS_ZEIT; sfx.coin?.(); round();
    } else {
      time = Math.max(0, time - STRAFE); sfx.miss?.();
      b.style.background = '#7F1D1D';
      setTimeout(() => { b.style.background = '#241C40'; }, 250);
      hudUpd();
      if(time <= 0) end();
    }
  }
  function end(){
    if(!running) return;
    running = false; clearInterval(tick);
    // das Richtige kurz zeigen
    const el = grid.children[oddIdx]; if(el) el.style.background = '#15803D';
    if(score > best) best = score;
    hudUpd(); sfx.lose?.();
    over.querySelector('div').textContent = L(`Zeit um! ${score} gefunden 🔍`, `Time up! ${score} found 🔍`);
    setTimeout(() => over.classList.add('show'), 700);
    window.zzSaveHighScore?.('oddone', 'Such das Andere', score);
  }
  function hudUpd(){
    document.getElementById('odScore').textContent = score;
    document.getElementById('odTime').textContent = Math.ceil(time);
    document.getElementById('odBest').textContent = best;
  }
  window.__restartCurrent = start;
  start();
  return () => { running = false; clearInterval(tick); };
}
