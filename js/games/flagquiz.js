import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🏳️ FLAGGEN-QUIZ – Welches Land hat diese Flagge? Wähle die richtige Antwort!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const FRAGEN      = 15;                // wie viele Flaggen pro Runde
const ANTWORTEN   = D(3, 4, 6);        // wie viele Antworten zur Auswahl
const ZEIT        = D(15, 10, 6);      // Sekunden pro Flagge
// Länder-Kürzel: neue Kürzel einfach dazuschreiben (zwei Großbuchstaben, z. B. 'LU' für Luxemburg)
const LAENDER = ['DE','AT','CH','FR','IT','ES','PT','GB','IE','NL','BE','LU','DK','SE','NO','FI','IS','PL','CZ','SK',
  'HU','HR','SI','RO','BG','GR','TR','UA','RU','US','CA','MX','BR','AR','CL','CO','PE','JP','CN','KR','IN','TH',
  'VN','ID','PH','AU','NZ','ZA','EG','MA','NG','KE','SA','AE','IL','JM','CU','EE','LV','LT','RS','AL','MT','CY'];
// ------------------------------------

const flagge = c => String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
function landName(c){
  try { return new Intl.DisplayNames([L('de', 'en')], { type: 'region' }).of(c); } catch { return c; }
}

export function build(){
  const scoreEl = hud([L('Punkte', 'Points'),'fqScore'], [L('Frage', 'Question'),'fqNum'], [L('Zeit', 'Time'),'fqTime']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; gap:14px; align-items:center; width:100%; max-width:460px; min-height:340px; padding:10px; box-sizing:border-box;';
  const flagEl = document.createElement('div');
  flagEl.style.cssText = "font-size:120px; line-height:1.1; font-family:'ZZ Flags','Inter',sans-serif;";
  const bar = document.createElement('div'); bar.style.cssText = 'width:100%; height:8px; background:#241C40; border-radius:4px; overflow:hidden;';
  const barIn = document.createElement('div'); barIn.style.cssText = 'height:100%; width:100%; background:#C6FF3D; transition:width .1s linear;';
  bar.appendChild(barIn);
  const answers = document.createElement('div'); answers.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:10px; width:100%;';
  wrap.append(flagEl, bar, answers);
  playerBody.append(scoreEl, wrap, mkHint(L('Klick auf das richtige Land oder drück die Zahl 1–6. Schnelle Antworten geben mehr Punkte!', 'Click the right country or press 1–6. Fast answers give more points!')));
  addLeaderboardUI('flagquiz', 'Flaggen-Quiz');
  const over = overMsg(wrap, '', start);
  let order, idx, score, correct, timeLeft, tick, locked, buttons, wait;

  function start(){
    clearInterval(tick); clearTimeout(wait);
    order = [...LAENDER].sort(() => Math.random() - 0.5).slice(0, FRAGEN);
    idx = 0; score = 0; correct = 0;
    over.classList.remove('show');
    next();
  }
  function next(){
    if(idx >= order.length) return finish();
    const right = order[idx];
    const wrong = LAENDER.filter(c => c !== right).sort(() => Math.random() - 0.5).slice(0, ANTWORTEN - 1);
    const opts = [right, ...wrong].sort(() => Math.random() - 0.5);
    flagEl.textContent = flagge(right);
    answers.innerHTML = ''; buttons = [];
    opts.forEach((c, i) => {
      const b = document.createElement('button');
      b.textContent = (i + 1) + '. ' + landName(c);
      b.style.cssText = 'background:#241C40; color:#fff; border:2px solid #3B3160; border-radius:12px; padding:12px 8px; font-family:Fredoka; font-weight:600; font-size:15px; cursor:pointer;';
      b.onclick = () => pick(c, b);
      b.dataset.code = c;
      answers.appendChild(b); buttons.push(b);
    });
    locked = false; timeLeft = ZEIT;
    updateHud();
    clearInterval(tick);
    tick = setInterval(() => {
      timeLeft = Math.max(0, timeLeft - 0.1);
      updateHud();
      if(timeLeft <= 0) pick(null, null);
    }, 100);
  }
  function pick(code, btn){
    if(locked) return;
    locked = true; clearInterval(tick);
    const right = order[idx];
    buttons.forEach(b => { if(b.dataset.code === right) b.style.background = '#15803D'; });
    if(code === right){
      const p = 10 + Math.round(timeLeft / ZEIT * 10);
      score += p; correct++; sfx.coin();
    } else {
      if(btn) btn.style.background = '#B91C1C';
      sfx.miss();
    }
    idx++; updateHud();
    wait = setTimeout(next, code === right ? 700 : 1500);
  }
  function finish(){
    clearInterval(tick);
    sfx.win();
    over.querySelector('div').textContent = L(`${correct} von ${order.length} richtig – ${score} Punkte!`, `${correct} of ${order.length} right – ${score} points!`);
    over.classList.add('show');
    window.zzSaveHighScore?.('flagquiz', 'Flaggen-Quiz', score);
  }
  function updateHud(){
    document.getElementById('fqScore').textContent = score;
    document.getElementById('fqNum').textContent = Math.min(idx + 1, order.length) + '/' + order.length;
    document.getElementById('fqTime').textContent = Math.ceil(timeLeft);
    barIn.style.width = (timeLeft / ZEIT * 100) + '%';
  }
  const kd = e => { const n = parseInt(e.key, 10); if(n >= 1 && buttons && buttons[n - 1]){ e.preventDefault(); buttons[n - 1].onclick(); } };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { clearInterval(tick); clearTimeout(wait); document.removeEventListener('keydown', kd); };
}
