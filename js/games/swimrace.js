import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🏊 SCHWIMMRENNEN – Drück abwechselnd ← und → (links, rechts, links, rechts …), um zu schwimmen.
// Zweimal dieselbe Taste = verschluckt! Wer ist zuerst am Ende des Beckens?
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const BAHN_LAENGE   = 50;                 // Meter
const ZUG_KRAFT     = 0.55;               // wie viel Schwung ein richtiger Zug gibt
const MAX_TEMPO     = 2.6;                // Höchstgeschwindigkeit (Meter pro Sekunde × 1)
const GEGNER_TEMPO  = D(1.15, 1.6, 2.0);  // wie schnell die Computer-Schwimmer sind
const GEGNER = ['🐬', '🐢', '🦦'];
// ------------------------------------
const W = 460, H = 300, LANES = 4, POOL_L = 40, POOL_R = W - 30;

export function build(){
  const scoreEl = hud([L('Meter', 'Metres'),'swDist'], [L('Zeit', 'Time'),'swTime'], [L('Bestzeit', 'Best'),'swBest']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  const pads = document.createElement('div'); pads.style.cssText = 'display:flex; gap:12px; margin-top:8px;';
  const mkPad = txt => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'width:90px; height:56px; font-size:26px; border:none; border-radius:12px; background:#0EA5E9; color:#fff; cursor:pointer; touch-action:manipulation;'; return b; };
  const padL = mkPad('⬅️'), padR = mkPad('➡️'); pads.append(padL, padR);
  playerBody.append(scoreEl, wrap, pads, mkHint(L('Drück abwechselnd ← und → (oder A und D, oder die zwei Knöpfe). Zweimal die gleiche Taste bremst dich!', 'Press ← and → in turn (or A and D, or the two buttons). The same key twice slows you down!')));
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let me, cpus, last, phase, countdown, t, loopId, best = null, finished, splash;

  function start(){
    me = { x: 0, v: 0, stroke: 0, choke: 0, done: null };
    cpus = GEGNER.map((icon, i) => ({ icon, x: 0, v: 0, base: GEGNER_TEMPO * (0.92 + i * 0.06 + Math.random() * 0.05), done: null, stroke: 0 }));
    last = null; phase = 'count'; countdown = 180; t = 0; finished = []; splash = [];
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function press(side){
    if(phase !== 'swim' || me.done !== null) return;
    if(me.choke > 0) return;
    if(side === last){ me.choke = 25; me.v *= 0.4; sfx.miss?.(); return; }
    last = side; me.v = Math.min(MAX_TEMPO, me.v + ZUG_KRAFT); me.stroke++;
    splash.push({ x: me.x, lane: 0, t: 0 });
    sfx.pop?.();
  }
  function loop(){
    const dt = 1 / 60;
    if(phase === 'count'){ countdown--; if(countdown <= 0){ phase = 'swim'; sfx.coin?.(); } }
    else if(phase === 'swim'){
      t += dt;
      if(me.choke > 0) me.choke--;
      if(me.done === null){
        me.x += me.v * dt * 1.6; me.v *= 0.975;
        if(me.x >= BAHN_LAENGE){ me.x = BAHN_LAENGE; me.done = t; finished.push('me'); sfx.coin?.(); }
      }
      cpus.forEach((c, i) => {
        if(c.done !== null) return;
        const target = c.base * (1 + Math.sin(t * 2 + i) * 0.08);
        c.v += (target - c.v) * 0.05;
        c.x += c.v * dt * 1.6;
        c.stroke += c.v * 0.05;
        if(c.x >= BAHN_LAENGE){ c.x = BAHN_LAENGE; c.done = t; finished.push(i); }
      });
      if(me.done !== null && cpus.every(c => c.done !== null)) { phase = 'end'; end(); }
      else if(me.done !== null && t - me.done > 4){ phase = 'end'; end(); }
    }
    splash.forEach(s => s.t++); splash = splash.filter(s => s.t < 20);
    hudUpd(); draw();
    if(phase !== 'end') loopId = requestAnimationFrame(loop);
  }
  function end(){
    const place = finished.indexOf('me') + 1;
    if(place === 1) sfx.win(); else sfx.lose?.();
    if(best === null || me.done < best) best = me.done;
    hudUpd();
    const medal = ['🥇', '🥈', '🥉', '4.'][place - 1];
    over.querySelector('div').textContent = L(`${medal} Platz ${place} – ${me.done.toFixed(2)} s`, `${medal} Place ${place} – ${me.done.toFixed(2)} s`);
    over.classList.add('show');
  }
  function hudUpd(){
    document.getElementById('swDist').textContent = Math.floor(me.x) + ' m';
    document.getElementById('swTime').textContent = t.toFixed(1) + ' s';
    document.getElementById('swBest').textContent = best === null ? '–' : best.toFixed(2) + ' s';
  }
  const laneY = i => 40 + i * ((H - 60) / LANES) + (H - 60) / LANES / 2;
  const xOf = m => POOL_L + (POOL_R - POOL_L) * m / BAHN_LAENGE;
  function draw(){
    ctx.fillStyle = '#CBD5E1'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0284C7'; ctx.fillRect(POOL_L - 10, 30, POOL_R - POOL_L + 20, H - 40);
    // Wellen
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
    for(let y = 40; y < H - 10; y += 14){ ctx.beginPath(); for(let x = POOL_L - 10; x < POOL_R + 10; x += 8) ctx.lineTo(x, y + Math.sin((x + t * 60) / 15) * 2); ctx.stroke(); }
    // Bahnleinen
    for(let i = 1; i < LANES; i++){
      const y = 40 + i * ((H - 60) / LANES);
      for(let x = POOL_L - 10; x < POOL_R + 10; x += 10){ ctx.fillStyle = (x / 10) % 2 ? '#F43F5E' : '#fff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    }
    // Ziellinie
    ctx.fillStyle = '#FACC15'; ctx.fillRect(POOL_R - 2, 30, 4, H - 40);
    ctx.font = '13px Fredoka, sans-serif'; ctx.fillStyle = '#334155'; ctx.textAlign = 'center';
    ctx.fillText('START', POOL_L - 2, 22); ctx.fillText(L('ZIEL', 'FINISH'), POOL_R, 22);
    ctx.textBaseline = 'middle'; ctx.font = '28px sans-serif';
    const swimmers = [{ icon: '🏊', x: me.x, stroke: me.stroke, choke: me.choke }, ...cpus];
    swimmers.forEach((s, i) => {
      const bob = Math.sin(s.stroke * 1.5) * 3;
      ctx.save(); ctx.translate(xOf(s.x), laneY(i) + bob);
      if(i > 0) ctx.scale(-1, 1);   // Tiere schauen nach rechts
      ctx.fillText(s.icon, 0, 0);
      ctx.restore();
      if(i === 0){ ctx.font = 'bold 12px Fredoka, sans-serif'; ctx.fillStyle = '#FACC15'; ctx.fillText(L('DU', 'YOU'), xOf(s.x), laneY(0) - 22); ctx.font = '28px sans-serif'; }
      if(i === 0 && s.choke > 0){ ctx.font = '18px sans-serif'; ctx.fillText('💦', xOf(s.x) + 18, laneY(0) - 14); ctx.font = '28px sans-serif'; }
    });
    for(const s of splash){ ctx.globalAlpha = 1 - s.t / 20; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(xOf(s.x) - 16, laneY(0) + 6, 3 + s.t * 0.4, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    if(phase === 'count'){
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 64px Fredoka, sans-serif';
      ctx.fillText(Math.ceil(countdown / 60), W / 2, H / 2);
    }
  }
  const kd = e => {
    if(e.repeat) return;
    if(e.key === 'ArrowLeft' || e.key === 'a'){ e.preventDefault(); press('L'); }
    if(e.key === 'ArrowRight' || e.key === 'd'){ e.preventDefault(); press('R'); }
  };
  padL.addEventListener('pointerdown', e => { e.preventDefault(); press('L'); });
  padR.addEventListener('pointerdown', e => { e.preventDefault(); press('R'); });
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { phase = 'end'; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); };
}
