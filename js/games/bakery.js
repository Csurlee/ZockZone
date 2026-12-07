import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🍪 PLÄTZCHEN-BÄCKEREI – Die Kunden wünschen sich bestimmte Plätzchen.
// Wähle Form, Glasur und Streusel genau wie bestellt und serviere schnell!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SPIELZEIT     = 90;               // Sekunden pro Runde
const GEDULD        = D(20, 14, 9);     // so lange wartet ein Kunde (Sekunden)
const MIT_STREUSELN = D(false, true, true); // Einfach: keine Streusel nötig
const KUNDEN = ['👵', '👴', '👧', '👦', '🧑‍🍳', '👩', '👨', '🧒', '🎅'];
// ------------------------------------
const FORMEN  = [['star', '⭐'], ['heart', '❤️'], ['moon', '🌙'], ['circle', '⚪']];
const GLASUR  = [['#F9A8D4', L('Rosa', 'Pink')], ['#F8FAFC', L('Weiß', 'White')], ['#7C2D12', L('Schoko', 'Choc')], ['#93C5FD', L('Blau', 'Blue')]];
const STREU   = [['none', L('Keine', 'None')], ['rainbow', L('Bunt', 'Rainbow')], ['choc', L('Schoko', 'Choc')], ['silver', L('Silber', 'Silver')]];

