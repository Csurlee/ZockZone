import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.2';
import { t, getLang } from './i18n.js?v=20261122o';
import { GAMES } from './games-list.js?v=20261123f';
import { makeHD } from './hd.js?v=20261122r';
import { sfx } from './sfx.js';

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

// ============ 🏅 ABZEICHEN ============
// Die ZockZone merkt sich, welche Spiele du wie oft startest und an welchen Tagen du spielst.
// Daraus werden Abzeichen freigeschaltet. Eingeloggt wird das auch im Konto gespeichert.
const STATS_KEY = 'zz_stats', SEEN_KEY = 'zz_badges_seen';
function loadStats(){
  try {
    const o = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return { played: (o.played && typeof o.played === 'object') ? o.played : {}, days: Array.isArray(o.days) ? o.days : [] };
  } catch { return { played: {}, days: [] }; }
}
let stats = loadStats(), statsSyncTimer = null, statsLoggedIn = false;
const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function saveStats(syncToAccount = true){
  stats.days = [...new Set(stats.days)].sort().slice(-400);
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
  if(syncToAccount && window.zzSyncMeta){ clearTimeout(statsSyncTimer); statsSyncTimer = setTimeout(() => window.zzSyncMeta({ stats }), 3000); }
}
// Längste Serie von Tagen hintereinander
function longestStreak(days){
  const sorted = [...new Set(days)].sort(); let best = 0, run = 0, prev = null;
  for(const d of sorted){
    const t0 = new Date(d + 'T12:00:00');
    run = (prev && Math.round((t0 - prev) / 86400000) === 1) ? run + 1 : 1;
    best = Math.max(best, run); prev = t0;
  }
  return best;
}
function mergeAccountStats(){
  const loggedIn = !!(window.zzIsLoggedIn && window.zzIsLoggedIn());
  if(loggedIn){
    const r = window.zzAccountMeta?.('stats');
    if(r && typeof r === 'object'){
      for(const [id, n] of Object.entries(r.played || {})) if(validGame(id)) stats.played[id] = Math.max(stats.played[id] || 0, n | 0);
      if(Array.isArray(r.days)) stats.days = stats.days.concat(r.days.filter(d => /^\d{4}-\d\d-\d\d$/.test(d)));
    }
    saveStats(true);
    checkBadges();
  } else if(statsLoggedIn){ stats = { played: {}, days: [] }; saveStats(false); try { localStorage.removeItem(SEEN_KEY); } catch {} }
  statsLoggedIn = loggedIn;
}
function countGame(id){
  stats.played[id] = (stats.played[id] || 0) + 1;
  stats.days.push(dayStr(new Date()));
  saveStats(true);
  checkBadges();
}
const CATS = ['arcade', 'puzzle', 'reflex', '2player'];
// 🛠️ LUKI-ECKE: Hier kannst du eigene Abzeichen erfinden! Jedes braucht eine id, ein icon, Namen, Text und wann man es bekommt (get / need).
const BADGES = [
  { id:'first',    icon:'👣', de:'Erster Schritt',  en:'First step',      dd:'Dein erstes Spiel gestartet',        ed:'Started your first game',          get:c => c.distinct, need:1 },
  { id:'explorer', icon:'🎮', de:'Entdecker',       en:'Explorer',        dd:'10 verschiedene Spiele gespielt',    ed:'Played 10 different games',        get:c => c.distinct, need:10 },
  { id:'traveler', icon:'🧭', de:'Weltenbummler',   en:'Globetrotter',    dd:'25 verschiedene Spiele gespielt',    ed:'Played 25 different games',        get:c => c.distinct, need:25 },
  { id:'all',      icon:'💯', de:'Alles-Zocker',    en:'Completionist',   dd:'Jedes Spiel der ZockZone gespielt',  ed:'Played every ZockZone game',       get:c => c.distinct, need:GAMES.length },
  { id:'starts',   icon:'🕹️', de:'Dauerzocker',     en:'Non-stop gamer',  dd:'100 Mal ein Spiel gestartet',        ed:'Started a game 100 times',         get:c => c.total,    need:100 },
  { id:'allround', icon:'🌈', de:'Allrounder',      en:'All-rounder',     dd:'Aus jeder Kategorie ein Spiel',      ed:'One game from every category',     get:c => c.cats,     need:CATS.length },
  { id:'team',     icon:'👥', de:'Teamplayer',      en:'Team player',     dd:'Ein 2-Spieler-Spiel gespielt',       ed:'Played a 2-player game',           get:c => c.two,      need:1 },
  { id:'fav',      icon:'⭐', de:'Sammler',         en:'Collector',       dd:'5 Spiele als Favorit',               ed:'5 games as favourites',            get:c => c.favs,     need:5 },
  { id:'streak3',  icon:'🔥', de:'Treuer Zocker',   en:'Loyal gamer',     dd:'3 Tage hintereinander gespielt',     ed:'Played 3 days in a row',           get:c => c.streak,   need:3 },
  { id:'streak7',  icon:'🗓️', de:'Wochen-Held',     en:'Week hero',       dd:'7 Tage hintereinander gespielt',     ed:'Played 7 days in a row',           get:c => c.streak,   need:7 },
  { id:'records',  icon:'🏆', de:'Rekordjäger',     en:'Record hunter',   dd:'Bei 10 Spielen einen Rekord',        ed:'A record in 10 games',             get:c => c.records,  need:10, login:true },
  { id:'podium',   icon:'🥉', de:'Treppchen',       en:'Podium',          dd:'Einmal unter den Top 3',             ed:'Once in the top 3',                get:c => c.top3,     need:1,  login:true },
  { id:'champ',    icon:'👑', de:'Champion',        en:'Champion',        dd:'Einmal Platz 1 in einer Rangliste',  ed:'Rank 1 on a leaderboard once',     get:c => c.first,    need:1,  login:true },
];
// extra = Zahlen aus der Rangliste (nur im Profil bekannt): { records, top3, first }
window.zzBadges = (extra = {}) => {
  const ids = Object.keys(stats.played).filter(validGame);
  const c = {
    distinct: ids.length,
    total: Object.values(stats.played).reduce((a, n) => a + (n | 0), 0),
    cats: CATS.filter(cat => ids.some(id => GAMES.find(g => g.id === id)?.cat === cat)).length,
    two: ids.filter(id => GAMES.find(g => g.id === id)?.cat === '2player').length,
    favs: favs.length,
    streak: longestStreak(stats.days),
    records: extra.records ?? null, top3: extra.top3 ?? null, first: extra.first ?? null,
  };
  return BADGES.map(b => {
    const have = b.get(c);
    return { id: b.id, icon: b.icon, name: L(b.de, b.en), desc: L(b.dd, b.ed), need: b.need, have: have ?? 0, known: have !== null, done: have !== null && have >= b.need };
  });
};
function badgeToast(msg){
  let el = document.getElementById('zzBadgeToast');
  if(!el){ el = document.createElement('div'); el.id = 'zzBadgeToast'; document.body.appendChild(el); }
  el.textContent = msg; el.className = 'zz-toast zz-badge-toast zz-toast-show';
  clearTimeout(el._t); el._t = setTimeout(() => { el.className = 'zz-toast zz-badge-toast'; }, 4500);
}
function checkBadges(extra){
  let seen; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { seen = []; }
  if(!Array.isArray(seen)) seen = [];
  const fresh = window.zzBadges(extra).filter(b => b.done && !seen.includes(b.id));
  if(!fresh.length){ renderBadgeHeader(); return; }
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map(b => b.id)])); } catch {}
  sfx.win?.();
  badgeToast(fresh.length === 1
    ? `🏅 ${L('Neues Abzeichen', 'New badge')}: ${fresh[0].icon} ${fresh[0].name}!`
    : `🏅 ${fresh.length} ${L('neue Abzeichen', 'new badges')}: ${fresh.map(b => b.icon).join(' ')}`);
  renderBadgeHeader();
}
window.zzCheckBadges = checkBadges;
setTimeout(() => renderBadgeHeader(), 0);
// 🏅 Zahl am Symbol oben: wie viele Abzeichen schon freigeschaltet sind
function renderBadgeHeader(){
  const el = document.getElementById('badgeHeaderCount'); if(!el) return;
  let seen; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { seen = []; }
  const ids = new Set([...(Array.isArray(seen) ? seen : []), ...window.zzBadges().filter(b => b.done).map(b => b.id)]);
  el.textContent = `${BADGES.filter(b => ids.has(b.id)).length}/${BADGES.length}`;
}
window.addEventListener('zz:auth-changed', renderBadgeHeader);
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

