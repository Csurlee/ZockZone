import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🥌 EISSTOCKSCHIESSEN – Schieb deine Steine möglichst nah an die Mitte der Zielscheibe!
// Du und der Computer schießt abwechselnd. Du darfst gegnerische Steine wegschubsen.
// Wer am Ende den Stein am nächsten an der Mitte hat, bekommt Punkte.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const STEINE      = 4;                   // Steine pro Spieler und Durchgang
const DURCHGAENGE = 3;                   // wie viele Durchgänge (Ends)
const COMPUTER_UNGENAU = D(0.22, 0.12, 0.05); // wie ungenau der Computer schießt
const REIBUNG     = 0.985;               // je näher an 1, desto weiter rutschen die Steine
const FARBE_DU    = '#FACC15';
const FARBE_CPU   = '#EF4444';
// ------------------------------------
const W = 300, H = 440, R = 11, HX = W / 2, HY = 100, HR = 56, SX = W / 2, SY = H - 34;

export function build(){
  const scoreEl = hud([L('Du', 'You'),'cuMe'], [L('Computer', 'Computer'),'cuCpu'], [L('Durchgang', 'End'),'cuEnd']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  canvas.style.touchAction = 'none';
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Maus/Finger (oder ← →) zielt. Gedrückt halten = Kraft aufladen, loslassen = schieben.', 'Mouse/finger (or ← →) aims. Hold = charge power, release = slide.')));
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let stones, turn, thrown, endNo, pts, aim, power, charging, phase, loopId, running, keys = {}, msg, msgT, timer;

  function start(){
    clearTimeout(timer);
    pts = { me: 0, cpu: 0 }; endNo = 1; running = true; msg = ''; msgT = 0;
    over.classList.remove('show');
    newEnd();
    cancelAnimationFrame(loopId); loop();
  }
  function newEnd(){
    stones = []; thrown = { me: 0, cpu: 0 };
    turn = endNo % 2 ? 'me' : 'cpu';   // abwechselnd anfangen
    ready();
  }
  function ready(){
    aim = 0; power = 0; charging = false; phase = 'aim';
    hudUpd();
    if(turn === 'cpu'){ phase = 'cpuwait'; timer = setTimeout(cpuThrow, 900); }
  }
  function throwStone(who, angle, pw){
    const sp = 2 + pw * 6;
    stones.push({ who, x: SX, y: SY, vx: Math.sin(angle) * sp, vy: -Math.cos(angle) * sp });
    thrown[who]++; phase = 'slide'; sfx.hit?.();
  }
  function cpuThrow(){
    if(!running) return;
    // Ziel: die Mitte – oder einen gelben Stein, der näher an der Mitte liegt, wegschießen
    let tx = HX, ty = HY, hard = false;
    const myBest = stones.filter(s => s.who === 'me').sort((a, b) => dc(a) - dc(b))[0];
    const cpuBest = stones.filter(s => s.who === 'cpu').sort((a, b) => dc(a) - dc(b))[0];
    if(myBest && dc(myBest) < HR && (!cpuBest || dc(myBest) < dc(cpuBest))){ tx = myBest.x; ty = myBest.y; hard = true; }
    const dx = tx - SX, dy = SY - ty, d = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, dy) + (Math.random() - 0.5) * COMPUTER_UNGENAU * 0.5;
    const need = d * (1 - REIBUNG) * (hard ? 1.5 : 1);           // nötiges Tempo für diese Strecke
    let pw = (need - 2) / 6; pw = Math.max(0, Math.min(1, pw + (Math.random() - 0.5) * COMPUTER_UNGENAU));
    throwStone('cpu', angle, pw);
  }
  const dc = s => Math.hypot(s.x - HX, s.y - HY);
  function physics(){
    for(let step = 0; step < 4; step++){
      for(const s of stones){ s.x += s.vx / 4; s.y += s.vy / 4; }
      for(let i = 0; i < stones.length; i++) for(let j = i + 1; j < stones.length; j++){
        const a = stones[i], b = stones[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if(d < 2 * R && d > 0){
          const nx = dx / d, ny = dy / d, ov = 2 * R - d;
          a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2;
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if(rel > 0){ a.vx -= rel * nx * 0.95; a.vy -= rel * ny * 0.95; b.vx += rel * nx * 0.95; b.vy += rel * ny * 0.95; sfx.pop?.(); }
        }
      }
    }
    for(const s of stones){
      s.vx *= REIBUNG; s.vy *= REIBUNG;
      if(Math.hypot(s.vx, s.vy) < 0.05){ s.vx = 0; s.vy = 0; }
      if(s.x < R || s.x > W - R || s.y < -R) s.out = true;
    }
    stones = stones.filter(s => !s.out);
    return stones.some(s => s.vx || s.vy);
  }
  function afterSlide(){
    if(thrown.me >= STEINE && thrown.cpu >= STEINE) return scoreEnd();
    turn = turn === 'me' ? (thrown.cpu < STEINE ? 'cpu' : 'me') : (thrown.me < STEINE ? 'me' : 'cpu');
    ready();
  }
  function scoreEnd(){
    const inHouse = stones.filter(s => dc(s) < HR + R).sort((a, b) => dc(a) - dc(b));
    let txt;
    if(!inHouse.length){ txt = L('Niemand im Ziel – 0 Punkte', 'Nobody in the house – 0 points'); }
    else {
      const who = inHouse[0].who; let n = 0;
      for(const s of inHouse){ if(s.who !== who) break; n++; }
      pts[who] += n;
      txt = who === 'me' ? L(`Du bekommst ${n} Punkt${n > 1 ? 'e' : ''}!`, `You score ${n}!`) : L(`Computer bekommt ${n} Punkt${n > 1 ? 'e' : ''}`, `Computer scores ${n}`);
      who === 'me' ? sfx.coin?.() : sfx.miss?.();
    }
    msg = txt; msgT = 120; phase = 'scored'; hudUpd();
    timer = setTimeout(() => {
      if(!running) return;
      if(endNo >= DURCHGAENGE) return finish();
      endNo++; newEnd();
    }, 2200);
  }
  function finish(){
    running = false;
    const r = pts.me > pts.cpu ? 'me' : pts.me < pts.cpu ? 'cpu' : 'draw';
    r === 'me' ? sfx.win() : sfx.lose?.();
    over.querySelector('div').textContent = (r === 'me' ? L('Du gewinnst! 🥌🎉 ', 'You win! 🥌🎉 ') : r === 'cpu' ? L('Der Computer gewinnt! ', 'The computer wins! ') : L('Unentschieden! ', 'Draw! ')) + `${pts.me} : ${pts.cpu}`;
    over.classList.add('show');
  }
  function loop(){
    if(!running) return;
    if(phase === 'aim'){
      if(keys.ArrowLeft) aim -= 0.012; if(keys.ArrowRight) aim += 0.012;
      aim = Math.max(-0.45, Math.min(0.45, aim));
      if(charging) power = Math.min(1, power + 0.012);
    } else if(phase === 'slide'){
      if(!physics()){ phase = 'wait'; timer = setTimeout(afterSlide, 500); }
    }
    if(msgT > 0) msgT--;
    draw();
    loopId = requestAnimationFrame(loop);
  }
  function hudUpd(){
    document.getElementById('cuMe').textContent = pts.me;
    document.getElementById('cuCpu').textContent = pts.cpu;
    document.getElementById('cuEnd').textContent = endNo + '/' + DURCHGAENGE;
  }
  function stone(x, y, col){
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(x + 2, y + 3, R, 0, 7); ctx.fill();
    ctx.fillStyle = '#6B7280'; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, R * 0.65, 0, 7); ctx.fill();
    ctx.fillStyle = '#374151'; ctx.fillRect(x - 2, y - 6, 4, 8);
  }
  function draw(){
    ctx.fillStyle = '#E0F2FE'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)'; ctx.lineWidth = 1;
    for(let i = 0; i < 12; i++){ ctx.beginPath(); ctx.moveTo((i * 37) % W, 0); ctx.lineTo((i * 61) % W, H); ctx.stroke(); }
    [[HR, '#3B82F6'], [HR * 0.72, '#fff'], [HR * 0.45, '#EF4444'], [HR * 0.18, '#fff']].forEach(([r, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(HX, HY, r, 0, 7); ctx.fill(); });
    ctx.strokeStyle = '#94A3B8'; ctx.beginPath(); ctx.moveTo(0, SY - 26); ctx.lineTo(W, SY - 26); ctx.stroke();
    for(const s of stones) stone(s.x, s.y, s.who === 'me' ? FARBE_DU : FARBE_CPU);
    // Steine, die noch übrig sind
    for(let i = 0; i < STEINE - thrown.me; i++) stone(14 + i * 14, H - 14, FARBE_DU);
    for(let i = 0; i < STEINE - thrown.cpu; i++) stone(W - 14 - i * 14, H - 14, FARBE_CPU);
    if(phase === 'aim' && turn === 'me'){
      stone(SX, SY, FARBE_DU);
      ctx.strokeStyle = 'rgba(30,41,59,0.5)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(SX, SY); ctx.lineTo(SX + Math.sin(aim) * 300, SY - Math.cos(aim) * 300); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#1F2937'; ctx.fillRect(SX + 30, SY - 40, 10, 50);
      ctx.fillStyle = power > 0.8 ? '#EF4444' : '#22C55E'; ctx.fillRect(SX + 30, SY + 10 - 50 * power, 10, 50 * power);
    }
    if(phase === 'cpuwait') stone(SX, SY, FARBE_CPU);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if(msgT > 0){ ctx.fillStyle = '#1E1B4B'; ctx.font = 'bold 17px Fredoka, sans-serif'; ctx.fillText(msg, W / 2, H / 2 + 40); }
    else if(phase === 'aim' && turn === 'me'){ ctx.fillStyle = '#334155'; ctx.font = '13px Fredoka, sans-serif'; ctx.fillText(L('Du bist dran!', 'Your turn!'), W / 2, H / 2 + 40); }
  }
  function aimAt(e){
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width), y = (e.clientY - r.top) * (canvas.height / r.height);
    aim = Math.max(-0.45, Math.min(0.45, Math.atan2(x - SX, Math.max(20, SY - y))));
  }
  const release = () => { if(phase === 'aim' && turn === 'me' && charging){ charging = false; throwStone('me', aim, power); power = 0; } };
  canvas.addEventListener('pointerdown', e => { if(phase === 'aim' && turn === 'me'){ aimAt(e); charging = true; } });
  canvas.addEventListener('pointermove', e => { if(phase === 'aim' && turn === 'me') aimAt(e); });
  document.addEventListener('pointerup', release);
  const kd = e => {
    if(['ArrowLeft', 'ArrowRight'].includes(e.key)){ keys[e.key] = true; e.preventDefault(); }
    if(e.key === ' '){ e.preventDefault(); if(!e.repeat && phase === 'aim' && turn === 'me') charging = true; }
  };
  const ku = e => { keys[e.key] = false; if(e.key === ' ') release(); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  window.__restartCurrent = start;
  start();
  return () => { running = false; clearTimeout(timer); cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); document.removeEventListener('pointerup', release); };
}
