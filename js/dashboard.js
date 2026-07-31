import {
  collection, doc, query, where, onSnapshot,
  updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state } from "./state.js";
import { toast, closeOverlay, escapeHtml, byNewest, safeImageSrc } from "./ui-helpers.js";
import { openDetail } from "./products.js";
import { isDiscountActive, formatTimeRemaining } from "./discount.js";

let unsubMine = null;

// Owner-only feed: every listing this user has ever posted, active or sold.
// Only readable by them — see Firestore rules.
export function startMyFeed(uid){
  if(unsubMine){ unsubMine(); unsubMine = null; }
  const mineQuery = query(collection(db, 'products'), where('sellerUid', '==', uid));
  unsubMine = onSnapshot(mineQuery, (snap)=>{
    state.myProducts = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest);
    if(document.getElementById('dashOverlay').classList.contains('open')) renderDashboard();
  });
}

export function stopMyFeed(){
  if(unsubMine){ unsubMine(); unsubMine = null; }
  state.myProducts = [];
}

function dashItemHtml(p, sold){
  const priceLine = isDiscountActive(p)
    ? `K${p.discountPrice} <span style="text-decoration:line-through;color:var(--ink-soft);">K${p.price}</span> · ${escapeHtml(p.category)}`
    : `K${p.price} · ${escapeHtml(p.category)}`;
  const discountLine = isDiscountActive(p)
    ? `<div class="discount-countdown">${formatTimeRemaining(p)}</div>`
    : '';
  return `
    <div class="dash-item">
      <div class="dash-item-top">
        <img src="${safeImageSrc(p.photo)}" alt="">
        <div class="dash-item-body">
          <div class="n">${escapeHtml(p.name)}</div>
          <div class="p">${priceLine}</div>
          ${discountLine}
        </div>
      </div>
      <div class="dash-item-actions">
        <button data-view="${p.id}">View</button>
        <button data-edit="${p.id}">Edit</button>
        <button data-discount="${p.id}">Discount</button>
        <button data-toggle="${p.id}">${sold ? 'Relist' : 'Sold'}</button>
        <button data-delete="${p.id}">Delete</button>
      </div>
    </div>`;
}

export function renderDashboard(){
  const avatarImg = document.getElementById('dashAvatarImg');
  const avatarPlaceholder = document.getElementById('dashAvatarPlaceholder');
  if(state.user?.avatar){
    avatarImg.src = state.user.avatar;
    avatarImg.style.display = 'block';
    avatarPlaceholder.style.display = 'none';
  } else {
    avatarImg.style.display = 'none';
    avatarPlaceholder.style.display = 'flex';
  }

  document.getElementById('dashPhoneText').textContent = state.user?.phone
    ? `WhatsApp: ${state.user.phone}`
    : 'No WhatsApp number saved';

  const active = state.myProducts.filter(p => !p.sold);
  const sold = state.myProducts.filter(p => p.sold);

  const activeList = document.getElementById('dashActiveList');
  const soldList = document.getElementById('dashSoldList');

  activeList.innerHTML = active.length
    ? active.map(p => dashItemHtml(p, false)).join('')
    : '<div class="empty" style="padding:20px 0;"><p>No active listings. Tap "+ Add" to post one.</p></div>';

  soldList.innerHTML = sold.length
    ? sold.map(p => dashItemHtml(p, true)).join('')
    : '<div class="empty" style="padding:20px 0;"><p>Nothing marked sold yet.</p></div>';

  document.querySelectorAll('#dashOverlay [data-view]').forEach(b=>b.addEventListener('click', ()=>{
    closeOverlay('dashOverlay'); openDetail(b.dataset.view);
  }));
  document.querySelectorAll('#dashOverlay [data-edit]').forEach(b=>b.addEventListener('click', async ()=>{
    const p = state.myProducts.find(x => x.id === b.dataset.edit);
    closeOverlay('dashOverlay');
    const { openSellForm } = await import('./sellform.js');
    openSellForm(p);
  }));
  document.querySelectorAll('#dashOverlay [data-discount]').forEach(b=>b.addEventListener('click', async ()=>{
    const p = state.myProducts.find(x => x.id === b.dataset.discount);
    closeOverlay('dashOverlay');
    const { openDiscountForm } = await import('./discount.js');
    openDiscountForm(p);
  }));
  document.querySelectorAll('#dashOverlay [data-toggle]').forEach(b=>b.addEventListener('click', async ()=>{
    const p = state.myProducts.find(x => x.id === b.dataset.toggle);
    try{
      await updateDoc(doc(db, 'products', p.id), { sold: !p.sold });
      toast(!p.sold ? 'Marked as sold' : 'Relisted as available');
    }catch(e){ toast('Could not update — try again'); }
  }));
  document.querySelectorAll('#dashOverlay [data-delete]').forEach(b=>b.addEventListener('click', async ()=>{
    if(!confirm('Delete this listing? This cannot be undone.')) return;
    try{
      await deleteDoc(doc(db, 'products', b.dataset.delete));
      toast('Listing deleted');
    }catch(e){ toast('Could not delete — try again'); }
  }));
}

export function initDashboardUI(){
  document.getElementById('dashAddBtn').addEventListener('click', async ()=>{
    closeOverlay('dashOverlay');
    const { openSellForm } = await import('./sellform.js');
    openSellForm(null);
  });
}
