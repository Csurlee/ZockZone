// ===== 🔥 SERIE – wie bei Duolingo =====
// Jeden Tag mindestens ein Spiel spielen → die Serie wächst. Einen Tag vergessen → Serie weg (außer du hast einen Freeze 🧊).
// Die Zahlen kommen aus badges.js (window.zzStreakInfo). Hier ist nur die Anzeige.
import { getLang } from './i18n.js?v=20261122o';

const L = (de, en) => getLang() === 'en' ? en : de;
const DAYS = () => getLang() === 'en' ? ['Mo','Tu','We','Th','Fr','Sa','Su'] : ['Mo','Di','Mi','Do','Fr','Sa','So'];

function weekHtml(info){
  return `<div class="streak-week">${info.week.map((w, i) => `
    <div class="streak-day${w.played ? ' on' : ''}${w.frozen ? ' frozen' : ''}${w.isToday ? ' today' : ''}${w.future ? ' future' : ''}">
      <span class="streak-day-name">${DAYS()[i]}</span>
      <span class="streak-day-icon">${w.played ? '🔥' : w.frozen ? '🧊' : w.future ? '' : w.isToday ? '⏳' : '·'}</span>
    </div>`).join('')}</div>`;
}

// Oben in der Leiste: 🔥 Zahl (grau, wenn heute noch nicht gespielt)
function renderStreak(){
  const info = window.zzStreakInfo?.(); if(!info) return;
  const btn = document.getElementById('streakBtn'); if(!btn) return;
  document.getElementById('streakCount').textContent = info.streak;
  btn.classList.toggle('lit', info.playedToday);
  btn.title = info.playedToday ? L('Heute schon gespielt – Serie gesichert! 🔥', 'Played today – streak safe! 🔥')
                               : L('Spiel heute ein Spiel, damit deine Serie weitergeht!', 'Play a game today to keep your streak!');
}
window.zzRenderStreak = renderStreak;

// Zeit bis Mitternacht
function timeLeft(){
  const now = new Date(), end = new Date(now); end.setHours(24, 0, 0, 0);
  const m = Math.floor((end - now) / 60000), h = Math.floor(m / 60);
  return h > 0 ? `${h} h ${m % 60} min` : `${m} min`;
}

// Fenster beim Klick auf die Flamme
function ensureOverlay(){
  let o = document.getElementById('streakOverlay');
  if(o) return o;
  o = document.createElement('div');
  o.className = 'auth-overlay'; o.id = 'streakOverlay';
  o.innerHTML = `<div class="auth-box streak-box" style="position:relative;">
    <button class="icon-btn auth-close" id="streakClose">✕</button>
    <div id="streakBody"></div></div>`;
  document.body.appendChild(o);
  o.querySelector('#streakClose').addEventListener('click', () => o.classList.remove('open'));
  o.addEventListener('click', e => { if(e.target === o) o.classList.remove('open'); });
  return o;
}
window.zzOpenStreak = () => {
  const info = window.zzStreakInfo?.(); if(!info) return;
  const o = ensureOverlay();
  const status = info.playedToday
    ? `<div class="streak-status ok">✅ ${L('Heute schon gespielt – deine Serie ist sicher!', 'Played today – your streak is safe!')}</div>`
    : info.streak > 0
      ? `<div class="streak-status warn">⚠️ ${L(`Spiel heute noch ein Spiel, sonst ist deine Serie weg! Noch ${timeLeft()}.`, `Play a game today or you lose your streak! ${timeLeft()} left.`)}</div>`
      : info.broken
        ? `<div class="streak-status warn">😢 ${L('Deine Serie ist gerissen. Spiel heute ein Spiel und fang neu an!', 'Your streak ended. Play a game today and start again!')}</div>`
        : `<div class="streak-status">${L('Spiel heute ein Spiel und starte deine Serie! 🔥', 'Play a game today and start your streak! 🔥')}</div>`;
  const ice = Array.from({ length: info.freezeMax }, (_, i) => `<span class="${i < info.freezes ? '' : 'off'}">🧊</span>`).join('');
  document.getElementById('streakBody').innerHTML = `
    <div class="streak-big${info.playedToday ? ' lit' : ''}">🔥</div>
    <div class="streak-num">${info.streak}</div>
    <div class="streak-label">${L(info.streak === 1 ? 'Tag Serie' : 'Tage Serie', info.streak === 1 ? 'day streak' : 'day streak')}</div>
    ${weekHtml(info)}
    ${status}
    <div class="streak-stats">
      <div><b>${info.longest}</b><span>🏆 ${L('Längste Serie', 'Longest streak')}</span></div>
      <div><b class="streak-ice">${ice}</b><span>${L('Streak-Freeze', 'Streak freeze')}</span></div>
    </div>
    <p class="streak-help">🧊 ${L(`Alle ${info.freezeEvery} Tage am Stück bekommst du einen Streak-Freeze (höchstens ${info.freezeMax}). Vergisst du einen Tag, rettet er automatisch deine Serie!`,
                                   `Every ${info.freezeEvery} days in a row you earn a streak freeze (max ${info.freezeMax}). Miss a day and it saves your streak automatically!`)}</p>`;
  o.classList.add('open');
};

// 🎉 Feier beim ersten Spiel des Tages
window.zzOnStreakDay = ({ streak, usedFreeze, gotFreeze }) => {
  renderStreak();
  const info = window.zzStreakInfo?.(); if(!info) return;
  let pop = document.getElementById('streakPop');
  if(!pop){ pop = document.createElement('div'); pop.id = 'streakPop'; document.body.appendChild(pop); pop.addEventListener('click', () => pop.classList.remove('show')); }
  const extra = [
    usedFreeze ? `🧊 ${L(`${usedFreeze === 1 ? 'Ein Freeze hat' : usedFreeze + ' Freezes haben'} deine Serie gerettet!`, `${usedFreeze === 1 ? 'A freeze' : usedFreeze + ' freezes'} saved your streak!`)}` : '',
    gotFreeze ? `🎁 ${L('Neuer Streak-Freeze verdient!', 'You earned a streak freeze!')}` : '',
  ].filter(Boolean).map(t => `<div class="streak-pop-extra">${t}</div>`).join('');
  pop.innerHTML = `<div class="streak-pop-card">
      <div class="streak-pop-flame">🔥</div>
      <div class="streak-pop-num">${streak}</div>
      <div class="streak-pop-label">${streak === 1 ? L('Deine Serie startet!', 'Your streak begins!') : L(`${streak} Tage Serie!`, `${streak} day streak!`)}</div>
      ${weekHtml(info)}${extra}
    </div>`;
  pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
  clearTimeout(pop._t); pop._t = setTimeout(() => pop.classList.remove('show'), 3200);
};

renderStreak();
setInterval(renderStreak, 60000);   // um Mitternacht wird die Flamme wieder grau
window.addEventListener('zz:lang-changed', renderStreak);
