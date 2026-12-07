import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.2';
import { t, getLang } from './i18n.js?v=20261129e';
import { GAMES } from './games-list.js?v=20261207b';
import { makeHD } from './hd.js?v=20261122r';
import { getDiff, setDiff } from './diff.js';
import { countGame, mergeAccountStats, checkBadges } from './badges.js?v=20261129e';

// 🛡️ Klick-Falle verhindern: Packt eine fremde Seite ZockZone in einen Rahmen, springen wir raus (oder zeigen nichts).
if (window.top !== window.self) { try { window.top.location.href = window.self.location.href; } catch { document.documentElement.style.display = 'none'; } }

const _sb = createClient('https://supabase.hackthelab.uk', 'sb_publishable_rWR-Aesm3GyJxEnvrhcZ2M_ZmMoQWdB');

let ratingsMap  = {};
let userRatings = {};

async function loadRatings(){
  try{
    const { data: avgs } = await _sb.from('game_ratings_avg').select('game_id,avg_rating,rating_count');
    ratingsMap = {};
    (avgs || []).forEach(r => { ratingsMap[r.game_id] = { avg: r.avg_rating, count: r.rating_count }; });
  }catch{}

  userRatings = {};
  try{
    const { data: { session } } = await _sb.auth.getSession();
    if(session?.user){
      const { data } = await _sb.from('ratings').select('game_id,rating').eq('user_id', session.user.id);
      (data || []).forEach(r => { userRatings[r.game_id] = r.rating; });
    }
  }catch{}
  renderGrid();
}

window.zzRateGame = async (gameId, stars) => {
  const { data: { session } } = await _sb.auth.getSession();
  if(!session){ if(window.zzOpenAuth) window.zzOpenAuth(); return; }
  await _sb.from('ratings').upsert(
    { user_id: session.user.id, game_id: gameId, rating: stars },
    { onConflict: 'user_id,game_id' }
  );
  userRatings[gameId] = stars;
  window.zzStatRated?.(gameId);
  await loadRatings();
  renderPlayerRating(gameId);
};

document.addEventListener('mouseover', e => {
  const star = e.target.closest('.cstar[data-star]');
  if(!star) return;
  const wrap = star.closest('.stars-wrap');
  if(!wrap) return;
  const n = parseInt(star.dataset.star);
  wrap.querySelectorAll('.cstar').forEach(s =>
    s.classList.toggle('hover', parseInt(s.dataset.star) <= n));
});
document.addEventListener('mouseout', e => {
  const star = e.target.closest('.cstar[data-star]');
  if(!star) return;
  const wrap = star.closest('.stars-wrap');
  if(!wrap || (e.relatedTarget && wrap.contains(e.relatedTarget))) return;
  wrap.querySelectorAll('.cstar').forEach(s => s.classList.remove('hover'));
});


export const grid = document.getElementById('grid');
export const countLabel = document.getElementById('countLabel');

let lastFilter='all', lastSearch='';

function gameLockState(id){
  const v = window.zzGameVisibility && window.zzGameVisibility[id];
  if(!v) return null;
  if(v.enabled_registered === false) return 'disabled';
  if(v.enabled_guest === false && !(window.zzIsLoggedIn && window.zzIsLoggedIn())) return 'guest-locked';
  return null;
}

window.zzCardClick = (id) => {
  const state = gameLockState(id);
  if(state === 'disabled') return;
  if(state === 'guest-locked'){ if(window.zzOpenAuth) window.zzOpenAuth(); return; }
  openGame(id);
};

// Spieltitel in der eingestellten Sprache (Englisch, falls vorhanden)
const gameTitle = g => (getLang() === 'en' && g.en) ? g.en : g.title;
const L = (de, en) => getLang() === 'en' ? en : de;

// ============ ⭐ FAVORITEN ============
// Lieblingsspiele werden im Browser gespeichert (localStorage).
// Wer eingeloggt ist, bekommt sie zusätzlich im Konto gespeichert (auth.js → zzSyncFavs),
// dann sind sie auch auf dem Handy oder einem anderen PC da.
const FAV_KEY = 'zz_favs';
const validGame = id => GAMES.some(g => g.id === id);
let favs = (() => { try { const a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(a) ? a.filter(validGame) : []; } catch { return []; } })();
let favLoggedIn = false, currentGameId = null;
const isFav = id => favs.includes(id);
function saveFavs(syncToAccount = true){
  try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch {}
  if(syncToAccount) window.zzSyncFavs?.(favs);
  renderGrid(); renderPlayerFav();
}
window.zzGetFavs = () => favs.slice();
window.zzToggleFav = (id) => {
  if(!validGame(id)) return;
  favs = isFav(id) ? favs.filter(x => x !== id) : [...favs, id];
  saveFavs(); checkBadges();
};
window.zzGameInfo = (id) => { const g = GAMES.find(x => x.id === id); return g ? { icon: g.icon, title: gameTitle(g) } : null; };
// Beim Einloggen: Favoriten vom Konto und vom Browser zusammenlegen. Beim Ausloggen: Liste leeren (sie ist ja im Konto gespeichert).
function mergeAccountFavs(){
  const loggedIn = !!(window.zzIsLoggedIn && window.zzIsLoggedIn());
  if(loggedIn){
    const remote = window.zzAccountFavs?.();
    const r = Array.isArray(remote) ? remote.filter(validGame) : [];
    const merged = [...new Set([...r, ...favs])];
    const needSync = !Array.isArray(remote) || merged.length !== remote.length;
    favs = merged; saveFavs(needSync && merged.length > 0);
  } else if(favLoggedIn){ favs = []; saveFavs(false); }
  favLoggedIn = loggedIn;
}
window.addEventListener('zz:auth-changed', () => { mergeAccountFavs(); mergeAccountStats(); });

