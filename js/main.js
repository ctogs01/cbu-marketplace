import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { state } from "./state.js";
import { wireCloseButtons } from "./ui-helpers.js";
import { populateCategorySelect, renderChips, startPublicFeed, initSearchAndFilters } from "./products.js";
import { updateAuthUI, initAuthUI } from "./auth.js";
import { startMyFeed, stopMyFeed, initDashboardUI } from "./dashboard.js";
import { initSellForm } from "./sellform.js";

wireCloseButtons();
populateCategorySelect();
renderChips();
initSearchAndFilters();
initAuthUI();
initDashboardUI();
initSellForm();
startPublicFeed();

onAuthStateChanged(auth, async (fbUser)=>{
  if(fbUser){
    let phone = '';
    try{
      const uDoc = await getDoc(doc(db, 'users', fbUser.uid));
      if(uDoc.exists()) phone = uDoc.data().phone || '';
    }catch(e){}
    state.user = { uid: fbUser.uid, name: fbUser.displayName || 'Seller', phone };
    startMyFeed(fbUser.uid);
  } else {
    state.user = null;
    stopMyFeed();
  }
  updateAuthUI();
});
