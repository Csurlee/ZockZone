import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, mkButton, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

// Texte auf Deutsch oder Englisch (je nach Spracheinstellung der ZockZone)
const L = (de, en) => { try { return localStorage.getItem('zz_lang') === 'en' ? en : de; } catch { return de; } };

// 🃏 SOLITÄR – Sortiere alle Karten nach Farbe von Ass bis König auf die 4 Ablagen oben rechts.
// Unten legst du Karten absteigend und abwechselnd rot/schwarz aufeinander.
// ---------- 🛠️ LUKI-ECKE ----------
// 🎚️ D(einfach, mittel, schwer) – je nach gewählter Stufe
const ZIEHEN     = D(1, 1, 3);        // wie viele Karten vom Stapel aufgedeckt werden
const KARTE_B    = 48;                // Breite einer Karte (Pixel)
const KARTE_H    = 68;                // Höhe einer Karte
const RUECKSEITE = '#7C3AED';         // Farbe der Kartenrückseite
// ------------------------------------
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];
const RANKS_EN = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const red = c => c.s === 1 || c.s === 2;

export function build(){
  const scoreEl = hud([L('Züge', 'Moves'),'soMoves'], [L('Abgelegt', 'Done'),'soDone'], [L('Zeit', 'Time'),'soTime']);
  const wrap = document.createElement('div'); wrap.className = 'canvas-wrap';
  wrap.style.cssText = `position:relative; width:${KARTE_B * 7 + 6 * 6 + 16}px; max-width:100%; min-height:440px; background:#14532D; border-radius:14px; padding:8px; box-sizing:border-box; user-select:none;`;
  const top = document.createElement('div'); top.style.cssText = 'display:flex; gap:6px; margin-bottom:12px;';
  const bottom = document.createElement('div'); bottom.style.cssText = 'display:flex; gap:6px; align-items:flex-start;';
  wrap.append(top, bottom);
  const autoBtn = mkButton(L('⚡ Automatisch ablegen', '⚡ Auto-finish'));
  autoBtn.style.marginTop = '8px';
  playerBody.append(scoreEl, wrap, autoBtn, mkHint(L('Klick eine Karte an und dann den Platz, wo sie hin soll. Klickst du dieselbe Karte zweimal, wandert sie nach oben rechts. Klick auf den Stapel deckt neue Karten auf.', 'Click a card, then click where it should go. Click the same card twice to send it to the top right. Click the pile to turn over new cards.')));
  const over = overMsg(wrap, '', start);
  let stock, waste, found, tab, sel, moves, secs, timer, done, auto;

  function start(){
    clearInterval(timer); clearInterval(auto);
    const deck = [];
    for(let s = 0; s < 4; s++) for(let r = 1; r <= 13; r++) deck.push({ s, r, up: false });
    deck.sort(() => Math.random() - 0.5);
    tab = [];
    for(let i = 0; i < 7; i++){ tab.push(deck.splice(0, i + 1)); tab[i][i].up = true; }
    stock = deck; waste = []; found = [[], [], [], []]; sel = null; moves = 0; secs = 0; done = false;
    over.classList.remove('show');
    timer = setInterval(() => { if(!done){ secs++; hudUpd(); } }, 1000);
    render();
  }
  const canFound = (c, f) => f.length ? (f[f.length - 1].s === c.s && f[f.length - 1].r === c.r - 1) : c.r === 1;
  const canTab = (c, t) => t.length ? (t[t.length - 1].up && red(t[t.length - 1]) !== red(c) && t[t.length - 1].r === c.r + 1) : c.r === 13;

  // Karten, die gerade ausgewählt sind (bei der unteren Reihe auch alle darüber liegenden)
  function picked(){
    if(!sel) return [];
    if(sel.from === 'waste') return waste.length ? [waste[waste.length - 1]] : [];
    if(sel.from === 'found') return found[sel.i].length ? [found[sel.i][found[sel.i].length - 1]] : [];
    return tab[sel.i].slice(sel.k);
  }
  function removePicked(){
    if(sel.from === 'waste') waste.pop();
    else if(sel.from === 'found') found[sel.i].pop();
    else { tab[sel.i].splice(sel.k); const t = tab[sel.i]; if(t.length && !t[t.length - 1].up) t[t.length - 1].up = true; }
  }
  function tryMove(to, i){
    const cards = picked();
    if(!cards.length) return false;
    if(to === 'found'){
      if(cards.length !== 1 || !canFound(cards[0], found[i])) return false;
      removePicked(); found[i].push(cards[0]);
    } else {
      if(sel.from === 'tab' && sel.i === i) return false;
      if(!canTab(cards[0], tab[i])) return false;
      removePicked(); tab[i].push(...cards);
    }
    moves++; sel = null; sfx.place?.(); check(); return true;
  }
  function toFoundation(){
    const cards = picked();
    if(cards.length !== 1) return false;
    for(let i = 0; i < 4; i++) if(canFound(cards[0], found[i])) return tryMove('found', i);
    return false;
  }
  function clickStock(){
    if(done) return;
    sel = null;
    if(stock.length){ for(let n = 0; n < ZIEHEN && stock.length; n++){ const c = stock.pop(); c.up = true; waste.push(c); } sfx.cardFlip?.(); }
    else { stock = waste.reverse().map(c => ({ ...c, up: false })); waste = []; }
    moves++; render();
  }
  function clickCard(from, i, k){
    if(done) return;
    if(sel && sel.from === from && sel.i === i && sel.k === k){
      if(!toFoundation()) sel = null;   // zweimal klicken = nach oben ablegen
      render(); return;
    }
    if(sel && from !== 'waste'){
      const ok = tryMove(from, i);
      if(ok){ render(); return; }
    }
    if(from === 'tab'){ const c = tab[i][k]; if(!c || !c.up) { sel = null; render(); return; } }
    if(from === 'waste' && !waste.length){ sel = null; render(); return; }
    if(from === 'found' && !found[i].length){ sel = null; render(); return; }
    sel = { from, i, k };
    render();
  }
  function clickEmpty(to, i){
    if(done) return;
    if(sel) tryMove(to, i);
    render();
  }
  function check(){
    if(found.every(f => f.length === 13)){
      done = true; clearInterval(timer); clearInterval(auto);
      sfx.win();
      over.querySelector('div').textContent = L(`Geschafft! 🎉 ${moves} Züge in ${secs} s`, `You did it! 🎉 ${moves} moves in ${secs} s`);
      setTimeout(() => over.classList.add('show'), 400);
    }
  }
  function autoFinish(){
    clearInterval(auto);
    auto = setInterval(() => {
      if(done){ clearInterval(auto); return; }
      for(let i = 0; i < 7; i++){
        const t = tab[i]; if(!t.length) continue;
        sel = { from: 'tab', i, k: t.length - 1 };
        if(toFoundation()){ render(); return; }
      }
      sel = { from: 'waste', i: 0, k: 0 };
      if(waste.length && toFoundation()){ render(); return; }
      sel = null; clearInterval(auto); render();
    }, 120);
  }
  function hudUpd(){
    document.getElementById('soMoves').textContent = moves;
    document.getElementById('soDone').textContent = found.reduce((a, f) => a + f.length, 0) + '/52';
    document.getElementById('soTime').textContent = secs + ' s';
  }
  function cardEl(c, isSel){
    const d = document.createElement('div');
    d.style.cssText = `width:${KARTE_B}px; height:${KARTE_H}px; border-radius:6px; box-sizing:border-box; flex-shrink:0; cursor:pointer; font-family:Fredoka; font-weight:700;`;
    if(!c){ d.style.border = '2px dashed rgba(255,255,255,0.35)'; return d; }
    if(!c.up){ d.style.background = `repeating-linear-gradient(45deg, ${RUECKSEITE}, ${RUECKSEITE} 4px, #5B21B6 4px, #5B21B6 8px)`; d.style.border = '2px solid #fff'; return d; }
    const rank = L(RANKS[c.r], RANKS_EN[c.r]);
    d.style.background = '#fff';
    d.style.border = isSel ? '3px solid #FACC15' : '1px solid #94A3B8';
    d.style.boxShadow = isSel ? '0 0 10px #FACC15' : '';
    d.style.color = red(c) ? '#DC2626' : '#111827';
    d.style.padding = '2px 4px'; d.style.position = 'relative';
    d.innerHTML = `<div style="font-size:14px; line-height:1;">${rank}${SUITS[c.s]}</div><div style="position:absolute; bottom:4px; right:6px; font-size:22px;">${SUITS[c.s]}</div>`;
    return d;
  }
  function render(){
    hudUpd();
    top.innerHTML = '';
    const st = cardEl(stock.length ? { up: false } : null);
    if(!stock.length){ st.textContent = '↻'; st.style.cssText += 'color:#fff; display:flex; align-items:center; justify-content:center; font-size:24px;'; }
    st.onclick = clickStock; top.appendChild(st);
    const w = waste.length ? cardEl(waste[waste.length - 1], sel && sel.from === 'waste') : cardEl(null);
    w.onclick = () => clickCard('waste', 0, 0);
    top.appendChild(w);
    const gap = document.createElement('div'); gap.style.width = KARTE_B + 'px'; gap.style.flexShrink = '0'; top.appendChild(gap);
    found.forEach((f, i) => {
      const e = f.length ? cardEl(f[f.length - 1], sel && sel.from === 'found' && sel.i === i) : cardEl(null);
      if(!f.length){ e.textContent = SUITS[i]; e.style.cssText += 'color:rgba(255,255,255,0.35); display:flex; align-items:center; justify-content:center; font-size:26px;'; e.onclick = () => clickEmpty('found', i); }
      else e.onclick = () => clickCard('found', i, 0);
      top.appendChild(e);
    });
    bottom.innerHTML = '';
    tab.forEach((t, i) => {
      const col = document.createElement('div');
      col.style.cssText = `position:relative; width:${KARTE_B}px; flex-shrink:0; min-height:${KARTE_H}px;`;
      if(!t.length){ const e = cardEl(null); e.onclick = ev => { ev?.stopPropagation?.(); clickEmpty('tab', i); }; col.appendChild(e); }
      let y = 0;
      t.forEach((c, k) => {
        const e = cardEl(c, sel && sel.from === 'tab' && sel.i === i && k >= sel.k);
        e.style.position = 'absolute'; e.style.top = y + 'px';
        e.onclick = ev => { ev?.stopPropagation?.(); clickCard('tab', i, k); };
        col.appendChild(e);
        y += c.up ? 20 : 8;
      });
      col.style.height = (y + KARTE_H) + 'px';
      col.onclick = () => { if(t.length) clickCard('tab', i, t.length - 1); };
      bottom.appendChild(col);
    });
  }
  autoBtn.onclick = autoFinish;
  window.__restartCurrent = start;
  start();
  return () => { clearInterval(timer); clearInterval(auto); };
}
