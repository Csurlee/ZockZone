// 🎚️ SCHWIERIGKEIT – 🟢 Einfach · 🟡 Mittel · 🔴 Schwer
// So benutzt du es in einem Spiel:
//   import { D } from '../diff.js';
//   const LEBEN = D(5, 3, 1);   // Einfach = 5 Leben, Mittel = 3, Schwer = 1
// Die ZockZone lädt das Spiel bei jedem Stufen-Wechsel neu, deshalb gilt der Wert sofort.
const KEY = 'zz_diff';
export function getDiff(){
  try { const d = localStorage.getItem(KEY); return d === 'easy' || d === 'hard' ? d : 'normal'; } catch { return 'normal'; }
}
export function setDiff(d){ try { localStorage.setItem(KEY, d); } catch {} }
export const D = (easy, normal, hard) => { const d = getDiff(); return d === 'easy' ? easy : d === 'hard' ? hard : normal; };
