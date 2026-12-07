import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// ⚽ ELFMETERSCHIESSEN – 1. Klick: Ziel wählen (das Fadenkreuz wandert). 2. Klick: Schusskraft.
// Zu fest = drüber! Zu schwach = der Torwart hält leicht. Ecken sind schwer zu halten.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SCHUESSE      = 10;                // Schüsse pro Runde
const ZIEL_TEMPO    = D(0.025, 0.035, 0.05); // wie schnell das Fadenkreuz wandert
const KRAFT_TEMPO   = D(0.018, 0.025, 0.035); // wie schnell die Kraft-Leiste läuft
const TORWART_GUT   = D(0.35, 0.5, 0.65);  // wie oft der Torwart die richtige Ecke ahnt
// ------------------------------------
const W = 440, H = 320;
const GX = 70, GY = 60, GW = 300, GH = 130;   // das Tor

export function build(){
  const scoreEl = hud([L('Tore', 'Goals'),'peGoals'], [L('Schuss', 'Shot'),'peShot'], [L('Bestwert', 'Best'),'peBest']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Leertaste oder Klick: 1× = Ziel festlegen, 2× = Kraft festlegen. Grüner Bereich = perfekt!', 'Space or click: 1st = lock aim, 2nd = lock power. Green zone = perfect!')));
  addLeaderboardUI('penalty', 'Elfmeterschießen');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let phase, t, aim, power, pdir, shot, goals, best = 0, ball, keeper, result, loopId, running, history;

  function start(){
    goals = 0; shot = 0; history = []; running = true;
    over.classList.remove('show');
    newShot();
    cancelAnimationFrame(loopId); loop();
  }
  function newShot(){
    phase = 'aim'; t = Math.random() * 10; aim = { x: 0.5, y: 0.5 }; power = 0; pdir = 1; result = null;
    ball = { x: W / 2, y: H - 40, r: 12, k: 0 };
    keeper = { x: W / 2, dive: 0, dir: 0 };
    hudUpd();
  }
  function press(){
    if(!running) return;
    if(phase === 'aim'){ phase = 'power'; sfx.pop?.(); }
    else if(phase === 'power'){ phase = 'fly'; shoot(); }
  }
  function shoot(){
    sfx.hit?.();
    // Torwart entscheidet sich für eine Seite
    const side = aim.x < 0.4 ? -1 : aim.x > 0.6 ? 1 : 0;
    keeper.dir = Math.random() < TORWART_GUT ? side : [-1, 0, 1][Math.floor(Math.random() * 3)];
    // Kraft: 0.55–0.85 ist gut, darüber geht er hoch, darunter ist er langsam
    const over_ = Math.max(0, power - 0.85) * 3;
    ball.tx = GX + aim.x * GW; ball.ty = GY + aim.y * GH - over_ * 140;
    ball.speed = 0.02 + power * 0.035;
  }
  function loop(){
    if(!running) return;
    t += 1;
    if(phase === 'aim'){
      aim.x = 0.5 + Math.sin(t * ZIEL_TEMPO * 1.7) * 0.55;
      aim.y = 0.5 + Math.sin(t * ZIEL_TEMPO * 2.9 + 1) * 0.55;
    } else if(phase === 'power'){
      power += KRAFT_TEMPO * pdir;
      if(power >= 1){ power = 1; pdir = -1; } if(power <= 0){ power = 0; pdir = 1; }
    } else if(phase === 'fly'){
      ball.k = Math.min(1, ball.k + ball.speed);
      keeper.dive = Math.min(1, keeper.dive + 0.06);
      keeper.x = W / 2 + keeper.dir * keeper.dive * 110;
      if(ball.k >= 1 && !result) judge();
    } else if(phase === 'done'){
      if(t > 70){
        shot++;
        if(shot >= SCHUESSE){ end(); return; }
        newShot();
      }
    }
    draw();
    loopId = requestAnimationFrame(loop);
  }
  function judge(){
    const bx = ball.tx, by = ball.ty;
    const inGoal = bx > GX + 6 && bx < GX + GW - 6 && by > GY + 6 && by < GY + GH;
    // Torwart erreicht: Körper um keeper.x, Reichweite je nach Höhe (schlechter oben in den Ecken)
    const reach = keeper.dir === 0 ? 50 : 62;
    const kx = keeper.x, slow = ball.speed < 0.04;
    // Ein hechtender Torwart kommt nicht ganz hoch: oben in den Ecken ist der Ball (fast) nicht zu halten
    const highEnough = keeper.dir === 0 || slow || by > GY + 40;
    const saved = inGoal && highEnough && Math.abs(bx - kx) < reach + (slow ? 25 : 0);
    if(!inGoal){ result = L('Daneben!', 'Missed!'); sfx.miss?.(); history.push('❌'); }
    else if(saved){ result = L('Gehalten!', 'Saved!'); sfx.miss?.(); history.push('🧤'); }
    else { result = L('TOOOR!', 'GOAL!'); goals++; sfx.coin?.(); history.push('⚽'); }
    phase = 'done'; t = 0; hudUpd();
  }
  function end(){
    running = false;
    if(goals > best) best = goals;
    hudUpd(); sfx.win();
    over.querySelector('div').textContent = L(`${goals} von ${SCHUESSE} Toren! ⚽`, `${goals} of ${SCHUESSE} goals! ⚽`);
    over.classList.add('show');
    window.zzSaveHighScore?.('penalty', 'Elfmeterschießen', goals);
  }
  function hudUpd(){
    document.getElementById('peGoals').textContent = goals;
    document.getElementById('peShot').textContent = Math.min(shot + 1, SCHUESSE) + '/' + SCHUESSE;
    document.getElementById('peBest').textContent = best;
  }
  function draw(){
    ctx.fillStyle = '#60A5FA'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 20, W, 40);   // Tribüne
    for(let i = 0; i < 44; i++){ ctx.fillStyle = ['#F87171', '#FACC15', '#fff', '#A78BFA'][i % 4]; ctx.beginPath(); ctx.arc(5 + i * 10, 35 + (i % 3) * 8, 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#16A34A'; ctx.fillRect(0, GY + GH - 30, W, H);
    for(let i = 0; i < 8; i++){ ctx.fillStyle = i % 2 ? '#15803D' : '#16A34A'; ctx.fillRect(0, GY + GH + i * 18, W, 18); }
    // Netz
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(GX, GY, GW, GH);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for(let x = GX; x <= GX + GW; x += 12){ ctx.beginPath(); ctx.moveTo(x, GY); ctx.lineTo(x, GY + GH); ctx.stroke(); }
    for(let y = GY; y <= GY + GH; y += 12){ ctx.beginPath(); ctx.moveTo(GX, y); ctx.lineTo(GX + GW, y); ctx.stroke(); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(GX, GY + GH); ctx.lineTo(GX, GY); ctx.lineTo(GX + GW, GY); ctx.lineTo(GX + GW, GY + GH); ctx.stroke();
    // Torwart
    ctx.save(); ctx.translate(keeper.x, GY + GH - 30); ctx.rotate(keeper.dir * keeper.dive * 1.1);
    ctx.fillStyle = '#F97316'; ctx.fillRect(-14, -50, 28, 50);
    ctx.fillStyle = '#FCD34D'; ctx.beginPath(); ctx.arc(0, -62, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#F97316'; ctx.fillRect(-40, -48, 26, 8); ctx.fillRect(14, -48, 26, 8);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-42, -44, 7, 0, 7); ctx.arc(42, -44, 7, 0, 7); ctx.fill();
    ctx.restore();
    // Ball
    let bx = ball.x, by = ball.y, br = ball.r;
    if(phase === 'fly' || phase === 'done'){
      const k = ball.k;
      bx = ball.x + (ball.tx - ball.x) * k; by = ball.y + (ball.ty - ball.y) * k - Math.sin(k * Math.PI) * 30; br = ball.r * (1 - k * 0.45);
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(bx, by, br * 0.35, 0, 7); ctx.fill();
    // Fadenkreuz
    if(phase === 'aim' || phase === 'power'){
      const ax = GX + aim.x * GW, ay = GY + aim.y * GH;
      ctx.strokeStyle = phase === 'aim' ? '#FACC15' : '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ax, ay, 12, 0, 7); ctx.moveTo(ax - 18, ay); ctx.lineTo(ax + 18, ay); ctx.moveTo(ax, ay - 18); ctx.lineTo(ax, ay + 18); ctx.stroke();
    }
    // Kraft-Leiste
    if(phase === 'power' || phase === 'aim'){
      const bxx = W - 34, byy = H - 130, bh = 110;
      ctx.fillStyle = '#1F2937'; ctx.fillRect(bxx, byy, 18, bh);
      ctx.fillStyle = '#22C55E'; ctx.fillRect(bxx, byy + bh * (1 - 0.85), 18, bh * 0.3);
      ctx.fillStyle = '#EF4444'; ctx.fillRect(bxx, byy, 18, bh * 0.15);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(bxx - 4, byy + bh * (1 - power) - 2, 26, 4);
    }
    // Ergebnis + Verlauf
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if(result){ ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.font = 'bold 40px Fredoka, sans-serif'; ctx.strokeText(result, W / 2, H / 2 + 50); ctx.fillText(result, W / 2, H / 2 + 50); }
    ctx.font = '16px sans-serif'; ctx.fillText(history.join(' '), W / 2, 10);
    if(phase === 'aim' && !result){ ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Fredoka, sans-serif'; ctx.fillText(L('Klick = Ziel festlegen', 'Click = lock aim'), W / 2, H - 12); }
    if(phase === 'power'){ ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Fredoka, sans-serif'; ctx.fillText(L('Klick = Kraft festlegen', 'Click = lock power'), W / 2, H - 12); }
  }
  const kd = e => { if(e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); press(); } };
  canvas.addEventListener('pointerdown', press);
  document.addEventListener('keydown', kd);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); };
}
