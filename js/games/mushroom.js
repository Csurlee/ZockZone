import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, addLeaderboardUI, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🍄 PILZSAMMLER – Du bist ein Igel im Wald. Sammle braune Pilze, aber Finger weg vom
// roten Fliegenpilz – und lass dich nicht vom Fuchs erwischen!
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const SPIELZEIT    = 60;                 // Sekunden pro Runde
const LEBEN        = D(5, 3, 2);         // Leben des Igels
const IGEL_TEMPO   = 3.2;                // wie schnell der Igel läuft
const FUCHS_TEMPO  = D(1.1, 1.6, 2.2);   // wie schnell der Fuchs läuft
const GIFT_ANTEIL  = D(0.15, 0.25, 0.35); // wie viele Pilze giftig sind (0.25 = 25 %)
// ------------------------------------
const W = 420, H = 360;

export function build(){
  const scoreEl = hud([L('Pilze', 'Mushrooms'),'muScore'], [L('Leben', 'Lives'),'muLives'], [L('Zeit', 'Time'),'muTime']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  wrap.appendChild(canvas);
  playerBody.append(scoreEl, wrap, mkHint(L('Pfeiltasten/WASD oder Finger/Maus: der Igel läuft dorthin. 🟤 = 1 Punkt, 🟡 = 5 Punkte, 🔴 Fliegenpilz und 🦊 kosten ein Leben.', 'Arrow keys/WASD or finger/mouse: the hedgehog walks there. 🟤 = 1 point, 🟡 = 5 points, 🔴 toadstool and 🦊 cost a life.')));
  addLeaderboardUI('mushroom', 'Pilzsammler');
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', start);
  let me, fox, shrooms, trees, score, lives, time, loopId, keys = {}, target, running, hurt, pops, spawnT;

  function start(){
    me = { x: W / 2, y: H / 2 }; fox = { x: 30, y: 30, wobble: 0 }; target = null;
    shrooms = []; pops = []; score = 0; lives = LEBEN; time = SPIELZEIT * 60; hurt = 0; spawnT = 0; running = true;
    trees = Array.from({ length: 7 }, () => ({ x: 30 + Math.random() * (W - 60), y: 30 + Math.random() * (H - 60), r: 14 + Math.random() * 8 }));
    for(let i = 0; i < 6; i++) spawn();
    over.classList.remove('show');
    cancelAnimationFrame(loopId); loop();
  }
  function spawn(){
    const r = Math.random();
    const kind = r < GIFT_ANTEIL ? 'bad' : r < GIFT_ANTEIL + 0.08 ? 'gold' : 'good';
    let x, y, tries = 0;
    do { x = 20 + Math.random() * (W - 40); y = 30 + Math.random() * (H - 50); tries++; }
    while(tries < 20 && (Math.hypot(x - me.x, y - me.y) < 60 || trees.some(t => Math.hypot(x - t.x, y - t.y) < t.r + 12)));
    shrooms.push({ x, y, kind, life: 60 * (8 + Math.random() * 6), grow: 0 });
  }
  function loop(){
    if(!running) return;
    // Igel bewegen
    let dx = 0, dy = 0;
    if(keys.ArrowLeft || keys.a) dx--; if(keys.ArrowRight || keys.d) dx++;
    if(keys.ArrowUp || keys.w) dy--; if(keys.ArrowDown || keys.s) dy++;
    if(dx || dy){ target = null; const l = Math.hypot(dx, dy); me.x += dx / l * IGEL_TEMPO; me.y += dy / l * IGEL_TEMPO; }
    else if(target){
      const tx = target.x - me.x, ty = target.y - me.y, l = Math.hypot(tx, ty);
      if(l > 3){ me.x += tx / l * Math.min(IGEL_TEMPO, l); me.y += ty / l * Math.min(IGEL_TEMPO, l); }
    }
    me.x = Math.max(12, Math.min(W - 12, me.x)); me.y = Math.max(12, Math.min(H - 12, me.y));
    // Fuchs jagt den Igel (mit etwas Zickzack)
    fox.wobble += 0.05;
    const fx = me.x - fox.x, fy = me.y - fox.y, fl = Math.hypot(fx, fy) || 1;
    const sp = FUCHS_TEMPO * (1 + (SPIELZEIT * 60 - time) / (SPIELZEIT * 60) * 0.5);
    fox.x += (fx / fl + Math.cos(fox.wobble) * 0.6) * sp; fox.y += (fy / fl + Math.sin(fox.wobble * 1.3) * 0.6) * sp;
    if(hurt > 0) hurt--;
    if(hurt === 0 && fl < 22){ loseLife(); fox.x = me.x < W / 2 ? W - 20 : 20; fox.y = me.y < H / 2 ? H - 20 : 20; }
    // Pilze
    spawnT--;
    if(spawnT <= 0 && shrooms.length < 12){ spawn(); spawnT = 40; }
    for(const s of shrooms){
      s.life--; s.grow = Math.min(1, s.grow + 0.05);
      if(Math.hypot(s.x - me.x, s.y - me.y) < 18){
        s.life = 0;
        if(s.kind === 'bad'){ if(hurt === 0) loseLife(); }
        else { const p = s.kind === 'gold' ? 5 : 1; score += p; s.kind === 'gold' ? sfx.coin() : sfx.pop(); pops.push({ x: s.x, y: s.y, t: 0, txt: '+' + p }); }
      }
    }
    shrooms = shrooms.filter(s => s.life > 0);
    pops.forEach(p => p.t++); pops = pops.filter(p => p.t < 40);
    time--;
    updateHud();
    draw();
    if(lives <= 0 || time <= 0){ end(); return; }
    loopId = requestAnimationFrame(loop);
  }
  function loseLife(){ lives--; hurt = 90; sfx.explosion?.(); pops.push({ x: me.x, y: me.y - 10, t: 0, txt: '💥' }); }
  function end(){
    running = false;
    lives <= 0 ? sfx.lose() : sfx.win();
    over.querySelector('div').textContent = (lives <= 0 ? L('Erwischt! ', 'Caught! ') : L('Zeit um! ', 'Time up! ')) + L(`${score} Pilze gesammelt`, `${score} mushrooms collected`);
    over.classList.add('show');
    window.zzSaveHighScore?.('mushroom', 'Pilzsammler', score);
  }
  function updateHud(){
    document.getElementById('muScore').textContent = score;
    document.getElementById('muLives').textContent = '❤️'.repeat(Math.max(0, lives)) || '0';
    document.getElementById('muTime').textContent = Math.ceil(time / 60);
  }
  function drawShroom(s){
    const k = s.grow, blink = s.life < 120 && Math.floor(s.life / 8) % 2;
    if(blink) return;
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(k, k);
    ctx.fillStyle = '#F5F5DC'; ctx.fillRect(-4, -2, 8, 10);
    ctx.fillStyle = s.kind === 'bad' ? '#DC2626' : s.kind === 'gold' ? '#FACC15' : '#92400E';
    ctx.beginPath(); ctx.ellipse(0, -2, 12, 9, 0, Math.PI, 0); ctx.fill();
    if(s.kind === 'bad'){ ctx.fillStyle = '#fff'; [[-6, -6], [2, -8], [6, -4], [-1, -4]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); }); }
    if(s.kind === 'gold'){ ctx.strokeStyle = '#FEF08A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -4, 15, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  function draw(){
    ctx.fillStyle = '#3F6212'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#4D7C0F';
    for(let i = 0; i < 40; i++){ ctx.fillRect((i * 97) % W, (i * 53) % H, 3, 6); }
    for(const t of trees){
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(t.x + 4, t.y + 4, t.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#14532D'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#166534'; ctx.beginPath(); ctx.arc(t.x - 4, t.y - 4, t.r * 0.6, 0, 7); ctx.fill();
    }
    shrooms.forEach(drawShroom);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '28px sans-serif';
    if(!(hurt > 0 && Math.floor(hurt / 6) % 2)) ctx.fillText('🦔', me.x, me.y);
    ctx.fillText('🦊', fox.x, fox.y);
    if(target){ ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(target.x, target.y, 6, 0, 7); ctx.stroke(); }
    for(const p of pops){
      ctx.globalAlpha = 1 - p.t / 40; ctx.fillStyle = '#C6FF3D'; ctx.font = 'bold 18px Fredoka, sans-serif';
      ctx.fillText(p.txt, p.x, p.y - p.t);
    }
    ctx.globalAlpha = 1;
  }
  function onPoint(e){
    const r = canvas.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY;
    target = { x: (cx - r.left) * (canvas.width / r.width), y: (cy - r.top) * (canvas.height / r.height) };
  }
  const kd = e => { if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','d','w','s'].includes(e.key)){ keys[e.key] = true; e.preventDefault(); } };
  const ku = e => { keys[e.key] = false; };
  canvas.addEventListener('pointerdown', onPoint);
  canvas.addEventListener('pointermove', e => { if(e.buttons || e.pointerType === 'touch') onPoint(e); });
  canvas.addEventListener('touchmove', e => { e.preventDefault(); onPoint(e); }, { passive: false });
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
  window.__restartCurrent = start;
  start();
  return () => { running = false; cancelAnimationFrame(loopId); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); };
}
