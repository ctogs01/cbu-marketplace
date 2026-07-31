import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { state } from "./state.js";
import { wireCloseButtons } from "./ui-helpers.js";
import { populateCategorySelect, renderChips, startPublicFeed, initSearchAndFilters } from "./products.js";
import { updateAuthUI, initAuthUI } from "./auth.js";
import { startMyFeed, stopMyFeed, initDashboardUI } from "./dashboard.js";
import { initSellForm } from "./sellform.js";
import { initInstallBanner } from "./install-prompt.js";
import { initDiscountForm } from "./discount.js";
import { initBumpButton } from "./bump.js";

// Lets the site be installed as an app (Add to Home Screen) and makes
// repeat loads instant by caching the shell. Never touches Firestore
// or live data — see sw.js for exactly what it does and doesn't cache.
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('/sw.js').catch(()=>{
      // If this fails (e.g. unsupported browser), the site still works
      // normally — it just won't be installable as an app.
    });
  });
}

wireCloseButtons();
populateCategorySelect();
renderChips();
initSearchAndFilters();
initAuthUI();
initDashboardUI();
initSellForm();
initInstallBanner();
initDiscountForm();
initBumpButton();
startPublicFeed();

onAuthStateChanged(auth, (fbUser)=>{
  if(fbUser){
    // Mark the user as logged in immediately — don't wait on a second
    // network call before the app considers them authenticated. This
    // closes the gap where a quick tap on "+ Sell" right after logging
    // in could still see state.user as null and bounce them back out.
    state.user = { uid: fbUser.uid, name: fbUser.displayName || 'Seller', phone: '', avatar: '' };
    startMyFeed(fbUser.uid);
    updateAuthUI();

    // Fetch their saved phone number (private, from 'users') and avatar
    // (public, from 'profiles') in the background, without blocking above.
    getDoc(doc(db, 'users', fbUser.uid)).then(uDoc=>{
      if(state.user && state.user.uid === fbUser.uid){
        state.user.phone = uDoc.exists() ? (uDoc.data().phone || '') : '';
      }
    }).catch(()=>{});
    getDoc(doc(db, 'profiles', fbUser.uid)).then(pDoc=>{
      if(state.user && state.user.uid === fbUser.uid){
        state.user.avatar = pDoc.exists() ? (pDoc.data().avatar || '') : '';
      }
    }).catch(()=>{});
  } else {
    state.user = null;
    stopMyFeed();
    updateAuthUI();
  }
});
