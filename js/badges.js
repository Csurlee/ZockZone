// ===== 🏅 ABZEICHEN – 100 Stück zum Sammeln! =====
// Die ZockZone merkt sich, was du spielst (welche Spiele, wie oft, an welchen Tagen, um welche Uhrzeit).
// Daraus werden Abzeichen freigeschaltet. Eingeloggt wird alles im Konto gespeichert (auth.js → zzSyncMeta).
import { GAMES } from './games-list.js?v=20261123f';
import { getLang } from './i18n.js?v=20261129e';
import { sfx } from './sfx.js';

const L = (de, en) => getLang() === 'en' ? en : de;
const validGame = id => GAMES.some(g => g.id === id);
const STATS_KEY = 'zz_stats', SEEN_KEY = 'zz_badges_seen';
const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isDay = d => /^\d{4}-\d\d-\d\d$/.test(d);
// 🛠️ LUKI-ECKE: Streak-Freeze 🧊 – alle FREEZE_EVERY Tage am Stück gibt es einen, höchstens FREEZE_MAX
const FREEZE_EVERY = 7, FREEZE_MAX = 2;

// ---------- Statistik ----------
function emptyStats(){ return { played: {}, days: [], flags: {}, rated: [], best: { dayStarts: 0, dayGames: 0 }, today: { d: '', n: 0, ids: [] }, frozen: [], freezes: 0, freezeAward: '' }; }
function cleanStats(o){
  const s = emptyStats();
  if(!o || typeof o !== 'object') return s;
  if(o.played && typeof o.played === 'object') for(const [id, n] of Object.entries(o.played)) if(validGame(id)) s.played[id] = n | 0;
  if(Array.isArray(o.days)) s.days = o.days.filter(isDay);
  if(o.flags && typeof o.flags === 'object') for(const k of Object.keys(o.flags)) if(o.flags[k] === true) s.flags[k] = true;
  if(Array.isArray(o.rated)) s.rated = o.rated.filter(validGame);
  if(o.best) s.best = { dayStarts: o.best.dayStarts | 0, dayGames: o.best.dayGames | 0 };
  if(Array.isArray(o.frozen)) s.frozen = o.frozen.filter(isDay);
  s.freezes = Math.max(0, Math.min(FREEZE_MAX, o.freezes | 0));
  if(isDay(o.freezeAward)) s.freezeAward = o.freezeAward;
  if(o.today && isDay(o.today.d)) s.today = { d: o.today.d, n: o.today.n | 0, ids: Array.isArray(o.today.ids) ? o.today.ids.filter(validGame) : [] };
  return s;
}
let stats = (() => { try { return cleanStats(JSON.parse(localStorage.getItem(STATS_KEY) || '{}')); } catch { return emptyStats(); } })();
let syncTimer = null, statsLoggedIn = false;

function saveStats(syncToAccount = true){
  stats.days = [...new Set(stats.days)].sort().slice(-400);
  stats.rated = [...new Set(stats.rated)];
  stats.frozen = [...new Set(stats.frozen)].sort().slice(-400);
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
  if(syncToAccount && window.zzSyncMeta){ clearTimeout(syncTimer); syncTimer = setTimeout(() => window.zzSyncMeta({ stats }), 3000); }
}
function longestStreak(days){
  const sorted = [...new Set(days)].sort(); let best = 0, run = 0, prev = null;
  for(const d of sorted){
    const t0 = new Date(d + 'T12:00:00');
    run = (prev && Math.round((t0 - prev) / 86400000) === 1) ? run + 1 : 1;   // Math.round wegen Zeitumstellung (25-Stunden-Tag)
    best = Math.max(best, run); prev = t0;
  }
  return best;
}

