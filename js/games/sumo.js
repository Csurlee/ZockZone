import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🤼 SUMO-RING – Schubs deinen Gegner aus dem Ring! Mit dem Rempler bekommst du kurz extra Schwung.
// Wer zuerst 3 Runden gewinnt, ist Sumo-Meister.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SIEGE_NOETIG = 3;                 // so viele Runden muss man gewinnen
const KRAFT        = 0.22;              // wie stark man läuft
const REMPLER      = 5;                 // Schwung beim Rempler
const COMPUTER_KRAFT = D(0.15, 0.2, 0.24); // wie stark der Computer läuft
const COMPUTER_REMPLER = D(0.004, 0.012, 0.025); // wie oft der Computer rempelt
// ------------------------------------
const W = 400, H = 400, CX = W / 2, CY = H / 2, RING = 170, R = 24;

export function build(){
  const scoreEl = hud([L('Blau', 'Blue'),'suA'], [L('Rot', 'Red'),'suB']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:8px;';
  const modeRow = document.createElement('div'); modeRow.style.cssText = 'display:flex; gap:8px;';
  const cpuBtn = mkButton(L('🤖 Gegen Computer', '🤖 Vs computer'));
  const twoBtn = mkButton(L('👥 Zu zweit', '👥 Two players'), '#241C40', '#fff');
  modeRow.append(cpuBtn, twoBtn);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.style.touchAction = 'none';
  wrap.append(modeRow, canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Blau: WASD + Leertaste (Rempler). Rot (zu zweit): Pfeiltasten + Enter. Am Handy: Finger halten = dorthin laufen, zweiter Finger/Doppeltipp = Rempler.', 'Blue: WASD + Space (shove). Red (two players): arrow keys + Enter. On mobile: hold finger = walk there, double-tap = shove.')));
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let a, b, wins, phase, t, loopId, running, keys = {}, vsCpu = true, touch = null, lastTap = 0, winner, shake;

  function start(){
    wins = { a: 0, b: 0 }; running = true;
    over.classList.remove('show');
    cpuBtn.style.opacity = vsCpu ? '1' : '.5'; twoBtn.style.opacity = vsCpu ? '.5' : '1';
    newRound();
    cancelAnimationFrame(loopId); loop();
  }
  function newRound(){
    a = { x: CX - 70, y: CY, vx: 0, vy: 0, cd: 0, col: '#3B82F6', face: 0 };
    b = { x: CX + 70, y: CY, vx: 0, vy: 0, cd: 0, col: '#EF4444', face: Math.PI };
    phase = 'count'; t = 0; winner = null; shake = 0;
    hudUpd();
  }
  function shove(p, o){
    if(p.cd > 0 || phase !== 'fight') return;
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
    p.vx += dx / d * REMPLER; p.vy += dy / d * REMPLER; p.cd = 70; sfx.hit?.();
  }
  function control(p, up, left, down, right, k){
    let dx = 0, dy = 0;
    if(keys[up]) dy--; if(keys[down]) dy++; if(keys[left]) dx--; if(keys[right]) dx++;
    if(dx || dy){ const l = Math.hypot(dx, dy); p.vx += dx / l * k; p.vy += dy / l * k; }
  }
  function cpu(p, o){
    // Laufe zum Gegner, aber von der Ring-Mitte aus gesehen „hinter“ ihn, damit er nach außen geschoben wird
    const ox = o.x - CX, oy = o.y - CY, od = Math.hypot(ox, oy) || 1;
    let tx = o.x - ox / od * 20, ty = o.y - oy / od * 20;
    const pd = Math.hypot(p.x - CX, p.y - CY);
    if(pd > RING - 40){ tx = CX; ty = CY; }        // zu nah am Rand → zurück zur Mitte
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
    p.vx += dx / d * COMPUTER_KRAFT; p.vy += dy / d * COMPUTER_KRAFT;
    if(Math.hypot(o.x - p.x, o.y - p.y) < 80 && pd < RING - 50 && Math.random() < COMPUTER_REMPLER * 4) shove(p, o);
  }
  function loop(){
    if(!running) return;
    t++;
    if(phase === 'count'){ if(t > 120){ phase = 'fight'; t = 0; sfx.coin?.(); } }
    else if(phase === 'fight'){
      control(a, 'w', 'a', 's', 'd', KRAFT);
      if(touch){ const dx = touch.x - a.x, dy = touch.y - a.y, d = Math.hypot(dx, dy); if(d > 6){ a.vx += dx / d * KRAFT; a.vy += dy / d * KRAFT; } }
      if(vsCpu) cpu(b, a); else control(b, 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', KRAFT);
      for(const p of [a, b]){ p.vx *= 0.94; p.vy *= 0.94; p.x += p.vx; p.y += p.vy; if(p.cd > 0) p.cd--; }
      // Zusammenstoß
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if(d < 2 * R && d > 0){
        const nx = dx / d, ny = dy / d, ov = 2 * R - d;
        a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if(rel > 0){ const k = rel * 1.1; a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny; if(rel > 2){ shake = 8; sfx.pop?.(); } }
      }
      a.face = Math.atan2(b.y - a.y, b.x - a.x); b.face = a.face + Math.PI;
      const aOut = Math.hypot(a.x - CX, a.y - CY) > RING, bOut = Math.hypot(b.x - CX, b.y - CY) > RING;
      if(aOut || bOut){
        winner = aOut && bOut ? null : aOut ? 'b' : 'a';
        if(winner) wins[winner]++;
        phase = 'over'; t = 0; sfx.explosion?.(); hudUpd();
      }
    } else if(phase === 'over'){
      for(const p of [a, b]){ p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx; p.y += p.vy; }
      if(t > 100){
        if(wins.a >= SIEGE_NOETIG || wins.b >= SIEGE_NOETIG) return end();
        newRound();
      }
    }
    if(shake > 0) shake--;
    draw();
    loopId = requestAnimationFrame(loop);
  }
  function end(){
    running = false;
    const aWon = wins.a >= SIEGE_NOETIG;
    (vsCpu && !aWon) ? sfx.lose?.() : sfx.win();
    over.querySelector('div').textContent = vsCpu ? (aWon ? L('Du bist Sumo-Meister! 🤼🏆', 'You are the sumo champion! 🤼🏆') : L('Der Computer ist Sumo-Meister!', 'The computer is sumo champion!'))
      : (aWon ? L('Blau gewinnt! 🏆', 'Blue wins! 🏆') : L('Rot gewinnt! 🏆', 'Red wins! 🏆'));
    over.classList.add('show');
  }
  function hudUpd(){
    document.getElementById('suA').textContent = '🏅'.repeat(wins.a) || '0';
    document.getElementById('suB').textContent = '🏅'.repeat(wins.b) || '0';
  }
  function drawSumo(p){
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.face);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(3, 4, R, 0, 7); ctx.fill();
    ctx.fillStyle = '#FDE68A'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
    ctx.fillStyle = p.col; ctx.fillRect(-R + 2, -6, 2 * R - 4, 12);      // Gürtel
    ctx.fillStyle = '#FDE68A'; ctx.beginPath(); ctx.arc(R * 0.55, -R * 0.75, 9, 0, 7); ctx.arc(R * 0.55, R * 0.75, 9, 0, 7); ctx.fill();   // Hände
    ctx.fillStyle = '#1F2937'; ctx.beginPath(); ctx.arc(-4, 0, 9, 0, 7); ctx.fill();   // Haarknoten
    ctx.restore();
    if(p.cd > 0){ ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, R + 5, -Math.PI / 2, -Math.PI / 2 + (1 - p.cd / 70) * Math.PI * 2); ctx.stroke(); }
  }
  function draw(){
    ctx.save();
    if(shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = '#44403C'; ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.fillStyle = '#D6B98C'; ctx.beginPath(); ctx.arc(CX, CY, RING + 14, 0, 7); ctx.fill();
    ctx.strokeStyle = '#F5F5F4'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(CX, CY, RING, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#78716C'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(CX - 30, CY - 20); ctx.lineTo(CX - 30, CY + 20); ctx.moveTo(CX + 30, CY - 20); ctx.lineTo(CX + 30, CY + 20); ctx.stroke();
    drawSumo(a); drawSumo(b);
    ctx.restore();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    if(phase === 'count'){ ctx.font = 'bold 56px Fredoka, sans-serif'; const n = t < 40 ? '3' : t < 80 ? '2' : '1'; ctx.strokeText(n, CX, 60); ctx.fillText(n, CX, 60); }
    if(phase === 'over'){
      ctx.font = 'bold 30px Fredoka, sans-serif';
      const txt = !winner ? L('Beide raus!', 'Both out!') : winner === 'a' ? (vsCpu ? L('Runde für dich!', 'Your round!') : L('Runde für Blau!', 'Blue\'s round!')) : (vsCpu ? L('Runde für den Computer', 'Computer\'s round') : L('Runde für Rot!', 'Red\'s round!'));
      ctx.strokeText(txt, CX, 50); ctx.fillText(txt, CX, 50);
    }
  }
  const kd = e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)){ keys[k] = true; e.preventDefault(); }
    if(k === ' '){ e.preventDefault(); shove(a, b); }
    if(k === 'Enter' && !vsCpu){ e.preventDefault(); shove(b, a); }
  };
  const ku = e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; };
  const pt = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) }; };
  canvas.addEventListener('pointerdown', e => { touch = pt(e); const now = performance.now(); if(now - lastTap < 300) shove(a, b); lastTap = now; });
  canvas.addEventListener('pointermove', e => { if(touch) touch = pt(e); });
  const pu = () => { touch = null; };
  document.addEventListener('pointerup', pu);
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  cpuBtn.onclick = () => { vsCpu = true; start(); };
  twoBtn.onclick = () => { vsCpu = false; start(); };
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); document.removeEventListener('pointerup', pu); };
}
