import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🦇 HÖHLENFLIEGER – Halte gedrückt, um nach oben zu flattern. Loslassen = runter.
// Die Höhle wird immer enger. Wie weit kommst du? 💎 Kristalle geben Bonuspunkte.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const TEMPO        = D(2.2, 2.8, 3.4);   // wie schnell die Höhle vorbeizieht
const AUFTRIEB     = 0.32;               // wie stark es beim Drücken nach oben geht
const SCHWERKRAFT  = 0.24;               // wie stark es nach unten zieht
const START_LUECKE = D(190, 170, 150);   // wie hoch die Höhle am Anfang ist
const MIN_LUECKE   = D(110, 90, 75);     // so eng wird sie höchstens
// ------------------------------------
const W = 460, H = 300, SEG = 10, BX = 90;

export function build(){
  const scoreEl = hud([L('Meter', 'Metres'),'cfScore'], [L('Kristalle', 'Crystals'),'cfGems'], [L('Bestwert', 'Best'),'cfBest']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Leertaste / ↑ / Maustaste / Finger GEDRÜCKT halten = hoch. Loslassen = runter. Nicht die Wände berühren!', 'HOLD Space / ↑ / mouse / finger = up. Let go = down. Don\'t touch the walls!')));
  addLeaderboardUI('cavefly', 'Höhlenflieger');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let bat, cave, rocks, gems, trail, dist, gemCount, best = 0, loopId, running, holding, mid, gap, drift, waiting;

  function start(){
    bat = { y: H / 2, vy: 0 }; rocks = []; gems = []; trail = []; dist = 0; gemCount = 0; holding = false; running = true; waiting = true;
    mid = H / 2; gap = START_LUECKE; drift = 0; cave = [];
    for(let x = 0; x <= W + SEG; x += SEG) cave.push({ x, top: mid - gap / 2, bot: mid + gap / 2 });
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function nextSeg(x){
    drift += (Math.random() - 0.5) * 1.6; drift = Math.max(-4, Math.min(4, drift)) * 0.96;
    mid += drift;
    gap = Math.max(MIN_LUECKE, START_LUECKE - dist / 25);
    mid = Math.max(gap / 2 + 10, Math.min(H - gap / 2 - 10, mid));
    const seg = { x, top: mid - gap / 2, bot: mid + gap / 2 };
    // ab und zu ein Felsbrocken oder ein Kristall
    if(dist > 300 && Math.random() < 0.025 && !rocks.some(r => r.x > x - 120)){
      const fromTop = Math.random() < 0.5;
      rocks.push({ x, fromTop, len: gap * (0.3 + Math.random() * 0.15), base: fromTop ? seg.top : seg.bot });
    }
    if(Math.random() < 0.03) gems.push({ x, y: mid + (Math.random() - 0.5) * gap * 0.5, t: Math.random() * 6 });
    return seg;
  }
  function loop(){
    if(!running) return;
    if(!waiting){
      bat.vy += holding ? -AUFTRIEB : SCHWERKRAFT;
      bat.vy = Math.max(-5, Math.min(5, bat.vy));
      bat.y += bat.vy;
      const sp = TEMPO + dist / 3000;
      dist += sp / 4;
      cave.forEach(s => s.x -= sp); rocks.forEach(r => r.x -= sp); gems.forEach(g => g.x -= sp);
      while(cave[0].x < -SEG) cave.shift();
      while(cave[cave.length - 1].x < W + SEG) cave.push(nextSeg(cave[cave.length - 1].x + SEG));
      rocks = rocks.filter(r => r.x > -30); gems = gems.filter(g => g.x > -20 && !g.got);
      trail.push({ x: BX, y: bat.y }); trail.forEach(t => t.x -= sp); trail = trail.filter(t => t.x > 0);
      // Kollision mit der Höhle
      const s = cave.find(s => s.x <= BX && s.x + SEG > BX) || cave[0];
      if(bat.y - 7 < s.top || bat.y + 7 > s.bot) return crash();
      for(const r of rocks){
        if(Math.abs(r.x - BX) < 14){
          if(r.fromTop ? bat.y - 7 < r.base + r.len : bat.y + 7 > r.base - r.len) return crash();
        }
      }
      for(const g of gems) if(!g.got && Math.hypot(g.x - BX, g.y - bat.y) < 16){ g.got = true; gemCount++; dist += 25; sfx.coin?.(); }
    }
    hudUpd(); draw();
    loopId = requestAnimationFrame(loop);
  }
  function crash(){
    running = false; sfx.explosion?.();
    const score = Math.floor(dist);
    if(score > best) best = score;
    hudUpd(); draw();
    ctx.font = '40px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💥', BX, bat.y);
    over.querySelector('div').textContent = L(`Bumm! ${score} Meter geflogen`, `Crash! You flew ${score} metres`);
    over.classList.add('show');
    window.zzSaveHighScore?.('cavefly', 'Höhlenflieger', score);
  }
  function hudUpd(){
    document.getElementById('cfScore').textContent = Math.floor(dist);
    document.getElementById('cfGems').textContent = gemCount;
    document.getElementById('cfBest').textContent = best;
  }
  function draw(){
    ctx.fillStyle = '#1C1917'; ctx.fillRect(0, 0, W, H);
    // Höhlenwände
    ctx.fillStyle = '#57534E';
    ctx.beginPath(); ctx.moveTo(cave[0].x, 0); cave.forEach(s => ctx.lineTo(s.x, s.top)); ctx.lineTo(cave[cave.length - 1].x, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cave[0].x, H); cave.forEach(s => ctx.lineTo(s.x, s.bot)); ctx.lineTo(cave[cave.length - 1].x, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#A8A29E'; ctx.lineWidth = 2;
    ctx.beginPath(); cave.forEach((s, i) => i ? ctx.lineTo(s.x, s.top) : ctx.moveTo(s.x, s.top)); ctx.stroke();
    ctx.beginPath(); cave.forEach((s, i) => i ? ctx.lineTo(s.x, s.bot) : ctx.moveTo(s.x, s.bot)); ctx.stroke();
    // Tropfsteine
    ctx.fillStyle = '#78716C';
    for(const r of rocks){
      ctx.beginPath();
      if(r.fromTop){ ctx.moveTo(r.x - 12, r.base - 4); ctx.lineTo(r.x + 12, r.base - 4); ctx.lineTo(r.x, r.base + r.len); }
      else { ctx.moveTo(r.x - 12, r.base + 4); ctx.lineTo(r.x + 12, r.base + 4); ctx.lineTo(r.x, r.base - r.len); }
      ctx.closePath(); ctx.fill();
    }
    // Kristalle
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '18px sans-serif';
    for(const g of gems){ g.t += 0.1; ctx.fillText('💎', g.x, g.y + Math.sin(g.t) * 3); }
    // Leuchtspur
    trail.forEach((t, i) => { ctx.fillStyle = `rgba(198,255,61,${i / trail.length * 0.4})`; ctx.fillRect(t.x, t.y - 1.5, 3, 3); });
    ctx.save(); ctx.translate(BX, bat.y); ctx.rotate(bat.vy * 0.06);
    ctx.font = '26px sans-serif'; ctx.fillText('🦇', 0, 0); ctx.restore();
    if(waiting && running){
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, H / 2 - 24, W, 48);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Fredoka, sans-serif';
      ctx.fillText(L('Drücken und halten zum Starten!', 'Press and hold to start!'), W / 2, H / 2);
    }
  }
  const down = () => { holding = true; waiting = false; };
  const up = () => { holding = false; };
  const kd = e => { if(e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w'){ e.preventDefault(); down(); } };
  const ku = e => { if(e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') up(); };
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); down(); });
  canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  window.__restartCurrent = start;
  start();
  return () => {
    running = false; cancelAnimationFrame(loopId);
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku);
    document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
  };
}
