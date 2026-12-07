import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🦋 SCHMETTERLINGSNETZ – Fang mit dem Netz so viele Schmetterlinge wie möglich!
// Aber Vorsicht: Bienen 🐝 stechen, wenn du sie einfängst.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SPIELZEIT    = 60;                 // Sekunden
const NETZ_GROESSE = D(34, 28, 22);      // Radius des Netzes
const FLATTER_TEMPO = D(1.2, 1.7, 2.3);  // wie schnell die Schmetterlinge fliegen
const BIENEN       = D(1, 2, 4);         // wie viele Bienen herumfliegen
const LEBEN        = 3;
// ------------------------------------
const W = 440, H = 340;
const FARBEN = [['#F472B6', '#FBCFE8'], ['#60A5FA', '#DBEAFE'], ['#FACC15', '#FEF9C3'], ['#A78BFA', '#EDE9FE'], ['#FB923C', '#FFEDD5']];

export function build(){
  const scoreEl = hud([L('Gefangen', 'Caught'),'bfScore'], [L('Leben', 'Lives'),'bfLives'], [L('Zeit', 'Time'),'bfTime']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  canvas.style.cursor = 'none'; canvas.style.touchAction = 'none';
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Maus/Finger bewegt das Netz, Klick/Tipp = zuschlagen. Tastatur: Pfeile + Leertaste. 🌟-Schmetterlinge geben 5 Punkte.', 'Mouse/finger moves the net, click/tap = swing. Keyboard: arrows + Space. 🌟 butterflies give 5 points.')));
  addLeaderboardUI('butterfly', 'Schmetterlingsnetz');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let net, flies, bees, flowers, pops, score, lives, time, swing, loopId, running, keys = {}, t;

  function start(){
    net = { x: W / 2, y: H / 2 }; flies = []; bees = []; pops = []; score = 0; lives = LEBEN; time = SPIELZEIT * 60; swing = 0; running = true; t = 0;
    flowers = Array.from({ length: 14 }, () => ({ x: Math.random() * W, y: H - 60 + Math.random() * 50, c: ['🌼', '🌷', '🌸', '🌻'][Math.floor(Math.random() * 4)] }));
    for(let i = 0; i < 5; i++) flies.push(mkFly());
    for(let i = 0; i < BIENEN; i++) bees.push(mkFly(true));
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function mkFly(bee){
    const gold = !bee && Math.random() < 0.1;
    return { x: Math.random() * W, y: 30 + Math.random() * (H - 120), a: Math.random() * 6, sp: FLATTER_TEMPO * (bee ? 1.3 : 0.8 + Math.random() * 0.5),
             col: FARBEN[Math.floor(Math.random() * FARBEN.length)], gold, bee, flap: Math.random() * 6 };
  }
  function moveFly(f){
    f.a += (Math.random() - 0.5) * 0.5;
    // Schmetterlinge weichen dem Netz ein bisschen aus
    if(!f.bee){ const d = Math.hypot(f.x - net.x, f.y - net.y); if(d < 70){ f.a = Math.atan2(f.y - net.y, f.x - net.x) + (Math.random() - 0.5); } }
    f.x += Math.cos(f.a) * f.sp; f.y += Math.sin(f.a) * f.sp + Math.sin(f.flap) * 0.6;
    f.flap += 0.35;
    if(f.x < 15 || f.x > W - 15) f.a = Math.PI - f.a;
    if(f.y < 15 || f.y > H - 40) f.a = -f.a;
    f.x = Math.max(15, Math.min(W - 15, f.x)); f.y = Math.max(15, Math.min(H - 40, f.y));
  }
  function doSwing(){
    if(!running || swing > 0) return;
    swing = 14; sfx.hit?.();
    let caught = 0;
    for(const f of flies) if(Math.hypot(f.x - net.x, f.y - net.y) < NETZ_GROESSE){ f.caught = true; const p = f.gold ? 5 : 1; score += p; caught++; pops.push({ x: f.x, y: f.y, t: 0, txt: '+' + p }); }
    for(const b of bees) if(Math.hypot(b.x - net.x, b.y - net.y) < NETZ_GROESSE){ b.caught = true; lives--; pops.push({ x: b.x, y: b.y, t: 0, txt: L('Autsch! 🐝', 'Ouch! 🐝') }); sfx.explosion?.(); }
    if(caught) sfx.coin?.();
    flies = flies.filter(f => !f.caught); bees = bees.filter(b => !b.caught);
    while(flies.length < 5) flies.push(mkFly());
    while(bees.length < BIENEN) bees.push(mkFly(true));
  }
  function loop(){
    if(!running) return;
    t++; time--;
    const sp = 5;
    if(keys.ArrowLeft) net.x -= sp; if(keys.ArrowRight) net.x += sp; if(keys.ArrowUp) net.y -= sp; if(keys.ArrowDown) net.y += sp;
    net.x = Math.max(0, Math.min(W, net.x)); net.y = Math.max(0, Math.min(H, net.y));
    if(swing > 0) swing--;
    flies.forEach(moveFly); bees.forEach(moveFly);
    pops.forEach(p => p.t++); pops = pops.filter(p => p.t < 40);
    hudUpd(); draw();
    if(time <= 0 || lives <= 0){ end(); return; }
    loopId = requestAnimationFrame(loop);
  }
  function end(){
    running = false;
    lives <= 0 ? sfx.lose() : sfx.win();
    over.querySelector('div').textContent = (lives <= 0 ? L('Zu oft gestochen! ', 'Stung too often! ') : L('Zeit um! ', 'Time up! ')) + L(`${score} Punkte 🦋`, `${score} points 🦋`);
    over.classList.add('show');
    window.zzSaveHighScore?.('butterfly', 'Schmetterlingsnetz', score);
  }
  function hudUpd(){
    document.getElementById('bfScore').textContent = score;
    document.getElementById('bfLives').textContent = '❤️'.repeat(Math.max(0, lives)) || '0';
    document.getElementById('bfTime').textContent = Math.ceil(time / 60);
  }
  function drawFly(f){
    ctx.save(); ctx.translate(f.x, f.y);
    if(f.bee){ ctx.font = '22px sans-serif'; ctx.fillText('🐝', 0, 0); ctx.restore(); return; }
    const w = Math.abs(Math.sin(f.flap)) * 0.8 + 0.2;
    const [c1, c2] = f.gold ? ['#F59E0B', '#FDE68A'] : f.col;
    ctx.scale(w, 1);
    ctx.fillStyle = c1;
    ctx.beginPath(); ctx.ellipse(-8, -5, 9, 7, -0.4, 0, 7); ctx.ellipse(8, -5, 9, 7, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.ellipse(-6, 6, 6, 5, 0.3, 0, 7); ctx.ellipse(6, 6, 6, 5, -0.3, 0, 7); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#1F2937'; ctx.fillRect(f.x - 1.5, f.y - 8, 3, 18);
    if(f.gold){ ctx.font = '12px sans-serif'; ctx.fillText('✨', f.x + 12, f.y - 12); }
  }
  function draw(){
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#BAE6FD'); g.addColorStop(0.7, '#BBF7D0'); g.addColorStop(1, '#4ADE80');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '22px sans-serif'; flowers.forEach(f => ctx.fillText(f.c, f.x, f.y));
    flies.forEach(drawFly); bees.forEach(drawFly);
    // Netz
    const r = NETZ_GROESSE * (swing > 0 ? 0.85 : 1);
    ctx.strokeStyle = '#78350F'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(net.x + r * 0.7, net.y + r * 0.7); ctx.lineTo(net.x + r * 0.7 + 40, net.y + r * 0.7 + 40); ctx.stroke();
    ctx.fillStyle = swing > 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(net.x, net.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
    for(let i = -r; i <= r; i += 7){ const h = Math.sqrt(Math.max(0, r * r - i * i)); ctx.beginPath(); ctx.moveTo(net.x + i, net.y - h); ctx.lineTo(net.x + i, net.y + h); ctx.moveTo(net.x - h, net.y + i); ctx.lineTo(net.x + h, net.y + i); ctx.stroke(); }
    for(const p of pops){ ctx.globalAlpha = 1 - p.t / 40; ctx.fillStyle = '#7C3AED'; ctx.font = 'bold 18px Fredoka, sans-serif'; ctx.fillText(p.txt, p.x, p.y - p.t); }
    ctx.globalAlpha = 1;
  }
  function pos(e){
    const rc = canvas.getBoundingClientRect();
    net.x = (e.clientX - rc.left) * (canvas.width / rc.width); net.y = (e.clientY - rc.top) * (canvas.height / rc.height);
  }
  canvas.addEventListener('pointermove', pos);
  canvas.addEventListener('pointerdown', e => { pos(e); doSwing(); });
  const kd = e => {
    if(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)){ keys[e.key] = true; e.preventDefault(); }
    if(e.key === ' '){ e.preventDefault(); doSwing(); }
  };
  const ku = e => { keys[e.key] = false; };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); };
}
