import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🏹 BOGENSCHIESSEN – Ziel mit der Maus (oder ↑ ↓), Bogen spannen durch GEDRÜCKT halten, loslassen = Schuss.
// Pass auf den Wind auf! Die Mitte der Zielscheibe gibt 10 Punkte.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const PFEILE        = 10;                // Pfeile pro Runde
const MAX_WIND      = D(0.02, 0.05, 0.09); // wie stark der Wind höchstens weht
const SCHWERKRAFT   = 0.12;
const SCHEIBE_BEWEGT = D(false, false, true); // Schwer: die Zielscheibe bewegt sich
const ZIELHILFE     = D(true, false, false); // Einfach: gepunktete Flugbahn wird angezeigt
// ------------------------------------
const W = 480, H = 300, AX = 50, AY = H - 70, GROUND = H - 30;

export function build(){
  const scoreEl = hud([L('Punkte', 'Points'),'arScore'], [L('Pfeil', 'Arrow'),'arNum'], [L('Wind', 'Wind'),'arWind']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  canvas.style.touchAction = 'none';
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Maus/Finger zielt. Gedrückt halten = spannen, loslassen = schießen. Tastatur: ↑ ↓ zielen, Leertaste halten.', 'Mouse/finger aims. Hold = draw, release = shoot. Keyboard: ↑ ↓ to aim, hold Space.')));
  addLeaderboardUI('archery', 'Bogenschießen');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let gen = 0, angle, pull, drawing, arrow, stuck, wind, target, score, n, loopId, running, msg, msgT, keys = {}, t;

  function start(){
    score = 0; n = 0; stuck = []; running = true; t = 0; gen++;
    over.classList.remove('show');
    next();
    cancelAnimationFrame(loopId); loop();
  }
  function next(){
    angle = -0.25; pull = 0; drawing = false; arrow = null;
    wind = (Math.random() * 2 - 1) * MAX_WIND;
    target = { x: 300 + Math.random() * 140, y: 110 + Math.random() * 90, r: 34, base: 0, vy: SCHEIBE_BEWEGT ? 0.8 : 0 };
    target.base = target.y;
    hudUpd();
  }
  function release(){
    if(!drawing || arrow) return;
    drawing = false;
    if(pull < 0.08){ pull = 0; return; }
    const sp = 4 + pull * 11;
    arrow = { x: AX + 20, y: AY - 20, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp };
    sfx.hit?.(); pull = 0;
  }
  function loop(){
    if(!running) return;
    t++;
    if(keys.ArrowUp) angle -= 0.015; if(keys.ArrowDown) angle += 0.015;
    angle = Math.max(-1.3, Math.min(0.3, angle));
    if(drawing) pull = Math.min(1, pull + 0.02);
    if(SCHEIBE_BEWEGT) target.y = target.base + Math.sin(t * 0.03) * 45;
    if(arrow){
      arrow.vy += SCHWERKRAFT; arrow.vx += wind;
      arrow.x += arrow.vx; arrow.y += arrow.vy;
      // Treffer an der Scheibe (Scheibe steht senkrecht bei target.x)
      if(arrow.x >= target.x - 4 && arrow.x - arrow.vx < target.x - 4){
        const dy = Math.abs(arrow.y - target.y);
        if(dy <= target.r){
          const p = Math.max(1, 10 - Math.floor(dy / target.r * 10));
          land(p, { x: target.x - 4, y: arrow.y, a: Math.atan2(arrow.vy, arrow.vx), onTarget: true, off: arrow.y - target.y });
          return frame();
        }
      }
      if(arrow.y > GROUND || arrow.x > W + 20 || arrow.x < -20){
        land(0, { x: Math.min(W - 5, arrow.x), y: Math.min(GROUND, arrow.y), a: Math.atan2(arrow.vy, arrow.vx) });
      }
    }
    frame();
  }
  function frame(){
    if(msgT > 0) msgT--;
    hudUpd(); draw();
    if(running) loopId = requestAnimationFrame(loop);
  }
  function land(p, s){
    arrow = null; score += p; n++;
    msg = p === 10 ? L('VOLLTREFFER! 10', 'BULLSEYE! 10') : p ? '+' + p : L('Daneben!', 'Missed!'); msgT = 70;
    p ? (p >= 8 ? sfx.coin?.() : sfx.pop?.()) : sfx.miss?.();
    stuck = s.onTarget ? [s] : [];
    const g = gen;
    if(n >= PFEILE){ setTimeout(() => { if(g === gen) end(); }, 900); return; }
    setTimeout(() => { if(running && g === gen) { stuck = []; next(); } }, 1000);
  }
  function end(){
    if(!running) return;
    running = false; sfx.win();
    over.querySelector('div').textContent = L(`${score} Punkte mit ${PFEILE} Pfeilen! 🏹`, `${score} points with ${PFEILE} arrows! 🏹`);
    over.classList.add('show');
    window.zzSaveHighScore?.('archery', 'Bogenschießen', score);
  }
  function hudUpd(){
    document.getElementById('arScore').textContent = score;
    document.getElementById('arNum').textContent = Math.min(n + 1, PFEILE) + '/' + PFEILE;
    const w = Math.round(wind / Math.max(0.001, MAX_WIND) * 3);
    document.getElementById('arWind').textContent = w === 0 ? '–' : (w > 0 ? '→'.repeat(w) : '←'.repeat(-w));
  }
  function draw(){
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#7DD3FC'); g.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#4ADE80'; ctx.fillRect(0, GROUND, W, H - GROUND);
    // Wind-Fähnchen
    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2, GROUND); ctx.lineTo(W / 2, GROUND - 60); ctx.stroke();
    ctx.fillStyle = '#EF4444'; ctx.beginPath(); ctx.moveTo(W / 2, GROUND - 60); ctx.lineTo(W / 2 + wind / Math.max(0.001, MAX_WIND) * 30 + (wind >= 0 ? 4 : -4), GROUND - 54 + Math.sin(t * 0.2) * 2); ctx.lineTo(W / 2, GROUND - 48); ctx.fill();
    // Zielscheibe (von der Seite + Vorderansicht als Ringe)
    ctx.fillStyle = '#92400E'; ctx.fillRect(target.x + 2, target.y, 6, GROUND - target.y);
    const cols = ['#fff', '#111', '#3B82F6', '#EF4444', '#FACC15'];
    for(let i = 0; i < 5; i++){ ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.ellipse(target.x, target.y, 7, target.r * (1 - i * 0.2), 0, 0, 7); ctx.fill(); }
    // steckende Pfeile
    for(const s of stuck){ drawArrow(s.x, target.y + s.off, s.a); }
    // Bogenschütze
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '34px sans-serif'; ctx.fillText('🧍', AX, AY + 4);
    ctx.save(); ctx.translate(AX + 14, AY - 20); ctx.rotate(angle);
    ctx.strokeStyle = '#78350F'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 22, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.cos(-1.2) * 22, Math.sin(-1.2) * 22); ctx.lineTo(-pull * 14, 0); ctx.lineTo(Math.cos(1.2) * 22, Math.sin(1.2) * 22); ctx.stroke();
    if(!arrow){ ctx.restore(); drawArrow(AX + 14 + Math.cos(angle) * (24 - pull * 14), AY - 20 + Math.sin(angle) * (24 - pull * 14), angle); }
    else ctx.restore();
    if(arrow) drawArrow(arrow.x, arrow.y, Math.atan2(arrow.vy, arrow.vx));
    // Zielhilfe
    if(ZIELHILFE && !arrow){
      const sp = 4 + Math.max(pull, 0.5) * 11; let x = AX + 20, y = AY - 20, vx = Math.cos(angle) * sp, vy = Math.sin(angle) * sp;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for(let i = 0; i < 40; i++){ vy += SCHWERKRAFT; vx += wind; x += vx; y += vy; if(i % 3 === 0){ ctx.beginPath(); ctx.arc(x, y, 1.5, 0, 7); ctx.fill(); } }
    }
    // Kraft
    if(drawing){ ctx.fillStyle = '#1F2937'; ctx.fillRect(AX - 25, AY + 30, 60, 8); ctx.fillStyle = pull > 0.85 ? '#EF4444' : '#22C55E'; ctx.fillRect(AX - 25, AY + 30, 60 * pull, 8); }
    if(msgT > 0){ ctx.font = 'bold 30px Fredoka, sans-serif'; ctx.fillStyle = '#7C3AED'; ctx.fillText(msg, W / 2, 50); }
  }
  function drawArrow(x, y, a){
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.strokeStyle = '#78350F'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.fillStyle = '#6B7280'; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-3, -3); ctx.lineTo(-3, 3); ctx.fill();
    ctx.fillStyle = '#EF4444'; ctx.fillRect(-28, -3, 6, 2); ctx.fillRect(-28, 1, 6, 2);
    ctx.restore();
  }
  function aimAt(e){
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width), y = (e.clientY - r.top) * (canvas.height / r.height);
    angle = Math.max(-1.3, Math.min(0.3, Math.atan2(y - (AY - 20), Math.max(10, x - AX))));
  }
  canvas.addEventListener('pointerdown', e => { if(!running || arrow) return; aimAt(e); drawing = true; });
  canvas.addEventListener('pointermove', e => { if(!arrow) aimAt(e); });
  const pu = () => release();
  document.addEventListener('pointerup', pu);
  const kd = e => {
    if(['ArrowUp', 'ArrowDown'].includes(e.key)){ keys[e.key] = true; e.preventDefault(); }
    if(e.key === ' '){ e.preventDefault(); if(!e.repeat && running && !arrow) drawing = true; }
  };
  const ku = e => { keys[e.key] = false; if(e.key === ' ') release(); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); document.removeEventListener('pointerup', pu); };
}
