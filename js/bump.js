import {
  doc, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state } from "./state.js";
import { toast, effectiveTimestamp } from "./ui-helpers.js";

const BUMP_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function isBumpEligible(p){
  return (Date.now() - effectiveTimestamp(p)) >= BUMP_COOLDOWN_MS;
}

// One button bumps everything eligible at once, instead of the seller
// having to do it listing by listing. Anything posted or last bumped
// less than 24 hours ago is simply left alone — no error, no fuss.
export function initBumpButton(){
  const btn = document.getElementById('bumpBtn');
  if(!btn) return;

  btn.addEventListener('click', async ()=>{
    const eligible = state.myProducts.filter(p => !p.sold && isBumpEligible(p));

    if(eligible.length === 0){
      toast('Nothing to bump yet — listings need 24 hours since they were posted or last bumped.');
      return;
    }

    btn.disabled = true; btn.textContent = 'Bumping…';
    try{
      const batch = writeBatch(db);
      eligible.forEach(p=>{
        batch.update(doc(db, 'products', p.id), { lastBumpedAt: serverTimestamp() });
      });
      await batch.commit();
      toast(`${eligible.length} listing${eligible.length > 1 ? 's' : ''} bumped to top`);
    }catch(e){
      toast('Could not bump listings — try again');
    }
    btn.disabled = false; btn.textContent = '⬆ Bump my listings';
  });
}