// ============ 🎚️ SCHWIERIGKEIT ============
// Spiele ohne Stufen (reines Glück oder 2 Spieler an einem Gerät): da wird der Schalter ausgeblendet
const NO_DIFF = new Set(['boxpush', 'robotcode', 'blackjack', 'clicker', 'connect4', 'checkers', 'dice', 'muehle', 'pumpdare', 'quiz', 'reaction', 'rps', 'scale', 'nim', 'paintnumbers', 'parking', 'quickdraw', 'reversi', 'tanks', 'ttt', 'ultimatettt', 'snakesladders', 'tugofwar', 'slots']);
function renderDiffBar(id){
  const bar = document.getElementById('diffBar'); if(!bar) return;
  if(NO_DIFF.has(id)){ bar.hidden = true; return; }
  bar.hidden = false;
  const d = getDiff();
  bar.innerHTML = [['easy', '🟢', L('Einfach', 'Easy')], ['normal', '🟡', L('Mittel', 'Medium')], ['hard', '🔴', L('Schwer', 'Hard')]]
    .map(([k, ic, name]) => `<button class="diff-btn diff-${k}${d === k ? ' on' : ''}" data-diff="${k}">${ic} ${name}</button>`).join('');
  bar.querySelectorAll('.diff-btn').forEach(b => b.addEventListener('click', () => {
    if(b.dataset.diff === getDiff()) return;
    setDiff(b.dataset.diff);
    if(currentGameId) loadGame(currentGameId);   // neu starten mit der neuen Stufe
  }));
}

// ============ 🏅 ABZEICHEN ============
// Alles dazu steht in js/badges.js (100 Abzeichen + Statistik)
function renderPlayerFav(){
  const b = document.getElementById('playerFavBtn');
  if(!b || !currentGameId) return;
  const on = isFav(currentGameId);
  b.textContent = on ? '⭐' : '☆';
  b.classList.toggle('on', on);
  b.title = on ? L('Aus Favoriten entfernen', 'Remove from favourites') : L('Zu Favoriten hinzufügen', 'Add to favourites');
}
function renderFavChip(){ const c = document.getElementById('favChip'); if(c) c.textContent = L('⭐ Favoriten', '⭐ Favourites') + (favs.length ? ` (${favs.length})` : ''); }

function renderGrid(filter=lastFilter, search=lastSearch){
  lastFilter = filter; lastSearch = search;
  const list = GAMES.filter(g =>
    (filter==='all' || (filter==='fav' ? isFav(g.id) : (g.cat===filter || g.tag===filter))) &&
    (g.title + ' ' + (g.en || '')).toLowerCase().includes(search.toLowerCase())
  );
  countLabel.textContent = t('count.games', list.length);
  const loggedIn = window.zzIsLoggedIn && window.zzIsLoggedIn();
  renderFavChip();
  if(filter === 'fav' && !list.length){
    grid.innerHTML = `<div class="fav-empty">${search ? L('Kein Favorit passt zur Suche.', 'No favourite matches your search.') : L('Noch keine Favoriten. Tipp bei einem Spiel auf den Stern ☆, dann landet es hier! ⭐', 'No favourites yet. Tap the star ☆ on a game and it shows up here! ⭐')}</div>`;
    return;
  }
  grid.innerHTML = list.map(g => {
    const lock = gameLockState(g.id);
    const lockBadge = lock === 'disabled' ? `<span class="tag locked">${t('game.disabled')}</span>`
      : lock === 'guest-locked' ? `<span class="tag locked">${t('game.login-required')}</span>` : '';
    const rData = ratingsMap[g.id];
    const avg = rData ? rData.avg : g.rating;
    const cnt = rData ? ` (${rData.count})` : '';
    const starsHtml = `<span class="stars">★ ${avg}${cnt}</span>`;
    const tagLabel = g.tag === 'hot' ? t('tag.hot') : t('tag.new');
    return `
    <div class="game-card${lock ? ' locked' : ''}" onclick="zzCardClick('${g.id}')">
      <div class="thumb" style="background:${thumbBg(g.id)}">
        ${lockBadge || (g.tag ? `<span class="tag ${g.tag}">${tagLabel}</span>` : '')}
        <button class="fav-btn${isFav(g.id) ? ' on' : ''}" onclick="event.stopPropagation(); zzToggleFav('${g.id}')" title="${isFav(g.id) ? L('Aus Favoriten entfernen', 'Remove from favourites') : L('Zu Favoriten hinzufügen', 'Add to favourites')}">${isFav(g.id) ? '⭐' : '☆'}</button>
        ${g.icon}
      </div>
      <div class="card-info">
        <h3>${gameTitle(g)}</h3>
        <div class="meta">${starsHtml} · ${t('card.plays', g.plays)}</div>
      </div>
    </div>
  `;
  }).join('');
}