// Wird bei jedem Spielstart aufgerufen (core.js → openGame)
export function countGame(id){
  if(!validGame(id)) return;
  const now = new Date(), d = dayStr(now), h = now.getHours();
  const firstToday = !stats.days.includes(d);
  let usedFreeze = 0, gotFreeze = false;
  if(firstToday){
    // 🧊 Verpasste Tage seit dem letzten Spieltag mit Freezes retten (wenn genug da sind)
    const all = [...new Set([...stats.days, ...stats.frozen])].filter(x => x < d).sort();
    const last = all[all.length - 1];
    if(last){
      const missed = Math.round((new Date(d + 'T12:00:00') - new Date(last + 'T12:00:00')) / 86400000) - 1;
      if(missed > 0 && missed <= stats.freezes){
        for(let i = 1; i <= missed; i++){ const x = new Date(last + 'T12:00:00'); x.setDate(x.getDate() + i); stats.frozen.push(dayStr(x)); }
        stats.freezes -= missed; usedFreeze = missed;
      }
    }
  }
  stats.played[id] = (stats.played[id] || 0) + 1;
  stats.days.push(d);
  if(stats.today.d !== d) stats.today = { d, n: 0, ids: [] };
  stats.today.n++;
  if(!stats.today.ids.includes(id)) stats.today.ids.push(id);
  stats.best.dayStarts = Math.max(stats.best.dayStarts, stats.today.n);
  stats.best.dayGames = Math.max(stats.best.dayGames, stats.today.ids.length);
  if(h >= 21) stats.flags.night = true;
  if(h >= 5 && h < 8) stats.flags.early = true;
  if(h === 12) stats.flags.noon = true;
  if(getLang() === 'en') stats.flags.en = true;
  if(firstToday){
    const streak = currentStreak();
    if(streak > 0 && streak % FREEZE_EVERY === 0 && stats.freezeAward !== d && stats.freezes < FREEZE_MAX){ stats.freezes++; stats.freezeAward = d; gotFreeze = true; }
    setTimeout(() => window.zzOnStreakDay?.({ streak, usedFreeze, gotFreeze }), 400);
  }
  saveStats(); checkBadges();
  window.zzRenderStreak?.();
}

// ---------- 🔥 SERIE (wie bei Duolingo) ----------
// Serie = wie viele Tage hintereinander du gespielt hast (bis heute oder gestern). Freeze-Tage 🧊 zählen mit.
function streakSet(){ return new Set([...stats.days, ...stats.frozen]); }
function currentStreak(){
  const set = streakSet(), x = new Date(); x.setHours(12, 0, 0, 0);
  if(!set.has(dayStr(x))) x.setDate(x.getDate() - 1);      // heute noch nicht gespielt → ab gestern zählen
  let skip = stats.freezes;                                 // verpasste Tage, die ein Freeze 🧊 gleich retten wird
  while(!set.has(dayStr(x)) && skip > 0){ x.setDate(x.getDate() - 1); skip--; }
  let n = 0; while(set.has(dayStr(x))){ n++; x.setDate(x.getDate() - 1); }
  return n;
}
window.zzStreakInfo = () => {
  const set = streakSet(), real = new Set(stats.days), frozen = new Set(stats.frozen);
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const week = [];
  for(let i = 0; i < 7; i++){
    const x = new Date(monday); x.setDate(monday.getDate() + i); const ds = dayStr(x);
    week.push({ d: ds, played: real.has(ds), frozen: frozen.has(ds) && !real.has(ds), isToday: ds === dayStr(today), future: x > today });
  }
  const streak = currentStreak();
  const broken = streak === 0 && set.size > 0;   // früher gespielt, aber die Serie ist gerissen
  return { streak, playedToday: real.has(dayStr(today)), longest: longestStreak([...set]), freezes: stats.freezes, freezeMax: FREEZE_MAX, freezeEvery: FREEZE_EVERY, week, broken };
};
// Kleine Ereignisse: 'fs' (Vollbild), 'report' (Problem gemeldet)
window.zzStatFlag = (k) => { if(stats.flags[k]) return; stats.flags[k] = true; saveStats(); checkBadges(); };
window.zzStatRated = (id) => { if(!validGame(id) || stats.rated.includes(id)) return; stats.rated.push(id); saveStats(); checkBadges(); };

// Beim Einloggen: Konto-Statistik und Browser-Statistik zusammenlegen. Beim Ausloggen: leeren.
export function mergeAccountStats(){
  const loggedIn = !!(window.zzIsLoggedIn && window.zzIsLoggedIn());
  if(loggedIn){
    const r = cleanStats(window.zzAccountMeta?.('stats'));
    for(const [id, n] of Object.entries(r.played)) stats.played[id] = Math.max(stats.played[id] || 0, n);
    stats.days = stats.days.concat(r.days);
    Object.assign(stats.flags, r.flags);
    stats.rated = stats.rated.concat(r.rated);
    stats.frozen = stats.frozen.concat(r.frozen);
    stats.freezes = Math.max(stats.freezes, r.freezes);
    if(r.freezeAward > stats.freezeAward) stats.freezeAward = r.freezeAward;
    stats.best.dayStarts = Math.max(stats.best.dayStarts, r.best.dayStarts);
    stats.best.dayGames = Math.max(stats.best.dayGames, r.best.dayGames);
    saveStats(true); checkBadges({ member: 1 });
  } else if(statsLoggedIn){
    stats = emptyStats(); saveStats(false);
    try { localStorage.removeItem(SEEN_KEY); } catch {}
  }
  statsLoggedIn = loggedIn;
  renderBadgeHeader(); window.zzRenderStreak?.();
}

