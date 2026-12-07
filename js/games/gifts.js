import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🎁 GESCHENKE-SCHLITTEN – Flieg über die Dächer und lass die Geschenke genau in die Schornsteine fallen!
// Die Häuser ziehen vorbei – du musst also etwas FRÜHER loslassen.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const GESCHENKE      = D(30, 25, 20);     // so viele Geschenke hast du im Sack
const START_TEMPO    = D(1.6, 2.1, 2.7);  // wie schnell die Häuser vorbeiziehen
const SCHORNSTEIN_B  = D(30, 24, 18);     // Breite der Schornsteine (Pixel)
const FALL_KRAFT     = 0.25;              // wie schnell Geschenke fallen
const FARBEN = ['#EF4444', '#22C55E', '#3B82F6', '#EAB308', '#A855F7'];
// ------------------------------------
const W = 460, H = 320, SLED_X = 110, SLED_Y = 60, GROUND = H - 20;

export function build(){
  const scoreEl = hud([L('Zugestellt', 'Delivered'),'giScore'], [L('Im Sack', 'In sack'),'giLeft'], [L('Serie', 'Streak'),'giStreak']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Leertaste, ↓ oder Klick/Tipp lässt ein Geschenk fallen. Triff die Schornsteine! 3 Treffer hintereinander = Bonus-Geschenk.', 'Space, ↓ or click/tap drops a present. Hit the chimneys! 3 hits in a row = bonus present.')));
  addLeaderboardUI('gifts', 'Geschenke-Schlitten');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let houses, gifts, stars, pops, score, left, streak, speed, scroll, loopId, running, cooldown, endT;

  function start(){
    houses = []; gifts = []; pops = []; score = 0; left = GESCHENKE; streak = 0; speed = START_TEMPO; scroll = 0; cooldown = 0; endT = 0; running = true;
    stars = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * (H - 120), r: Math.random() * 1.4 + 0.3 }));
    let x = W - 40;
    while(x < W * 2.5){ houses.push(mkHouse(x)); x = houses[houses.length - 1].x + houses[houses.length - 1].w + 30 + Math.random() * 70; }
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function mkHouse(x){
    const w = 70 + Math.random() * 50, h = 60 + Math.random() * 90;
    return { x, w, h, color: ['#7F1D1D', '#78350F', '#1E3A8A', '#14532D', '#581C87'][Math.floor(Math.random() * 5)],
             cx: 12 + Math.random() * (w - 24 - SCHORNSTEIN_B), done: false };
  }
  function drop(){
    if(!running || left <= 0 || cooldown > 0) return;
    left--; cooldown = 12;
    gifts.push({ x: SLED_X - 4, y: SLED_Y + 14, vy: 0, color: FARBEN[Math.floor(Math.random() * FARBEN.length)], dead: false });
    sfx.pop?.();
  }
  function loop(){
    if(!running) return;
    if(cooldown > 0) cooldown--;
    scroll += speed;
    houses.forEach(h => h.x -= speed);
    houses = houses.filter(h => h.x + h.w > -20);
    let last = houses[houses.length - 1];
    while(last.x < W * 2){ houses.push(mkHouse(last.x + last.w + 30 + Math.random() * 70)); last = houses[houses.length - 1]; }
    for(const g of gifts){
      g.vy += FALL_KRAFT; g.y += g.vy;
      // Geschenke behalten keinen Vorwärts-Schwung: die Häuser ziehen also unter ihnen weg
      for(const h of houses){
        const roof = GROUND - h.h, chx = h.x + h.cx, chTop = roof - 22;
        if(!g.dead && g.x > chx && g.x < chx + SCHORNSTEIN_B && g.y > chTop && g.y < chTop + 14 && !h.done){
          g.dead = true; h.done = true; score++; streak++;
          sfx.coin?.(); pops.push({ x: g.x, y: chTop - 10, t: 0, txt: '🎁 +1' });
          if(streak % 3 === 0){ left++; pops.push({ x: g.x, y: chTop - 30, t: 0, txt: L('+1 Geschenk!', '+1 present!') }); sfx.win?.(); }
          speed = START_TEMPO + score * 0.04;
        } else if(!g.dead && g.x > h.x && g.x < h.x + h.w && g.y > roof){
          g.dead = true; streak = 0; sfx.miss?.(); pops.push({ x: g.x, y: roof - 8, t: 0, txt: '💨' });
        }
      }
      if(!g.dead && g.y > GROUND){ g.dead = true; streak = 0; sfx.miss?.(); pops.push({ x: g.x, y: GROUND - 8, t: 0, txt: '💨' }); }
    }
    gifts = gifts.filter(g => !g.dead);
    pops.forEach(p => p.t++); pops = pops.filter(p => p.t < 45);
    hudUpd(); draw();
    if(left <= 0 && !gifts.length){ endT++; if(endT > 30){ end(); return; } }
    loopId = requestAnimationFrame(loop);
  }
  function end(){
    running = false; sfx.win();
    over.querySelector('div').textContent = L(`${score} Geschenke zugestellt! 🎄`, `${score} presents delivered! 🎄`);
    over.classList.add('show');
    window.zzSaveHighScore?.('gifts', 'Geschenke-Schlitten', score);
  }
  function hudUpd(){
    document.getElementById('giScore').textContent = score;
    document.getElementById('giLeft').textContent = left;
    document.getElementById('giStreak').textContent = streak;
  }
  function draw(){
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0B1026'); g.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; stars.forEach(s => { ctx.beginPath(); ctx.arc((s.x - scroll * 0.05 + W * 10) % W, s.y, s.r, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#FEF9C3'; ctx.beginPath(); ctx.arc(W - 60, 50, 22, 0, 7); ctx.fill();
    // Häuser
    for(const h of houses){
      const roof = GROUND - h.h;
      ctx.fillStyle = h.color; ctx.fillRect(h.x, roof, h.w, h.h);
      ctx.fillStyle = '#F8FAFC'; ctx.fillRect(h.x - 3, roof - 5, h.w + 6, 7);          // Schnee auf dem Dach
      ctx.fillStyle = '#FDE68A';
      for(let wy = roof + 14; wy < GROUND - 20; wy += 26) for(let wx = h.x + 10; wx < h.x + h.w - 16; wx += 24) ctx.fillRect(wx, wy, 12, 12);
      const chx = h.x + h.cx;
      ctx.fillStyle = '#991B1B'; ctx.fillRect(chx, roof - 22, SCHORNSTEIN_B, 22);
      ctx.fillStyle = h.done ? '#22C55E' : '#F8FAFC'; ctx.fillRect(chx - 2, roof - 25, SCHORNSTEIN_B + 4, 4);
    }
    ctx.fillStyle = '#F8FAFC'; ctx.fillRect(0, GROUND, W, H - GROUND);
    // Geschenke
    for(const p of gifts){
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(p.x - 1.5, p.y - 7, 3, 14); ctx.fillRect(p.x - 7, p.y - 1.5, 14, 3);
    }
    // Schlitten
    const bob = Math.sin(scroll / 20) * 4;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(SLED_X, SLED_Y + bob); ctx.scale(-1, 1);
    ctx.font = '30px sans-serif'; ctx.fillText('🛷', 0, 0); ctx.font = '24px sans-serif'; ctx.fillText('🦌', -48, -4);
    ctx.restore();
    ctx.font = '20px sans-serif'; ctx.fillText('🎅', SLED_X + 2, SLED_Y + bob - 16);
    // Zielhilfe: Punkt, wo das Geschenk direkt darunter landen würde
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.setLineDash([3, 6]); ctx.beginPath(); ctx.moveTo(SLED_X - 4, SLED_Y + 20); ctx.lineTo(SLED_X - 4, GROUND); ctx.stroke(); ctx.setLineDash([]);
    for(const p of pops){
      ctx.globalAlpha = 1 - p.t / 45; ctx.fillStyle = '#C6FF3D'; ctx.font = 'bold 16px Fredoka, sans-serif';
      ctx.fillText(p.txt, p.x, p.y - p.t * 0.6);
    }
    ctx.globalAlpha = 1;
  }
  const kd = e => { if(e.key === ' ' || e.key === 'ArrowDown' || e.key === 's'){ e.preventDefault(); drop(); } };
  canvas.addEventListener('pointerdown', drop);
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); };
}
