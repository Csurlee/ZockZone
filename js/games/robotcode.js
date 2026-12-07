import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, playerBody } from '../core.js';

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🤖 ROBOTER-PROGRAMMIERER – Schreib ein Programm aus Befehlen, damit der Roboter alle Sterne einsammelt.
// Erst planen, dann ▶ drücken – genau wie beim echten Programmieren!
// ---------- 🛠️ LUKI-ECKE ----------
// Eigene Level: # = Wand, . = Boden, R = Roboter (schaut nach rechts), * = Stern
// max = so viele Befehle passen ins Programm
const LEVELS = [
  { map: ['R..*'], max: 4 },
  { map: ['R..', '#.#', '#.*'], max: 8 },
  { map: ['*..#', '#..#', 'R...'], max: 8 },
  { map: ['R.*.*', '####.', '*...*'], max: 15 },
  { map: ['..*..', '.###.', 'R..*.', '.###.', '..*..'], max: 24 },
  { map: ['*.#.*', '..#..', 'R...*', '..#..', '*.#..'], max: 26 },
  { map: ['R....', '####.', '*.*..', '.####', '..*.*'], max: 24 },
  { map: ['*...*', '.#.#.', '..R..', '.#.#.', '*...*'], max: 24 },
];
const TEMPO = 380;   // Millisekunden pro Befehl beim Abspielen (kleiner = schneller)
// ------------------------------------
const KEY = 'zz_robotcode';
const CELL = 54;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // rechts, unten, links, oben
const CMDS = { F: '⬆️', Lt: '↩️', Rt: '↪️' };