// ---------- 🛠️ LUKI-ECKE: Die Abzeichen ----------
// Jede Zeile: [Zahl die man braucht, Icon, deutscher Name, englischer Name]
// Willst du ein neues Abzeichen? Füg einfach eine Zeile in eine Gruppe ein!
const GROUPS = [
  { id: 'games', de: '🎮 Entdecken', en: '🎮 Discover', get: c => c.distinct,
    dd: n => n === 1 ? 'Dein erstes Spiel gestartet' : `${n} verschiedene Spiele gespielt`,
    ed: n => n === 1 ? 'Started your first game' : `Played ${n} different games`,
    tiers: [[1,'👣','Erster Schritt','First step'],[5,'🐣','Neuling','Newbie'],[10,'🎮','Entdecker','Explorer'],[15,'🔍','Neugierig','Curious'],
            [20,'🗺️','Kundschafter','Scout'],[25,'🧭','Weltenbummler','Globetrotter'],[30,'🚀','Abenteurer','Adventurer'],[40,'🌍','Weltreisender','World traveller'],
            [50,'🎯','Halbzeit','Halfway'],[60,'🧳','Sammelwütig','Keen collector'],[70,'🦅','Überflieger','High flyer'],[75,'🌟','Dreiviertel','Three quarters'],
            [80,'🏔️','Gipfelstürmer','Summiteer'],[90,'🌠','Fast geschafft','Almost there'],[GAMES.length,'💯','Alles-Zocker','Completionist']] },
  { id: 'starts', de: '🕹️ Spielstarts', en: '🕹️ Game starts', get: c => c.total,
    dd: n => `${n} Mal ein Spiel gestartet`, ed: n => `Started a game ${n} times`,
    tiers: [[10,'🕹️','Aufgewärmt','Warmed up'],[25,'🎲','Spielkind','Playful'],[50,'⚙️','Dranbleiber','Keeps going'],[100,'🔋','Dauerzocker','Non-stop gamer'],
            [200,'⚡','Zock-Maschine','Game machine'],[300,'🌪️','Wirbelwind','Whirlwind'],[500,'🦾','Unermüdlich','Tireless'],[750,'🛸','Zock-Profi','Pro gamer'],[1000,'👾','Legende','Legend']] },
  { id: 'days', de: '📆 Spieltage', en: '📆 Play days', get: c => c.days,
    dd: n => `An ${n} verschiedenen Tagen gespielt`, ed: n => `Played on ${n} different days`,
    tiers: [[2,'📆','Wiederkommer','Returner'],[5,'🌱','Stammgast','Regular'],[10,'🌿','Dauergast','Frequent guest'],[20,'🌳','Wie zuhause','At home'],
            [30,'📅','Monatszocker','Month gamer'],[50,'🏡','ZockZone-Bewohner','ZockZone resident'],[75,'🪴','Treue Seele','Loyal soul'],[100,'💎','Hunderter','Hundred days'],
            [200,'🏰','Urgestein','Veteran'],[365,'🎂','Ein ganzes Jahr','A whole year']] },
  { id: 'streak', de: '🔥 Serien', en: '🔥 Streaks', get: c => c.streak,
    dd: n => `${n} Tage hintereinander gespielt`, ed: n => `Played ${n} days in a row`,
    tiers: [[2,'✌️','Zwei am Stück','Two in a row'],[3,'🔥','Treuer Zocker','Loyal gamer'],[5,'🌶️','Heiß gelaufen','Heating up'],[7,'🗓️','Wochen-Held','Week hero'],
            [10,'🧨','Zehn am Stück','Ten in a row'],[14,'🌋','Zwei Wochen','Two weeks'],[21,'☄️','Drei Wochen','Three weeks'],[30,'🏅','Monats-Serie','Month streak']] },
  { id: 'favs', de: '⭐ Favoriten', en: '⭐ Favourites', get: c => c.favs,
    dd: n => n === 1 ? 'Dein erster Favorit' : `${n} Spiele als Favorit`, ed: n => n === 1 ? 'Your first favourite' : `${n} games as favourites`,
    tiers: [[1,'💛','Erster Liebling','First favourite'],[3,'⭐','Sternchen','Little star'],[5,'🌟','Sammler','Collector'],[10,'✨','Sternenhimmel','Starry sky'],[20,'🌌','Galaxie','Galaxy']] },
  { id: 'one', de: '❤️ Lieblingsspiel', en: '❤️ Favourite game', get: c => c.maxOne,
    dd: n => `Ein Spiel ${n} Mal gestartet`, ed: n => `Started one game ${n} times`,
    tiers: [[10,'❤️','Lieblingsspiel','Favourite game'],[25,'🔁','Nochmal!','Again!'],[50,'🧲','Nicht zu stoppen','Unstoppable'],[100,'🏟️','Spezialist','Specialist']] },
  { id: 'records', de: '🏆 Rekorde', en: '🏆 Records', get: c => c.records, login: true,
    dd: n => n === 1 ? 'Dein erster Rekord in der Rangliste' : `Bei ${n} Spielen einen Rekord`, ed: n => n === 1 ? 'Your first leaderboard record' : `A record in ${n} games`,
    tiers: [[1,'🏆','Erster Rekord','First record'],[5,'🎖️','Rekordsammler','Record collector'],[10,'📈','Rekordjäger','Record hunter'],
            [20,'📊','Rekordmaschine','Record machine'],[30,'🗿','Rekord-Riese','Record giant'],[50,'🏛️','Rekord-Legende','Record legend']] },
  { id: 'top10', de: '🔟 Top 10', en: '🔟 Top 10', get: c => c.top10, login: true,
    dd: n => n === 1 ? 'Einmal unter den Top 10' : `Bei ${n} Spielen unter den Top 10`, ed: n => n === 1 ? 'Once in the top 10' : `Top 10 in ${n} games`,
    tiers: [[1,'🔟','Top 10','Top 10'],[5,'🎗️','Fünfmal Top 10','Five times top 10'],[10,'🎪','Top-10-Profi','Top 10 pro']] },
  { id: 'top3', de: '🥉 Podest', en: '🥉 Podium', get: c => c.top3, login: true,
    dd: n => n === 1 ? 'Einmal unter den Top 3' : `Bei ${n} Spielen unter den Top 3`, ed: n => n === 1 ? 'Once in the top 3' : `Top 3 in ${n} games`,
    tiers: [[1,'🥉','Treppchen','Podium'],[3,'🥈','Podest-Gast','Podium guest'],[5,'🪜','Podest-Profi','Podium pro'],[10,'🏵️','Podest-König','Podium king']] },
  { id: 'first', de: '👑 Platz 1', en: '👑 Rank 1', get: c => c.first, login: true,
    dd: n => n === 1 ? 'Einmal Platz 1 in einer Rangliste' : `Bei ${n} Spielen auf Platz 1`, ed: n => n === 1 ? 'Rank 1 on a leaderboard once' : `Rank 1 in ${n} games`,
    tiers: [[1,'👑','Champion','Champion'],[3,'🦁','König','King'],[5,'🐉','Herrscher','Ruler'],[10,'🌞','Unbesiegbar','Unbeatable']] },
];
const CATS = [
  { cat: 'arcade',  de: 'Arcade', en: 'arcade',   few: [5,'👾','Arcade-Fan','Arcade fan'],     all: ['🕹️','Arcade-Meister','Arcade master'] },
  { cat: 'puzzle',  de: 'Puzzle', en: 'puzzle',   few: [5,'🧠','Knobler','Puzzler'],            all: ['🧩','Puzzle-Meister','Puzzle master'] },
  { cat: 'reflex',  de: 'Reflex', en: 'reflex',   few: [5,'⚡','Flink','Quick'],                all: ['🏎️','Reflex-Meister','Reflex master'] },
  { cat: '2player', de: '2-Spieler', en: '2-player', few: [5,'👥','Partyspieler','Party player'], all: ['🎉','Duell-Meister','Duel master'] },
];
// Besondere Abzeichen: [id, Icon, Name de, Name en, Text de, Text en, wann geschafft?, braucht Login?]
const SPECIAL = [
  ['team',    '🤝','Teamplayer','Team player','Ein 2-Spieler-Spiel gespielt','Played a 2-player game', c => c.cat['2player'] >= 1],
  ['allround','🌈','Allrounder','All-rounder','Aus jeder Kategorie ein Spiel','One game from every category', c => CATS.every(k => c.cat[k.cat] >= 1)],
  ['night',   '🦉','Nachteule','Night owl','Nach 21 Uhr gespielt','Played after 9 pm', c => c.flags.night],
  ['early',   '🐓','Frühaufsteher','Early bird','Vor 8 Uhr morgens gespielt','Played before 8 am', c => c.flags.early],
  ['noon',    '🍕','Mittagspause','Lunch break','Zwischen 12 und 13 Uhr gespielt','Played between 12 and 1 pm', c => c.flags.noon],
  ['weekend', '🛋️','Wochenend-Zocker','Weekend gamer','Am Wochenende gespielt','Played on a weekend', c => c.weekend],
  ['week',    '📅','Ganze Woche','Whole week','An jedem Wochentag einmal gespielt (Mo–So)','Played on every weekday (Mon–Sun)', c => c.weekdays >= 7],
  ['month3',  '🍂','Drei Monate','Three months','In 3 verschiedenen Monaten gespielt','Played in 3 different months', c => c.months >= 3],
  ['month6',  '🌗','Halbes Jahr','Half a year','In 6 verschiedenen Monaten gespielt','Played in 6 different months', c => c.months >= 6],
  ['month12', '🎆','Jahres-Zocker','Year gamer','In 12 verschiedenen Monaten gespielt','Played in 12 different months', c => c.months >= 12],
  ['day10',   '☀️','Zock-Tag','Gaming day','10 Spiele an einem Tag gestartet','Started 10 games in one day', c => c.dayStarts >= 10],
  ['day25',   '🎢','Marathon','Marathon','25 Spiele an einem Tag gestartet','Started 25 games in one day', c => c.dayStarts >= 25],
  ['day50',   '🏃','Super-Marathon','Super marathon','50 Spiele an einem Tag gestartet','Started 50 games in one day', c => c.dayStarts >= 50],
  ['mix5',    '🎨','Bunter Tag','Colourful day','5 verschiedene Spiele an einem Tag','5 different games in one day', c => c.dayGames >= 5],
  ['mix10',   '🎠','Spiele-Party','Game party','10 verschiedene Spiele an einem Tag','10 different games in one day', c => c.dayGames >= 10],
  ['mix20',   '🎡','Mega-Party','Mega party','20 verschiedene Spiele an einem Tag','20 different games in one day', c => c.dayGames >= 20],
  ['new',     '✨','Neugier','Curiosity','Alle Spiele mit NEU-Schild gespielt','Played every game tagged NEW', c => c.allNew],
  ['hot',     '🌶️','Trendsetter','Trendsetter','Alle HOT-Spiele gespielt','Played every HOT game', c => c.allHot],
  ['en',      '🇬🇧','Weltsprache','World language','Auf Englisch gespielt','Played in English', c => c.flags.en],
  ['fs',      '📺','Großbild','Big screen','Ein Spiel im Vollbild gespielt','Played a game in fullscreen', c => c.flags.fs],
  ['rate1',   '🗳️','Kritiker','Critic','Ein Spiel mit Sternen bewertet','Rated a game with stars', c => c.rated >= 1],
  ['rate10',  '📝','Tester','Tester','10 Spiele bewertet','Rated 10 games', c => c.rated >= 10],
  ['report',  '🐞','Helfer','Helper','Ein Problem gemeldet','Reported a problem', c => c.flags.report],
  ['member',  '🪪','Mitglied','Member','Ein ZockZone-Konto haben','Have a ZockZone account', c => c.member, true],
];