function drawCookie(ctx, cx, cy, s, c){
  ctx.save(); ctx.translate(cx, cy);
  const path = (k) => {
    ctx.beginPath();
    if(c.shape === 'star'){ for(let i = 0; i < 10; i++){ const r = (i % 2 ? 0.45 : 1) * s * k, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); }
    else if(c.shape === 'heart'){ const r = s * k; ctx.moveTo(0, r * 0.9); ctx.bezierCurveTo(-r * 1.3, 0, -r * 0.7, -r * 1.1, 0, -r * 0.45); ctx.bezierCurveTo(r * 0.7, -r * 1.1, r * 1.3, 0, 0, r * 0.9); }
    else if(c.shape === 'moon'){ const r = s * k; ctx.arc(0, 0, r, 0.6, Math.PI * 2 - 0.6, false); ctx.arc(r * 0.55, 0, r * 0.75, Math.PI * 2 - 1.05, 1.05, true); ctx.closePath(); }
    else ctx.arc(0, 0, s * k, 0, 7);
  };
  ctx.fillStyle = '#D97706'; path(1); ctx.fill();
  if(c.glaze){ ctx.fillStyle = c.glaze; path(0.82); ctx.fill(); }
  if(c.sprinkle && c.sprinkle !== 'none'){
    ctx.save(); path(0.8); ctx.clip();
    for(let i = 0; i < 18; i++){
      const a = i * 2.4, r = (i % 6) / 6 * s * 0.8;
      ctx.fillStyle = c.sprinkle === 'rainbow' ? ['#EF4444', '#22C55E', '#3B82F6', '#FACC15', '#A855F7'][i % 5] : c.sprinkle === 'choc' ? '#3F1D0B' : '#CBD5E1';
      ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r); ctx.rotate(a);
      c.sprinkle === 'silver' ? (ctx.beginPath(), ctx.arc(0, 0, s * 0.06, 0, 7), ctx.fill()) : ctx.fillRect(-s * 0.1, -s * 0.03, s * 0.2, s * 0.06);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function build(){
  const scoreEl = hud([L('Münzen', 'Coins'),'bkScore'], [L('Zeit', 'Time'),'bkTime'], [L('Kunden', 'Customers'),'bkServed']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:8px; width:100%; max-width:440px;';
  const canvas = document.createElement('canvas'); canvas.width = 420; canvas.height = 170;
  const ctx = canvas.getContext('2d');
  const rows = document.createElement('div'); rows.style.cssText = 'display:flex; flex-direction:column; gap:6px; width:100%;';
  const mkRow = (items, kind, label) => {
    const r = document.createElement('div'); r.style.cssText = 'display:flex; gap:6px; align-items:center;';
    const lab = document.createElement('span'); lab.textContent = label; lab.style.cssText = 'width:70px; font-family:Fredoka; font-size:13px; color:#C4B5FD;';
    r.appendChild(lab);
    const btns = items.map(([v, t]) => {
      const b = document.createElement('button');
      b.textContent = t;
      b.style.cssText = 'flex:1; padding:8px 2px; border-radius:10px; border:2px solid #3B3160; background:#241C40; color:#fff; font-family:Fredoka; font-weight:600; cursor:pointer; font-size:14px;';
      if(kind === 'glaze'){ b.style.background = v; b.style.color = v === '#F8FAFC' || v === '#F9A8D4' || v === '#93C5FD' ? '#111' : '#fff'; }
      b.onclick = () => { cur[kind] = v; sfx.pop?.(); refresh(); };
      b.dataset.v = v; r.appendChild(b); return b;
    });
    rows.appendChild(r);
    return { r, btns };
  };
  const rowShape = mkRow(FORMEN, 'shape', L('Form', 'Shape'));
  const rowGlaze = mkRow(GLASUR, 'glaze', L('Glasur', 'Icing'));
  const rowSpr = mkRow(STREU, 'sprinkle', L('Streusel', 'Sprinkles'));
  if(!MIT_STREUSELN) rowSpr.r.style.display = 'none';
  const btnRow = document.createElement('div'); btnRow.style.cssText = 'display:flex; gap:8px;';
  const serveBtn = mkButton(L('🍽️ Servieren', '🍽️ Serve')), trashBtn = mkButton(L('🗑️ Neu', '🗑️ Bin'), '#241C40', '#fff');
  btnRow.append(trashBtn, serveBtn);
  wrap.append(canvas, rows, btnRow);
  playerBody.append(scoreEl, wrap, mkHint(L('Schau auf die Sprechblase: Was will der Kunde? Wähle Form, Glasur (und Streusel), dann Servieren. Schnell sein gibt Trinkgeld!', 'Look at the speech bubble: what does the customer want? Pick shape, icing (and sprinkles), then serve. Being fast gives a tip!')));
  addLeaderboardUI('bakery', 'Plätzchen-Bäckerei');
  const over = overMsg(wrap, '', start);
  let order, cur, coins, served, time, wait, tick, running, face, flash, flashT, anim;

  function start(){
    clearInterval(tick); cancelAnimationFrame(anim);
    coins = 0; served = 0; time = SPIELZEIT; running = true; flash = ''; flashT = 0;
    over.classList.remove('show');
    newCustomer();
    tick = setInterval(() => {
      if(!running) return;
      time = Math.max(0, time - 0.1); wait -= 0.1;
      if(wait <= 0){ flash = L('Zu langsam! 😤', 'Too slow! 😤'); flashT = 15; sfx.miss?.(); newCustomer(); }
      if(flashT > 0) flashT--;
      if(time <= 0) end();
      refresh();
    }, 100);
    refresh();
  }
  function newCustomer(){
    order = {
      shape: FORMEN[Math.floor(Math.random() * 4)][0],
      glaze: GLASUR[Math.floor(Math.random() * 4)][0],
      sprinkle: MIT_STREUSELN ? STREU[Math.floor(Math.random() * 4)][0] : 'none',
    };
    face = KUNDEN[Math.floor(Math.random() * KUNDEN.length)];
    cur = { shape: null, glaze: null, sprinkle: MIT_STREUSELN ? null : 'none' };
    wait = GEDULD;
  }
  function serve(){
    if(!running) return;
    if(!cur.shape || !cur.glaze || !cur.sprinkle){ flash = L('Noch nicht fertig!', 'Not finished yet!'); flashT = 12; sfx.miss?.(); refresh(); return; }
    const ok = cur.shape === order.shape && cur.glaze === order.glaze && cur.sprinkle === order.sprinkle;
    if(ok){
      const tip = Math.round(wait / GEDULD * 5);
      coins += 5 + tip; served++; sfx.coin?.();
      flash = tip ? L(`Lecker! +5 und ${tip} Trinkgeld`, `Yummy! +5 and ${tip} tip`) : L('Lecker! +5', 'Yummy! +5'); flashT = 15;
    } else { coins = Math.max(0, coins - 2); sfx.miss?.(); flash = L('Das hab ich nicht bestellt! −2', 'That\'s not my order! −2'); flashT = 15; }
    newCustomer(); refresh();
  }
  function end(){
    running = false; clearInterval(tick); sfx.win();
    over.querySelector('div').textContent = L(`${served} Kunden bedient – ${coins} Münzen! 🍪`, `${served} customers served – ${coins} coins! 🍪`);
    over.classList.add('show');
    window.zzSaveHighScore?.('bakery', 'Plätzchen-Bäckerei', coins);
  }
  function refresh(){
    document.getElementById('bkScore').textContent = coins;
    document.getElementById('bkTime').textContent = Math.ceil(time);
    document.getElementById('bkServed').textContent = served;
    [[rowShape, 'shape'], [rowGlaze, 'glaze'], [rowSpr, 'sprinkle']].forEach(([row, k]) => row.btns.forEach(b => { b.style.borderColor = b.dataset.v === cur[k] ? '#C6FF3D' : '#3B3160'; b.style.transform = b.dataset.v === cur[k] ? 'scale(1.05)' : ''; }));
    // Bild: Kunde mit Wunsch links, dein Plätzchen rechts
    ctx.fillStyle = '#FDE68A'; ctx.fillRect(0, 0, 420, 170);
    ctx.fillStyle = '#92400E'; ctx.fillRect(0, 140, 420, 30);
    ctx.font = '56px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(face, 50, 100);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(95, 15, 120, 110, 14) : ctx.rect(95, 15, 120, 110); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(95, 90); ctx.lineTo(80, 100); ctx.lineTo(95, 100); ctx.fill();
    drawCookie(ctx, 155, 70, 40, order);
    // Geduld-Leiste
    ctx.fillStyle = '#E5E7EB'; ctx.fillRect(100, 130, 110, 6);
    ctx.fillStyle = wait / GEDULD > 0.3 ? '#22C55E' : '#EF4444'; ctx.fillRect(100, 130, 110 * Math.max(0, wait / GEDULD), 6);
    // Teller mit deinem Plätzchen
    ctx.fillStyle = '#F1F5F9'; ctx.beginPath(); ctx.ellipse(330, 95, 70, 52, 0, 0, 7); ctx.fill();
    if(cur.shape) drawCookie(ctx, 330, 90, 42, cur);
    else { ctx.fillStyle = '#94A3B8'; ctx.font = '14px Fredoka, sans-serif'; ctx.fillText(L('Wähle eine Form', 'Pick a shape'), 330, 95); }
    if(flashT > 0){ ctx.fillStyle = '#7C3AED'; ctx.font = 'bold 18px Fredoka, sans-serif'; ctx.fillText(flash, 300, 18); }
  }
  serveBtn.onclick = serve;
  trashBtn.onclick = () => { cur = { shape: null, glaze: null, sprinkle: MIT_STREUSELN ? null : 'none' }; refresh(); };
  const kd = e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); serve(); } };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { running = false; clearInterval(tick); document.removeEventListener('keydown', kd); };
}
