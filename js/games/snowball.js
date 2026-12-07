import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// ⛄ SCHNEEBALLSCHLACHT – Hinter den Schneemauern tauchen Gegner auf. Triff sie mit Schneebällen!
// Aber Achtung: Sie werfen zurück. Klick auf anfliegende Schneebälle, um sie abzuwehren.
// Den Pinguin 🐧 nicht treffen – der ist dein Freund!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SPIELZEIT     = 60;                // Sekunden
const LEBEN         = D(5, 3, 2);
const ZEIGEN_ZEIT   = D(110, 80, 55);    // wie lange ein Gegner sichtbar ist (Bilder, 60 = 1 s)
const WURF_CHANCE   = D(0.2, 0.35, 0.5); // wie oft ein Gegner zurückwirft
const ANFLUG_ZEIT   = D(95, 75, 55);     // wie lange ein gegnerischer Schneeball fliegt
const GEGNER = ['🧒', '👧', '🧑', '👦', '🧔'];
// ------------------------------------
const W = 440, H = 340;
const WALLS = [{ x: 70, y: 150 }, { x: 220, y: 120 }, { x: 370, y: 150 }, { x: 140, y: 230 }, { x: 300, y: 230 }];

export function build(){
  const scoreEl = hud([L('Treffer', 'Hits'),'sbScore'], [L('Leben', 'Lives'),'sbLives'], [L('Zeit', 'Time'),'sbTime']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  canvas.style.cursor = 'crosshair';
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Klick/tipp auf die Gegner, um zu werfen. Klick auf anfliegende Schneebälle, um sie abzuwehren! 🐧 nicht treffen.', 'Click/tap the kids to throw. Click incoming snowballs to block them! Don\'t hit 🐧.')));
  addLeaderboardUI('snowball', 'Schneeballschlacht');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let foes, shots, incoming, flakes, pops, score, lives, time, spawnT, loopId, running, hitFlash;

  function start(){
    foes = []; shots = []; incoming = []; pops = []; score = 0; lives = LEBEN; time = SPIELZEIT * 60; spawnT = 30; running = true; hitFlash = 0;
    flakes = Array.from({ length: 50 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.5 + Math.random() * 1.5 }));
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function spawn(){
    const free = WALLS.map((w, i) => i).filter(i => !foes.some(f => f.wall === i));
    if(!free.length) return;
    const wall = free[Math.floor(Math.random() * free.length)];
    const friend = Math.random() < 0.12;
    foes.push({ wall, icon: friend ? '🐧' : GEGNER[Math.floor(Math.random() * GEGNER.length)], friend, t: 0, show: ZEIGEN_ZEIT, hit: false, thrown: false });
  }
  function loop(){
    if(!running) return;
    time--;
    spawnT--;
    if(spawnT <= 0){ spawn(); spawnT = Math.max(25, 60 - (SPIELZEIT * 60 - time) / 60); }
    for(const f of foes){
      f.t++;
      // Gegner wirft zurück, wenn er ganz oben ist
      if(!f.friend && !f.hit && !f.thrown && f.t === 30 && Math.random() < WURF_CHANCE){
        f.thrown = true;
        const w = WALLS[f.wall];
        incoming.push({ sx: w.x, sy: w.y - 30, tx: 60 + Math.random() * (W - 120), ty: H - 60 - Math.random() * 60, t: 0 });
      }
    }
    foes = foes.filter(f => f.t < f.show + 20);
    for(const s of shots){ s.t++; if(s.t === 12) landShot(s); }
    shots = shots.filter(s => s.t < 12);
    for(const b of incoming){
      b.t++;
      if(b.t >= ANFLUG_ZEIT){ b.dead = true; lives--; hitFlash = 30; sfx.explosion?.(); }
    }
    incoming = incoming.filter(b => !b.dead);
    flakes.forEach(f => { f.y += f.s; f.x += Math.sin(f.y / 20) * 0.3; if(f.y > H){ f.y = -5; f.x = Math.random() * W; } });
    pops.forEach(p => p.t++); pops = pops.filter(p => p.t < 40);
    if(hitFlash > 0) hitFlash--;
    hudUpd(); draw();
    if(lives <= 0 || time <= 0){ end(); return; }
    loopId = requestAnimationFrame(loop);
  }
  // Höhe des Gegners hinter der Mauer (0 = versteckt, 1 = ganz oben)
  const rise = f => f.t < 12 ? f.t / 12 : f.t > f.show ? Math.max(0, 1 - (f.t - f.show) / 12) : 1;
  function landShot(s){
    for(const f of foes){
      if(f.hit) continue;
      const w = WALLS[f.wall], fy = w.y - 18 - rise(f) * 22;
      if(rise(f) > 0.4 && Math.hypot(s.x - w.x, s.y - fy) < 24){
        f.hit = true; f.show = Math.min(f.show, f.t + 6);
        if(f.friend){ score = Math.max(0, score - 3); sfx.miss?.(); pops.push({ x: w.x, y: fy, t: 0, txt: '-3 🐧' }); }
        else { score++; sfx.pop?.(); pops.push({ x: w.x, y: fy, t: 0, txt: '+1' }); }
        return;
      }
    }
    pops.push({ x: s.x, y: s.y, t: 20, txt: '❄️' });
  }
  function click(x, y){
    if(!running) return;
    // zuerst: anfliegenden Schneeball abwehren?
    for(const b of incoming){
      const p = ballPos(b);
      if(Math.hypot(x - p.x, y - p.y) < p.r + 12){ b.dead = true; sfx.coin?.(); pops.push({ x: p.x, y: p.y, t: 0, txt: '🛡️' }); incoming = incoming.filter(i => !i.dead); return; }
    }
    shots.push({ x, y, t: 0 });
    sfx.hit?.();
  }
  function ballPos(b){
    const k = b.t / ANFLUG_ZEIT;
    return { x: b.sx + (b.tx - b.sx) * k, y: b.sy + (b.ty - b.sy) * k - Math.sin(k * Math.PI) * 60, r: 5 + k * 22 };
  }
  function end(){
    running = false;
    lives <= 0 ? sfx.lose() : sfx.win();
    over.querySelector('div').textContent = (lives <= 0 ? L('Eingeschneit! ', 'Snowed under! ') : L('Zeit um! ', 'Time up! ')) + L(`${score} Treffer`, `${score} hits`);
    over.classList.add('show');
    window.zzSaveHighScore?.('snowball', 'Schneeballschlacht', score);
  }
  function hudUpd(){
    document.getElementById('sbScore').textContent = score;
    document.getElementById('sbLives').textContent = '❤️'.repeat(Math.max(0, lives)) || '0';
    document.getElementById('sbTime').textContent = Math.ceil(time / 60);
  }
  function draw(){
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1E3A8A'); g.addColorStop(0.45, '#93C5FD'); g.addColorStop(0.46, '#F8FAFC'); g.addColorStop(1, '#E2E8F0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Gegner (hinter den Mauern, von oben nach unten gezeichnet)
    WALLS.forEach((w, i) => {
      const f = foes.find(f => f.wall === i);
      if(f){
        const r = rise(f);
        ctx.save(); ctx.beginPath(); ctx.rect(w.x - 40, 0, 80, w.y); ctx.clip();
        ctx.font = '34px sans-serif'; ctx.fillText(f.hit ? '😵' : f.icon, w.x, w.y + 10 - r * 32);
        ctx.restore();
      }
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w.x - 42, w.y + 20); ctx.lineTo(w.x - 42, w.y + 2); ctx.quadraticCurveTo(w.x, w.y - 10, w.x + 42, w.y + 2); ctx.lineTo(w.x + 42, w.y + 20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#E2E8F0'; ctx.fillRect(w.x - 42, w.y + 14, 84, 6);
    });
    // eigene Schneebälle (fliegen in den Bildschirm hinein → werden kleiner)
    for(const s of shots){
      const k = s.t / 12, sx = W / 2 + (s.x - W / 2) * k, sy = H + 10 + (s.y - H - 10) * k;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#94A3B8';
      ctx.beginPath(); ctx.arc(sx, sy, 14 - k * 9, 0, 7); ctx.fill(); ctx.stroke();
    }
    // gegnerische Schneebälle (werden größer)
    for(const b of incoming){
      const p = ballPos(b);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = b.t > ANFLUG_ZEIT * 0.7 ? '#EF4444' : '#64748B'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    flakes.forEach(f => { ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, 7); ctx.fill(); });
    for(const p of pops){
      ctx.globalAlpha = 1 - p.t / 40; ctx.fillStyle = '#7C3AED'; ctx.font = 'bold 18px Fredoka, sans-serif';
      ctx.fillText(p.txt, p.x, p.y - 20 - p.t * 0.6);
    }
    ctx.globalAlpha = 1;
    if(hitFlash > 0){ ctx.fillStyle = `rgba(255,255,255,${hitFlash / 40})`; ctx.fillRect(0, 0, W, H); }
  }
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    click((e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height));
  });
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); };
}