window.addEventListener('zz:visibility-updated', () => renderGrid());
window.addEventListener('zz:auth-changed', () => loadRatings());
window.addEventListener('zz:lang-changed', () => renderGrid());

function thumbBg(id){
  const map = {
    penalty:'linear-gradient(135deg,#16A34A,#F8FAFC)',
    archery:'linear-gradient(135deg,#7DD3FC,#EF4444)',
    bakery:'linear-gradient(135deg,#D97706,#F9A8D4)',
    butterfly:'linear-gradient(135deg,#BAE6FD,#F472B6)',
    halma:'linear-gradient(135deg,#3B82F6,#EF4444)',
    curling:'linear-gradient(135deg,#E0F2FE,#3B82F6)',
    robotcode:'linear-gradient(135deg,#7C3AED,#C7D2FE)',
    shellgame:'linear-gradient(135deg,#7F1D1D,#2563EB)',
    sumo:'linear-gradient(135deg,#D6B98C,#44403C)',
    watersort:'linear-gradient(135deg,#A855F7,#14B8A6)',
    flagquiz:'linear-gradient(135deg,#DC2626,#FACC15)',
    solitaire:'linear-gradient(135deg,#14532D,#DC2626)',
    pawnchess:'linear-gradient(135deg,#B58863,#1F2937)',
    mushroom:'linear-gradient(135deg,#3F6212,#DC2626)',
    swimrace:'linear-gradient(135deg,#0284C7,#67E8F9)',
    snowball:'linear-gradient(135deg,#93C5FD,#F8FAFC)',
    gifts:'linear-gradient(135deg,#0B1026,#DC2626)',
    oddone:'linear-gradient(135deg,#7C3AED,#22C55E)',
    cavefly:'linear-gradient(135deg,#1C1917,#C6FF3D)',
    boxpush:'linear-gradient(135deg,#7C2D12,#D97706)',
    bridge:'linear-gradient(135deg,#7C3AED,#78350F)',
    domino:'linear-gradient(135deg,#14532D,#F8FAFC)',
    pumpdare:'linear-gradient(135deg,#EF4444,#1E1B4B)',
    conveyor:'linear-gradient(135deg,#374151,#F59E0B)',
    spacepatrol:'linear-gradient(135deg,#38BDF8,#05030C)',
    scale:'linear-gradient(135deg,#A8A29E,#1D1730)',
    beeflight:'linear-gradient(135deg,#FACC15,#86EFAC)',
    firefighter:'linear-gradient(135deg,#EF4444,#1E293B)',
    ultimatettt:'linear-gradient(135deg,#7C3AED,#C6FF3D)',
    numpyramid:'linear-gradient(135deg,#B45309,#1D1730)',
    flipper:'linear-gradient(135deg,#F472B6,#1E1B4B)',
    duckcross:'linear-gradient(135deg,#65A30D,#0284C7)',
    treasure:'linear-gradient(135deg,#FDE68A,#B45309)',
    laser:'linear-gradient(135deg,#EF4444,#0F0B1C)',
    penguinslide:'linear-gradient(135deg,#E0F2FE,#64748B)',
    garden:'linear-gradient(135deg,#4D7C0F,#8B5A2B)',
    lightracer:'linear-gradient(135deg,#38BDF8,#F472B6)',
    parachute:'linear-gradient(135deg,#60A5FA,#0369A1)',
    chainreaction:'linear-gradient(135deg,#A855F7,#0B0717)',
    pipes:'linear-gradient(135deg,#38BDF8,#1F2937)',
    wordsearch:'linear-gradient(135deg,#38BDF8,#1D1730)',
    fivedice:'linear-gradient(135deg,#F8FAFC,#7C3AED)',
    paintnumbers:'linear-gradient(135deg,#F472B6,#38BDF8)',
    pianoecho:'linear-gradient(135deg,#111827,#8B5CF6)',
    parking:'linear-gradient(135deg,#EF4444,#4B5563)',
    canthrow:'linear-gradient(135deg,#7C2D12,#FACC15)',
    quickdraw:'linear-gradient(135deg,#B45309,#166534)',
    tugofwar:'linear-gradient(135deg,#65A30D,#78350F)',
    maumau:'linear-gradient(135deg,#5B21B6,#DC2626)',
    numbersprint:'linear-gradient(135deg,#C6FF3D,#1D1730)',
    clockquiz:'linear-gradient(135deg,#7C3AED,#F8FAFC)',
    meteorshield:'linear-gradient(135deg,#1E3A8A,#05030C)',
    trainswitch:'linear-gradient(135deg,#57534E,#3F6212)',
    snake:'linear-gradient(135deg,#1F7A3D,#0E4A24)',
    twenty48:'linear-gradient(135deg,#C6841E,#7A4E0C)',
    memory:'linear-gradient(135deg,#6D28D9,#2E1065)',
    whack:'linear-gradient(135deg,#B45309,#5A2A05)',
    flappy:'linear-gradient(135deg,#2563EB,#1E3A8A)',
    ttt:'linear-gradient(135deg,#DB2777,#5B0F35)',
    billiard:'linear-gradient(135deg,#1B7A3A,#0A3D1F)',
    blackjack:'linear-gradient(135deg,#0F5132,#062919)',
    pong:'linear-gradient(135deg,#0EA5E9,#075985)',
    tanks:'linear-gradient(135deg,#7C5A3A,#1E1B4B)',
    basketball:'linear-gradient(135deg,#EA580C,#431407)',
    balloons:'linear-gradient(135deg,#38BDF8,#BE185D)',
    catcher:'linear-gradient(135deg,#65A30D,#1E3A8A)',
    cloudjump:'linear-gradient(135deg,#7DD3FC,#1E40AF)',
    dotsboxes:'linear-gradient(135deg,#C6FF3D,#3F6212)',
    fishing:'linear-gradient(135deg,#0EA5E9,#0C1E42)',
    flood:'linear-gradient(135deg,#F59E0B,#7C3AED)',
    muehle:'linear-gradient(135deg,#A57A4F,#3B2A1A)',
    numbermemory:'linear-gradient(135deg,#EC4899,#4C1D95)',
    stacker:'linear-gradient(135deg,#6366F1,#0F0B1C)',
    minigolf:'linear-gradient(135deg,#22C55E,#14532D)',
    rocketland:'linear-gradient(135deg,#334155,#05030C)',
    ski:'linear-gradient(135deg,#E0F2FE,#1E40AF)',
    towerdefense:'linear-gradient(135deg,#65A30D,#3F2A1A)',
    bowling:'linear-gradient(135deg,#E9C46A,#1F2937)',
    codebreaker:'linear-gradient(135deg,#A855F7,#1D1730)',
    timesrace:'linear-gradient(135deg,#FACC15,#1F2937)',
    breakout:'linear-gradient(135deg,#F97316,#7C2D12)',
    minesweeper:'linear-gradient(135deg,#64748B,#1E293B)',
    simon:'linear-gradient(135deg,#A855F7,#4C1D95)',
    connect4:'linear-gradient(135deg,#EF4444,#7F1D1D)',
    tetris:'linear-gradient(135deg,#8B5CF6,#3B0764)',
    reaction:'linear-gradient(135deg,#EAB308,#78350F)',
    rps:'linear-gradient(135deg,#14B8A6,#134E4A)',
    dice:'linear-gradient(135deg,#F43F5E,#4C0519)',
    hangman:'linear-gradient(135deg,#78716C,#292524)',
    mathblitz:'linear-gradient(135deg,#3B82F6,#1E3A8A)',
    stroop:'linear-gradient(135deg,#EC4899,#701A46)',
    runner:'linear-gradient(135deg,#22C55E,#14532D)',
    asteroids:'linear-gradient(135deg,#1E293B,#0F172A)',
    invaders:'linear-gradient(135deg,#16A34A,#052E16)',
    maze:'linear-gradient(135deg,#6366F1,#312E81)',
    bubble:'linear-gradient(135deg,#38BDF8,#0C4A6E)',
    sliding:'linear-gradient(135deg,#A78BFA,#4C1D95)',
    wordle:'linear-gradient(135deg,#22C55E,#166534)',
    traffic:'linear-gradient(135deg,#374151,#111827)',
    checkers:'linear-gradient(135deg,#4B5563,#111827)',
    reversi:'linear-gradient(135deg,#065F46,#022C22)',
    battleship:'linear-gradient(135deg,#1E3A8A,#0C1E42)',
    quiz:'linear-gradient(135deg,#7C2D12,#431407)',
    guessnumber:'linear-gradient(135deg,#4338CA,#1E1B4B)',
    fruitslice:'linear-gradient(135deg,#DB2777,#500724)',
    rhythm:'linear-gradient(135deg,#C026D3,#4A044E)',
    anagram:'linear-gradient(135deg,#0891B2,#083344)',
    lightsout:'linear-gradient(135deg,#CA8A04,#422006)',
    hanoi:'linear-gradient(135deg,#9333EA,#3B0764)',
    nim:'linear-gradient(135deg,#78350F,#292524)',
    sudoku:'linear-gradient(135deg,#0E7490,#164E63)',
    snakesladders:'linear-gradient(135deg,#15803D,#052E16)',
    darts:'linear-gradient(135deg,#B91C1C,#450A0A)',
    clicker:'linear-gradient(135deg,#D97706,#451A03)',
    airhockey:'linear-gradient(135deg,#0369A1,#082F49)',
    timingbar:'linear-gradient(135deg,#4D7C0F,#1A2E05)',
    match3:'linear-gradient(135deg,#BE185D,#500724)',
    typing:'linear-gradient(135deg,#334155,#0F172A)',
    slots:'linear-gradient(135deg,#B45309,#78350F)',
  };
  return map[id] || 'linear-gradient(135deg,#4C1D95,#1D1730)';
}

