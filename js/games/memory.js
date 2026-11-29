import { sfx } from '../sfx.js';
import { hud, overMsg, mkHint, playerBody } from '../core.js';
import { D } from '../diff.js';   // 🎚️ D(einfach, mittel, schwer)

export function build(){
  const scoreEl = hud(['Züge','memMoves'], ['Paare','memPairs']);
  const wrap = document.createElement('div'); wrap.className='canvas-wrap';
  const gridDiv = document.createElement('div');
  gridDiv.style.cssText = 'display:grid; grid-template-columns:repeat(4,80px); grid-gap:10px;';
  wrap.appendChild(gridDiv);
  playerBody.append(scoreEl, wrap, mkHint('Finde alle Paare mit möglichst wenigen Zügen.'));
  const over = overMsg(wrap, 'Geschafft!', start);
  const icons = ['🍎','🍋','🍇','🍓','🍒','🍑','🥝','🍉','🍍','🥥'].slice(0, D(6, 8, 10));   // So viele Paare
  let cards, flipped, matched, moves;

  function start(){
    cards = [...icons, ...icons].sort(()=>Math.random()-0.5);
    flipped=[]; matched=[]; moves=0;
    document.getElementById('memMoves').textContent=0;
    document.getElementById('memPairs').textContent='0/'+icons.length;
    over.classList.remove('show');
    render();
  }
  function render(){
    gridDiv.innerHTML='';
    cards.forEach((icon,i)=>{
      const isUp = flipped.includes(i) || matched.includes(i);
      const cell=document.createElement('div');
      cell.style.cssText=`width:80px;height:80px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:32px;cursor:pointer;background:${isUp?'#7C3AED':'#241D3B'};transition:.15s;border:1px solid rgba(255,255,255,0.08);`;
      cell.textContent = isUp ? icon : '❔';
      cell.onclick = ()=>flip(i);
      gridDiv.appendChild(cell);
    });
  }
  function flip(i){
    if(flipped.length===2 || flipped.includes(i) || matched.includes(i)) return;
    sfx.cardFlip(); flipped.push(i); render();
    if(flipped.length===2){
      moves++; document.getElementById('memMoves').textContent=moves;
      const [a,b] = flipped;
      if(cards[a]===cards[b]){
        sfx.match(); matched.push(a,b); flipped=[];
        document.getElementById('memPairs').textContent = (matched.length/2)+'/'+icons.length;
        render();
        if(matched.length===cards.length){ sfx.win(); over.classList.add('show'); }
      } else {
        sfx.blip(); setTimeout(()=>{ flipped=[]; render(); }, 700);
      }
    }
  }
  window.__restartCurrent = start;
  start();
  return ()=>{};
}