// Alle Abzeichen in einer Liste zusammenbauen
const BADGES = [];
for(const g of GROUPS) for(const [need, icon, de, en] of g.tiers)
  BADGES.push({ id: `${g.id}${need}`, group: g, icon, de, en, dd: g.dd(need), ed: g.ed(need), need, get: g.get, login: g.login });
const catGroup = { id: 'cats', de: '🗂️ Kategorien', en: '🗂️ Categories' };
for(const k of CATS){
  const total = GAMES.filter(g => g.cat === k.cat).length;
  BADGES.push({ id: `cat_${k.cat}5`, group: catGroup, icon: k.few[1], de: k.few[2], en: k.few[3], dd: `5 ${k.de}-Spiele gespielt`, ed: `Played 5 ${k.en} games`, need: 5, get: c => c.cat[k.cat] });
  BADGES.push({ id: `cat_${k.cat}all`, group: catGroup, icon: k.all[0], de: k.all[1], en: k.all[2], dd: `Alle ${total} ${k.de}-Spiele gespielt`, ed: `Played all ${total} ${k.en} games`, need: total, get: c => c.cat[k.cat] });
}
const specialGroup = { id: 'special', de: '🎁 Besondere', en: '🎁 Special' };
for(const [id, icon, de, en, dd, ed, test, login] of SPECIAL)
  BADGES.push({ id, group: specialGroup, icon, de, en, dd, ed, need: 1, get: c => (login && c.member === null) ? null : (test(c) ? 1 : 0), login });