try{
  if(localStorage.getItem('zz_consent') === 'all'){
    fetch('/track.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: location.pathname, referrer: document.referrer })
    }).catch(() => {});
  }
}catch{}

loadRatings();
document.getElementById('gameCountStat').textContent = GAMES.length;

document.querySelectorAll('.chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    renderGrid(chip.dataset.filter, document.getElementById('searchInput').value);
  });
});
document.getElementById('searchInput').addEventListener('input', (e)=>{
  const activeFilter = document.querySelector('.chip.active').dataset.filter;
  renderGrid(activeFilter, e.target.value);
});

export const overlay = document.getElementById('overlay');
export const playerTitle = document.getElementById('playerTitle');
export const playerBody = document.getElementById('playerBody');
export const restartBtn = document.getElementById('restartBtn');
document.getElementById('playerFavBtn')?.addEventListener('click', () => { if(currentGameId) window.zzToggleFav(currentGameId); });
let currentCleanup = null;

function openGame(id){
  const g = GAMES.find(x=>x.id===id);
  playerTitle.textContent = g.icon + '  ' + gameTitle(g);
  currentGameId = id; renderPlayerFav(); countGame(id);
  overlay.classList.add('open');
  renderPlayerRating(id);
  loadGame(id);
}

function renderPlayerRating(gameId){
  const el = document.getElementById('playerRating');
  if(!el) return;
  const rData = ratingsMap[gameId];
  const avg = rData ? rData.avg : (GAMES.find(g=>g.id===gameId)?.rating || '–');
  const cnt = rData ? rData.count : 0;
  const ur  = userRatings[gameId] || 0;
  const loggedIn = window.zzIsLoggedIn && window.zzIsLoggedIn();

  if(loggedIn){
    el.innerHTML = [1,2,3,4,5].map(n =>
      `<span class="cstar${ur>=n?' on':''}" data-star="${n}" onclick="zzRateGame('${gameId}',${n})">★</span>`
    ).join('') + ` <span class="rating-val">${avg}</span><span class="rating-cnt">${cnt ? ` (${cnt})` : ''}</span>`;
    el.className = 'player-rating stars-wrap';
  } else {
    el.innerHTML = `<span class="stars">★ ${avg}${cnt ? ` (${cnt})` : ''}</span>`;
    el.className = 'player-rating';
  }
}