const builders = {
  snake: () => import('./games/snake.js'),
  twenty48: () => import('./games/twenty48.js?v=20261122n'),
  memory: () => import('./games/memory.js'),
  whack: () => import('./games/whack.js'),
  flappy: () => import('./games/flappy.js'),
  ttt: () => import('./games/ttt.js'),
  billiard: () => import('./games/billiard.js?v=20261122l'),
  blackjack: () => import('./games/blackjack.js?v=20261122a'),
  pong: () => import('./games/pong.js'),
  breakout: () => import('./games/breakout.js'),
  minesweeper: () => import('./games/minesweeper.js'),
  simon: () => import('./games/simon.js'),
  connect4: () => import('./games/connect4.js'),
  tetris: () => import('./games/tetris.js'),
  reaction: () => import('./games/reaction.js'),
  rps: () => import('./games/rps.js?v=20261122a'),
  dice: () => import('./games/dice.js'),
  hangman: () => import('./games/hangman.js?v=20261122a'),
  mathblitz: () => import('./games/mathblitz.js'),
  stroop: () => import('./games/stroop.js'),
  runner: () => import('./games/runner.js'),
  asteroids: () => import('./games/asteroids.js'),
  invaders: () => import('./games/invaders.js'),
  maze: () => import('./games/maze.js'),
  bubble: () => import('./games/bubble.js'),
  sliding: () => import('./games/sliding.js'),
  wordle: () => import('./games/wordle.js'),
  traffic: () => import('./games/traffic.js'),
  checkers: () => import('./games/checkers.js'),
  reversi: () => import('./games/reversi.js'),
  battleship: () => import('./games/battleship.js'),
  quiz: () => import('./games/quiz.js'),
  guessnumber: () => import('./games/guessnumber.js?v=20261122a'),
  fruitslice: () => import('./games/fruitslice.js?v=20261122a'),
  rhythm: () => import('./games/rhythm.js'),
  anagram: () => import('./games/anagram.js'),
  lightsout: () => import('./games/lightsout.js'),
  hanoi: () => import('./games/hanoi.js'),
  nim: () => import('./games/nim.js'),
  sudoku: () => import('./games/sudoku.js'),
  snakesladders: () => import('./games/snakesladders.js'),
  darts: () => import('./games/darts.js'),
  clicker: () => import('./games/clicker.js'),
  airhockey: () => import('./games/airhockey.js?v=20261123h'),
  timingbar: () => import('./games/timingbar.js'),
  match3: () => import('./games/match3.js'),
  typing: () => import('./games/typing.js'),
  slots: () => import('./games/slots.js'),
  racer: () => import('./games/racer.js'),
  kartclash: () => import('./games/kartclash.js'),
  tanks: () => import('./games/tanks.js?v=20261122d'),
  basketball: () => import('./games/basketball.js?v=20261123i'),
  balloons: () => import('./games/balloons.js?v=20261123i'),
  catcher: () => import('./games/catcher.js?v=20261123i'),
  cloudjump: () => import('./games/cloudjump.js?v=20261123i'),
  dotsboxes: () => import('./games/dotsboxes.js?v=20261123i'),
  fishing: () => import('./games/fishing.js?v=20261123i'),
  flood: () => import('./games/flood.js?v=20261123i'),
  muehle: () => import('./games/muehle.js?v=20261123i'),
  numbermemory: () => import('./games/numbermemory.js?v=20261123i'),
  stacker: () => import('./games/stacker.js?v=20261123i'),
  minigolf: () => import('./games/minigolf.js?v=20261123i'),
  rocketland: () => import('./games/rocketland.js?v=20261123i'),
  ski: () => import('./games/ski.js?v=20261123i'),
  towerdefense: () => import('./games/towerdefense.js?v=20261123i'),
  bowling: () => import('./games/bowling.js?v=20261123i'),
  codebreaker: () => import('./games/codebreaker.js?v=20261123i'),
  timesrace: () => import('./games/timesrace.js?v=20261123i'),
  clockquiz: () => import('./games/clockquiz.js?v=20261123i'),
  meteorshield: () => import('./games/meteorshield.js?v=20261123i'),
  trainswitch: () => import('./games/trainswitch.js?v=20261123i'),
  wordsearch: () => import('./games/wordsearch.js?v=20261123i'),
  fivedice: () => import('./games/fivedice.js?v=20261123i'),
  paintnumbers: () => import('./games/paintnumbers.js?v=20261123i'),
  pianoecho: () => import('./games/pianoecho.js?v=20261123i'),
  parking: () => import('./games/parking.js?v=20261123i'),
  canthrow: () => import('./games/canthrow.js?v=20261123i'),
  quickdraw: () => import('./games/quickdraw.js?v=20261123i'),
  tugofwar: () => import('./games/tugofwar.js?v=20261123i'),
  maumau: () => import('./games/maumau.js?v=20261123i'),
  numbersprint: () => import('./games/numbersprint.js?v=20261123i'),
  flipper: () => import('./games/flipper.js?v=20261123i'),
  duckcross: () => import('./games/duckcross.js?v=20261123i'),
  treasure: () => import('./games/treasure.js?v=20261123i'),
  laser: () => import('./games/laser.js?v=20261123i'),
  penguinslide: () => import('./games/penguinslide.js?v=20261123i'),
  garden: () => import('./games/garden.js?v=20261123i'),
  lightracer: () => import('./games/lightracer.js?v=20261123i'),
  parachute: () => import('./games/parachute.js?v=20261123i'),
  chainreaction: () => import('./games/chainreaction.js?v=20261123i'),
  pipes: () => import('./games/pipes.js?v=20261123i'),
  domino: () => import('./games/domino.js?v=20261123i'),
  pumpdare: () => import('./games/pumpdare.js?v=20261123i'),
  conveyor: () => import('./games/conveyor.js?v=20261123i'),
  spacepatrol: () => import('./games/spacepatrol.js?v=20261123i'),
  scale: () => import('./games/scale.js?v=20261123i'),
  beeflight: () => import('./games/beeflight.js?v=20261123i'),
  firefighter: () => import('./games/firefighter.js?v=20261123i'),
  ultimatettt: () => import('./games/ultimatettt.js?v=20261123i'),
  numpyramid: () => import('./games/numpyramid.js?v=20261123i')
};

async function loadGame(id){
  if(currentCleanup) currentCleanup();
  playerBody.innerHTML = '';
  playerBody.style.zoom = '';
  window.__restartCurrent = null;
  const mod = await builders[id]();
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
  return { boxW, boxH: boxH - topH - 2 };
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
    else overlay.requestFullscreen?.().catch(()=>{});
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