export function build(){
  const scoreEl = hud([L('Level', 'Level'),'rcLevel'], [L('Befehle', 'Commands'),'rcCount'], [L('Sterne', 'Stars'),'rcStars']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; gap:8px;';
  const canvas = document.createElement('canvas');
  const prog = document.createElement('div'); prog.style.cssText = 'display:flex; flex-wrap:wrap; gap:4px; min-height:44px; max-width:430px; justify-content:center; background:#1E1836; padding:6px; border-radius:10px;';
  const palette = document.createElement('div'); palette.style.cssText = 'display:flex; gap:8px;';
  const mkCmd = (k, label) => {
    const b = document.createElement('button');
    b.innerHTML = `<div style="font-size:22px">${CMDS[k]}</div><div style="font-size:11px">${label}</div>`;
    b.style.cssText = 'background:#7C3AED; color:#fff; border:none; border-radius:10px; padding:6px 10px; cursor:pointer; font-family:Fredoka; min-width:70px;';
    b.onclick = () => add(k);
    return b;
  };
  palette.append(mkCmd('F', L('Vorwärts', 'Forward')), mkCmd('Lt', L('Links drehen', 'Turn left')), mkCmd('Rt', L('Rechts drehen', 'Turn right')));
  const ctrl = document.createElement('div'); ctrl.style.cssText = 'display:flex; gap:8px; flex-wrap:wrap; justify-content:center;';
  const runBtn = mkButton(L('▶ Los!', '▶ Run!')), delBtn = mkButton(L('⌫ Letzten löschen', '⌫ Delete last'), '#241C40', '#fff'), clrBtn = mkButton(L('🗑️ Alles löschen', '🗑️ Clear'), '#241C40', '#fff');
  const prevBtn = mkButton('◀', '#241C40', '#fff'), nextBtn = mkButton('▶', '#241C40', '#fff');
  ctrl.append(prevBtn, delBtn, clrBtn, runBtn, nextBtn);
  const status = document.createElement('div'); status.style.cssText = 'font-family:Fredoka; font-weight:600; min-height:22px; text-align:center;';
  wrap.append(canvas, status, prog, palette, ctrl);
  playerBody.append(scoreEl, wrap, mkHint(L('Klick die Befehle unten, um dein Programm zu bauen. Klick einen Befehl im Programm, um ihn zu löschen. Dann ▶ Los! Tastatur: ↑ ← → , Enter = Los, Rücktaste = löschen.', 'Click the commands below to build your program. Click a command in the program to remove it. Then ▶ Run! Keyboard: ↑ ← → , Enter = run, Backspace = delete.')));
  const ctx = canvas.getContext('2d');
  const over = overMsg(wrap, '', () => { if(level < LEVELS.length - 1) level++; load(); });
  let level = 0, solved = 0, grid, robot, stars, program, running, timer, pc, crashed, Wd, Ht;
  try { solved = Math.min(LEVELS.length, parseInt(localStorage.getItem(KEY), 10) || 0); } catch {}
  level = Math.min(solved, LEVELS.length - 1);

  function load(){
    clearTimeout(timer);
    program = []; running = false; pc = -1; crashed = false;
    over.classList.remove('show');
    reset();
    status.textContent = L('Baue ein Programm, das alle ⭐ einsammelt!', 'Build a program that collects all ⭐!');
    render();
  }
  function reset(){
    const m = LEVELS[level].map;
    Ht = m.length; Wd = m[0].length; grid = m.map(r => [...r]); stars = new Set();
    m.forEach((r, y) => [...r].forEach((c, x) => { if(c === 'R') robot = { x, y, d: 0 }; if(c === '*') stars.add(x + ',' + y); }));
    canvas.width = Wd * CELL; canvas.height = Ht * CELL;
  }
  function add(k){ if(running) return; if(program.length >= LEVELS[level].max){ sfx.miss?.(); status.textContent = L('Das Programm ist voll!', 'The program is full!'); return; } program.push(k); sfx.pop?.(); render(); }
  function run(){
    if(running || !program.length) return;
    reset(); running = true; pc = 0; crashed = false;
    status.textContent = L('Roboter läuft …', 'Robot running …');
    step();
  }
  function step(){
    if(!running) return;
    if(pc >= program.length){ return finish(); }
    const k = program[pc];
    if(k === 'Lt') robot.d = (robot.d + 3) % 4;
    else if(k === 'Rt') robot.d = (robot.d + 1) % 4;
    else {
      const [dx, dy] = DIRS[robot.d], nx = robot.x + dx, ny = robot.y + dy;
      if(nx < 0 || ny < 0 || nx >= Wd || ny >= Ht || grid[ny][nx] === '#'){ crashed = true; render(); sfx.explosion?.(); return finish(); }
      robot.x = nx; robot.y = ny;
      if(stars.delete(nx + ',' + ny)) sfx.coin?.(); else sfx.place?.();
    }
    render();
    pc++;
    if(!stars.size){ return finish(); }
    timer = setTimeout(step, TEMPO);
  }
  function finish(){
    running = false;
    if(!stars.size && !crashed){
      sfx.win();
      if(level + 1 > solved){ solved = level + 1; try { localStorage.setItem(KEY, String(solved)); } catch {} }
      over.querySelector('div').textContent = level < LEVELS.length - 1 ? L(`Level ${level + 1} geschafft! 🤖⭐ (${program.length} Befehle)`, `Level ${level + 1} done! 🤖⭐ (${program.length} commands)`) : L('Alle Level geschafft – du bist ein echter Programmierer! 🏆', 'All levels done – you are a real programmer! 🏆');
      over.querySelector('button').textContent = level < LEVELS.length - 1 ? L('Nächstes Level ▶', 'Next level ▶') : L('Nochmal', 'Again');
      timer = setTimeout(() => over.classList.add('show'), 500);
    } else {
      status.textContent = crashed ? L('Bumm! Der Roboter ist gegen eine Wand gefahren. Ändere dein Programm!', 'Bump! The robot hit a wall. Change your program!') : L(`Noch ${stars.size} ⭐ übrig – das Programm ist zu Ende. Versuch es nochmal!`, `${stars.size} ⭐ left – the program ended. Try again!`);
      sfx.miss?.();
      timer = setTimeout(() => { if(!running){ reset(); pc = -1; render(); } }, 1400);
    }
    render();
  }
  function render(){
    document.getElementById('rcLevel').textContent = (level + 1) + '/' + LEVELS.length;
    document.getElementById('rcCount').textContent = program.length + '/' + LEVELS[level].max;
    document.getElementById('rcStars').textContent = stars.size;
    prevBtn.style.opacity = level > 0 ? '1' : '.4';
    nextBtn.style.opacity = level < solved && level < LEVELS.length - 1 ? '1' : '.4';
    prog.innerHTML = '';
    if(!program.length){ const s = document.createElement('span'); s.textContent = L('(leeres Programm)', '(empty program)'); s.style.cssText = 'color:#8B80B0; font-family:Fredoka; align-self:center;'; prog.appendChild(s); }
    program.forEach((k, i) => {
      const b = document.createElement('button'); b.textContent = CMDS[k];
      b.style.cssText = `font-size:20px; width:38px; height:38px; border-radius:8px; border:2px solid ${i === pc && running ? '#C6FF3D' : '#3B3160'}; background:${i === pc && (running || crashed) ? '#4C1D95' : '#241C40'}; cursor:pointer;`;
      b.onclick = () => { if(!running){ program.splice(i, 1); render(); } };
      prog.appendChild(b);
    });
    // Spielfeld
    for(let y = 0; y < Ht; y++) for(let x = 0; x < Wd; x++){
      const px = x * CELL, py = y * CELL;
      if(grid[y][x] === '#'){ ctx.fillStyle = '#334155'; ctx.fillRect(px, py, CELL, CELL); ctx.fillStyle = '#475569'; ctx.fillRect(px + 4, py + 4, CELL - 8, CELL - 8); continue; }
      ctx.fillStyle = (x + y) % 2 ? '#E0E7FF' : '#C7D2FE'; ctx.fillRect(px, py, CELL, CELL);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '30px sans-serif';
    for(const s of stars){ const [x, y] = s.split(',').map(Number); ctx.fillText('⭐', x * CELL + CELL / 2, y * CELL + CELL / 2); }
    // Roboter mit Blickrichtung
    const cx = robot.x * CELL + CELL / 2, cy = robot.y * CELL + CELL / 2;
    ctx.fillText(crashed ? '💥' : '🤖', cx, cy);
    const [dx, dy] = DIRS[robot.d];
    ctx.fillStyle = '#7C3AED';
    ctx.beginPath(); ctx.moveTo(cx + dx * 26, cy + dy * 26); ctx.lineTo(cx + dx * 16 - dy * 8, cy + dy * 16 + dx * 8); ctx.lineTo(cx + dx * 16 + dy * 8, cy + dy * 16 - dx * 8); ctx.fill();
  }
  runBtn.onclick = run;
  delBtn.onclick = () => { if(!running){ program.pop(); render(); } };
  clrBtn.onclick = () => { if(!running){ program = []; render(); } };
  prevBtn.onclick = () => { if(level > 0){ level--; load(); } };
  nextBtn.onclick = () => { if(level < solved && level < LEVELS.length - 1){ level++; load(); } };
  const kd = e => {
    const m = { ArrowUp: 'F', ArrowLeft: 'Lt', ArrowRight: 'Rt' }[e.key];
    if(m){ e.preventDefault(); add(m); }
    else if(e.key === 'Enter'){ e.preventDefault(); run(); }
    else if(e.key === 'Backspace'){ e.preventDefault(); if(!running){ program.pop(); render(); } }
  };
  document.addEventListener('keydown', kd);
  window.__restartCurrent = load;
  load();
  return () => { running = false; clearTimeout(timer); document.removeEventListener('keydown', kd); };
}