function closeGame(){
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  overlay.classList.remove('open');
  if(currentCleanup) currentCleanup();
  playerBody.innerHTML = '';
  playerBody.style.zoom = '';
}

// Wo jedes Spiel liegt (Datei + Version)
const builders = {
  snake: './games/snake.js?v=20261129f',
  twenty48: './games/twenty48.js?v=20261129f',
  memory: './games/memory.js?v=20261129f',
  whack: './games/whack.js?v=20261129f',
  flappy: './games/flappy.js?v=20261129f',
  ttt: './games/ttt.js?v=20261129f',
  billiard: './games/billiard.js?v=20261129f',
  blackjack: './games/blackjack.js?v=20261129f',
  pong: './games/pong.js?v=20261129f',
  breakout: './games/breakout.js?v=20261129f',
  minesweeper: './games/minesweeper.js?v=20261129f',
  simon: './games/simon.js?v=20261129f',
  connect4: './games/connect4.js?v=20261129f',
  tetris: './games/tetris.js?v=20261129f',
  reaction: './games/reaction.js?v=20261129f',
  rps: './games/rps.js?v=20261129f',
  dice: './games/dice.js?v=20261129f',
  hangman: './games/hangman.js?v=20261129f',
  mathblitz: './games/mathblitz.js?v=20261129f',
  stroop: './games/stroop.js?v=20261129f',
  runner: './games/runner.js?v=20261129f',
  asteroids: './games/asteroids.js?v=20261129f',
  invaders: './games/invaders.js?v=20261129f',
  maze: './games/maze.js?v=20261129f',
  bubble: './games/bubble.js?v=20261129f',
  sliding: './games/sliding.js?v=20261129f',
  wordle: './games/wordle.js?v=20261129f',
  traffic: './games/traffic.js?v=20261129f',
  checkers: './games/checkers.js?v=20261129f',
  reversi: './games/reversi.js?v=20261129f',
  battleship: './games/battleship.js?v=20261129f',
  quiz: './games/quiz.js?v=20261129f',
  guessnumber: './games/guessnumber.js?v=20261129f',
  fruitslice: './games/fruitslice.js?v=20261129f',
  rhythm: './games/rhythm.js?v=20261129f',
  anagram: './games/anagram.js?v=20261129f',
  lightsout: './games/lightsout.js?v=20261129f',
  hanoi: './games/hanoi.js?v=20261129f',
  nim: './games/nim.js?v=20261129f',
  sudoku: './games/sudoku.js?v=20261129f',
  snakesladders: './games/snakesladders.js?v=20261129f',
  darts: './games/darts.js?v=20261129f',
  clicker: './games/clicker.js?v=20261129f',
  airhockey: './games/airhockey.js?v=20261129f',
  timingbar: './games/timingbar.js?v=20261129f',
  match3: './games/match3.js?v=20261129f',
  typing: './games/typing.js?v=20261129f',
  slots: './games/slots.js?v=20261129f',
  racer: './games/racer.js?v=20261129f',
  kartclash: './games/kartclash.js?v=20261129f',
  tanks: './games/tanks.js?v=20261129f',
  basketball: './games/basketball.js?v=20261129f',
  balloons: './games/balloons.js?v=20261129f',
  catcher: './games/catcher.js?v=20261129f',
  cloudjump: './games/cloudjump.js?v=20261129f',
  dotsboxes: './games/dotsboxes.js?v=20261129f',
  fishing: './games/fishing.js?v=20261129f',
  flood: './games/flood.js?v=20261129f',
  muehle: './games/muehle.js?v=20261129f',
  numbermemory: './games/numbermemory.js?v=20261129f',
  stacker: './games/stacker.js?v=20261129f',
  minigolf: './games/minigolf.js?v=20261129f',
  rocketland: './games/rocketland.js?v=20261129f',
  ski: './games/ski.js?v=20261129f',
  towerdefense: './games/towerdefense.js?v=20261129f',
  bowling: './games/bowling.js?v=20261129f',
  bridge: './games/bridge.js?v=20261129g',
  penalty: './games/penalty.js?v=20261207b',
  archery: './games/archery.js?v=20261207b',
  bakery: './games/bakery.js?v=20261207b',
  butterfly: './games/butterfly.js?v=20261207b',
  halma: './games/halma.js?v=20261207b',
  curling: './games/curling.js?v=20261207b',
  robotcode: './games/robotcode.js?v=20261207b',
  shellgame: './games/shellgame.js?v=20261207b',
  sumo: './games/sumo.js?v=20261207b',
  watersort: './games/watersort.js?v=20261207b',
  flagquiz: './games/flagquiz.js?v=20261207a',
  solitaire: './games/solitaire.js?v=20261207a',
  pawnchess: './games/pawnchess.js?v=20261207a',
  mushroom: './games/mushroom.js?v=20261207a',
  swimrace: './games/swimrace.js?v=20261207a',
  snowball: './games/snowball.js?v=20261207a',
  gifts: './games/gifts.js?v=20261207a',
  oddone: './games/oddone.js?v=20261207a',
  cavefly: './games/cavefly.js?v=20261207a',
  boxpush: './games/boxpush.js?v=20261207a',
  codebreaker: './games/codebreaker.js?v=20261129f',
  timesrace: './games/timesrace.js?v=20261129f',
  clockquiz: './games/clockquiz.js?v=20261129f',
  meteorshield: './games/meteorshield.js?v=20261129f',
  trainswitch: './games/trainswitch.js?v=20261129f',
  wordsearch: './games/wordsearch.js?v=20261129f',
  fivedice: './games/fivedice.js?v=20261129f',
  paintnumbers: './games/paintnumbers.js?v=20261129f',
  pianoecho: './games/pianoecho.js?v=20261129f',
  parking: './games/parking.js?v=20261129f',
  canthrow: './games/canthrow.js?v=20261129f',
  quickdraw: './games/quickdraw.js?v=20261129f',
  tugofwar: './games/tugofwar.js?v=20261129f',
  maumau: './games/maumau.js?v=20261129f',
  numbersprint: './games/numbersprint.js?v=20261129f',
  flipper: './games/flipper.js?v=20261129f',
  duckcross: './games/duckcross.js?v=20261129f',
  treasure: './games/treasure.js?v=20261129f',
  laser: './games/laser.js?v=20261129f',
  penguinslide: './games/penguinslide.js?v=20261129f',
  garden: './games/garden.js?v=20261129f',
  lightracer: './games/lightracer.js?v=20261129f',
  parachute: './games/parachute.js?v=20261129f',
  chainreaction: './games/chainreaction.js?v=20261129f',
  pipes: './games/pipes.js?v=20261129f',
  domino: './games/domino.js?v=20261129f',
  pumpdare: './games/pumpdare.js?v=20261129f',
  conveyor: './games/conveyor.js?v=20261129f',
  spacepatrol: './games/spacepatrol.js?v=20261129f',
  scale: './games/scale.js?v=20261129f',
  beeflight: './games/beeflight.js?v=20261129f',
  firefighter: './games/firefighter.js?v=20261129f',
  ultimatettt: './games/ultimatettt.js?v=20261129f',
  numpyramid: './games/numpyramid.js?v=20261129f'
};