// extra = Zahlen aus der Rangliste (kennt nur auth.js): { records, top10, top3, first, member }
window.zzBadges = (extra = {}) => {
  const ids = Object.keys(stats.played).filter(validGame);
  const days = [...new Set(stats.days)];
  const cat = {}; for(const k of CATS) cat[k.cat] = ids.filter(id => GAMES.find(g => g.id === id)?.cat === k.cat).length;
  const loggedIn = !!(window.zzIsLoggedIn && window.zzIsLoggedIn());
  const c = {
    distinct: ids.length,
    total: Object.values(stats.played).reduce((a, n) => a + (n | 0), 0),
    maxOne: Math.max(0, ...Object.values(stats.played)),
    days: days.length,
    streak: longestStreak([...days, ...stats.frozen]),
    favs: (window.zzGetFavs?.() || []).length,
    cat, flags: stats.flags,
    weekend: days.some(d => [0, 6].includes(new Date(d + 'T12:00:00').getDay())),
    weekdays: new Set(days.map(d => new Date(d + 'T12:00:00').getDay())).size,
    months: new Set(days.map(d => d.slice(0, 7))).size,
    dayStarts: stats.best.dayStarts, dayGames: stats.best.dayGames,
    allNew: GAMES.filter(g => g.tag === 'new').every(g => stats.played[g.id]),
    allHot: GAMES.filter(g => g.tag === 'hot').every(g => stats.played[g.id]),
    rated: stats.rated.length,
    records: extra.records ?? null, top10: extra.top10 ?? null, top3: extra.top3 ?? null, first: extra.first ?? null,
    member: loggedIn ? 1 : 0,
  };
  return BADGES.map(b => {
    const have = b.get(c);
    return { id: b.id, icon: b.icon, name: L(b.de, b.en), desc: L(b.dd, b.ed), group: L(b.group.de, b.group.en),
             need: b.need, have: have ?? 0, known: have !== null && have !== undefined, done: have !== null && have !== undefined && have >= b.need };
  });
};
window.zzBadgeTotal = BADGES.length;