async function loadGame(id){
  if(currentCleanup) currentCleanup();
  playerBody.innerHTML = '';
  playerBody.style.zoom = '';
  window.__restartCurrent = null;
  // Die Stufe (einfach/mittel/schwer) hängt an der Adresse → das Spiel wird mit den passenden Werten neu geladen
  const url = builders[id], diff = getDiff();
  renderDiffBar(id);
  const mod = await import(url + (url.includes('?') ? '&' : '?') + 'd=' + diff);
  if(currentGameId !== id) return;
  currentCleanup = mod.build();
  requestAnimationFrame(fitGame);
  setTimeout(fitGame, 200);
}

// ===== GRÖSSERER SPIEL-BILDSCHIRM =====
// Macht das Spiel so groß, wie es auf den Bildschirm passt.
//  - Spiele mit Canvas (Pong, Snake, Panzer-Duell …): das Canvas wird größer angezeigt.
//    Die Spiele rechnen intern weiter mit ihrer normalen Größe (z. B. 400×280),
//    Mausklicks rechnen sie selbst um.
//  - Spiele ohne Canvas (Tic-Tac-Toe, Dame, Memory …): alles wird mit CSS-"zoom" vergrößert.
const MAX_ZOOM = 3;       // Canvas höchstens 3× so groß
const MAX_DOM_ZOOM = 2.2; // Brettspiele höchstens 2,2× so groß
function fitSpace(){
  const ocs = getComputedStyle(overlay);
  const boxW = overlay.clientWidth  - parseFloat(ocs.paddingLeft) - parseFloat(ocs.paddingRight);
  const boxH = overlay.clientHeight - parseFloat(ocs.paddingTop)  - parseFloat(ocs.paddingBottom);
  const topH = overlay.querySelector('.player-top').offsetHeight;
  const diffH = document.getElementById('diffBar')?.offsetHeight || 0;   // 🎚️ Stufen-Schalter braucht auch Platz
  return { boxW, boxH: boxH - topH - diffH - 2 };
}
function fitGame(){
  if(!overlay.classList.contains('open')) return;
  if(window.matchMedia('(max-width: 600px)').matches){   // Handy: CSS macht volle Breite, nur scharf machen
    playerBody.style.zoom = '';
    playerBody.querySelectorAll('canvas').forEach(c => { const w = c.getBoundingClientRect().width; if(c.width && w) makeHD(c, w / c.width); });
    return;
  }
  const { boxW, boxH } = fitSpace();
  const bcs = getComputedStyle(playerBody);
  const padX = parseFloat(bcs.paddingLeft) + parseFloat(bcs.paddingRight) + 4;

  // Canvas suchen: eigene Größe (Spiel-Pixel) oder "width:100%" (z. B. Billard). Fremde Bibliotheken (three.js) nicht anfassen.
  const canvases = [...playerBody.querySelectorAll('canvas')]
    .filter(c => c.width > 0 && c.height > 0 && (!c.style.width || c.dataset.zzfit || c.style.width === '100%'));
  if(canvases.length){
    playerBody.style.zoom = '';
    const c = canvases.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
    const otherH = playerBody.scrollHeight - c.getBoundingClientRect().height;   // HUD, Knöpfe, Hinweise
    const scale = Math.max(0.5, Math.min((boxW - padX) / c.width, (boxH - otherH - 4) / c.height, MAX_ZOOM));
    const w = Math.floor(c.width * scale), h = Math.floor(c.height * scale);
    const wrap = c.closest('.canvas-wrap') || c.parentElement;
    if(c.style.width === '100%' && !c.dataset.zzfit){
      // Spiel will 100% Breite seines Rahmens: dann den Rahmen passend breit machen
      if(wrap){ wrap.style.maxWidth = w + 'px'; wrap.style.width = w + 'px'; }
      makeHD(c, scale);
      return;
    }
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.dataset.zzfit = '1';
    makeHD(c, scale);   // gestochen scharf statt verschwommen
    // Manche Spiele begrenzen ihren Rahmen (z. B. max. 340px) – der muss mitwachsen
    if(wrap && wrap.style.maxWidth){ wrap.style.maxWidth = 'none'; wrap.style.width = 'auto'; }
    return;
  }

  // Kein Canvas: ganzes Spiel mit zoom vergrößern.
  if(playerBody.querySelector('[data-zz-nozoom]')) return;
  playerBody.style.zoom = '';                     // kurz ohne zoom messen (passiert im selben Bild, flackert nicht)
  let natW = 0;
  [...playerBody.children].forEach(el => { natW = Math.max(natW, el.getBoundingClientRect().width); });
  if(!natW) return;
  const natH = playerBody.scrollHeight;
  const scale = Math.min(boxW / (natW + padX), boxH / natH, MAX_DOM_ZOOM);
  playerBody.style.zoom = scale > 1.05 ? scale.toFixed(3) : '';
}
let fitQueued = false;
function queueFit(){ if(fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitGame(); }); }
window.addEventListener('resize', queueFit);
document.addEventListener('fullscreenchange', () => { renderFsBtn(); setTimeout(fitGame, 50); });
// Wenn ein Spiel sein Canvas austauscht oder die Größe ändert, neu anpassen
new MutationObserver(queueFit).observe(playerBody, { childList:true, subtree:true, attributes:true, attributeFilter:['width','height'] });

// Vollbild-Knopf
const fsBtn = document.getElementById('fullscreenBtn');
function renderFsBtn(){
  if(!fsBtn) return;
  const on = document.fullscreenElement === overlay;
  fsBtn.textContent = on ? '🗗' : '⛶';
  fsBtn.title = on ? t('game.fullscreen.exit') : t('game.fullscreen');
}
if(fsBtn){
  if(!document.fullscreenEnabled) fsBtn.hidden = true;   // z. B. iPhone kann das nicht
  fsBtn.onclick = () => {
    if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
    else { overlay.requestFullscreen?.().catch(()=>{}); window.zzStatFlag?.('fs'); }
  };
  renderFsBtn();
}

window.openGame = openGame;
window.closeGame = closeGame;
restartBtn.onclick = ()=>{ if(window.__restartCurrent) window.__restartCurrent(); };

export function hud(...items){
  const div = document.createElement('div');
  div.className = 'player-hud';
  div.innerHTML = items.map(([label,id])=>`<div>${label}: <b id="${id}">0</b></div>`).join('');
  return div;
}

export function overMsg(wrap, text, onRestart){
  const m = document.createElement('div');
  m.className = 'game-overmsg';
  m.innerHTML = `<div style="font-size:20px; font-weight:700;">${text}</div><button>${t('game.play-again')}</button>`;
  m.querySelector('button').onclick = ()=>{ m.classList.remove('show'); onRestart(); };
  wrap.appendChild(m);
  return m;
}