// ---------- Meldung beim Freischalten ----------
function badgeToast(msg){
  let el = document.getElementById('zzBadgeToast');
  if(!el){ el = document.createElement('div'); el.id = 'zzBadgeToast'; document.body.appendChild(el); }
  el.textContent = msg; el.className = 'zz-toast zz-badge-toast zz-toast-show';
  clearTimeout(el._t); el._t = setTimeout(() => { el.className = 'zz-toast zz-badge-toast'; }, 4500);
}
function readSeen(){ try { const a = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
export function checkBadges(extra){
  const seen = readSeen();
  const fresh = window.zzBadges(extra).filter(b => b.done && !seen.includes(b.id));
  if(fresh.length){
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map(b => b.id)])); } catch {}
    sfx.win?.();
    badgeToast(fresh.length === 1
      ? `🏅 ${L('Neues Abzeichen', 'New badge')}: ${fresh[0].icon} ${fresh[0].name}!`
      : `🏅 ${fresh.length} ${L('neue Abzeichen', 'new badges')}: ${fresh.slice(0, 8).map(b => b.icon).join(' ')}${fresh.length > 8 ? ' …' : ''}`);
  }
  renderBadgeHeader();
}
window.zzCheckBadges = checkBadges;

// 🏅 Zahl am Symbol oben in der Leiste
export function renderBadgeHeader(){
  const el = document.getElementById('badgeHeaderCount'); if(!el) return;
  const ids = new Set([...readSeen(), ...window.zzBadges().filter(b => b.done).map(b => b.id)]);
  el.textContent = `${BADGES.filter(b => ids.has(b.id)).length}/${BADGES.length}`;
}
setTimeout(renderBadgeHeader, 0);