export function mkButton(label, bg, color){
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = `background:${bg||'var(--lime)'};color:${color||'#14101F'};border:none;font-weight:700;font-family:Fredoka;padding:10px 20px;border-radius:10px;cursor:pointer;`;
  return b;
}

export function addLeaderboardUI(gameId, gameTitle){
  const btn = mkButton(t('leaderboard.btn'), 'var(--card)', '#fff');
  const panel = document.createElement('div');
  panel.className = 'hs-panel';
  panel.style.display = 'none';
  btn.onclick = ()=>{
    const showing = panel.style.display !== 'none';
    panel.style.display = showing ? 'none' : 'block';
    if(!showing && window.zzShowLeaderboard) window.zzShowLeaderboard(gameId, gameTitle, panel);
  };
  playerBody.append(btn, panel);
}

export function mkHint(text){
  const d = document.createElement('div');
  d.className='hint';
  d.textContent = text;
  return d;
}

// Window globals for game files — prevents duplicate module instances
// (game files import '../core.js' without version; index.html uses core.js?v=...)
window.zzPlayerBody = playerBody;
window.zzOverMsg = overMsg;
window.zzHud = hud;
window.zzMkButton = mkButton;
window.zzMkHint = mkHint;
window.zzAddLeaderboardUI = addLeaderboardUI;
