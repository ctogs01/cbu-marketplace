import {
  collection, doc, getDoc, query, where, onSnapshot,
  updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state, CATEGORIES } from "./state.js";
import { toast, openOverlay, closeOverlay, escapeHtml, byNewest, safeImageSrc } from "./ui-helpers.js";
import { isDiscountActive, formatTimeRemaining } from "./discount.js";

// Avatars are looked up live (not frozen onto each listing) so that
// changing your profile picture updates instantly everywhere, including
// on listings posted before the change. Cached per seller so a seller
// with many listings only triggers one lookup, not one per card.
const avatarCache = new Map(); // uid -> avatar string ('' if none)

function getCachedAvatar(uid){
  return avatarCache.has(uid) ? avatarCache.get(uid) : undefined;
}

async function fetchAvatar(uid){
  if(avatarCache.has(uid)) return avatarCache.get(uid);
  try{
    const snap = await getDoc(doc(db, 'profiles', uid));
    const avatar = snap.exists() ? (snap.data().avatar || '') : '';
    avatarCache.set(uid, avatar);
    return avatar;
  }catch(e){
    avatarCache.set(uid, '');
    return '';
  }
}

// After the grid/detail markup is in the DOM, fill in avatar slots:
// instantly for sellers already cached, and fetched-then-filled for
// sellers seen for the first time — without re-rendering everything.
function fillAvatarSlots(root){
  const slots = root.querySelectorAll('[data-avatar-uid]');
  const uidsToFetch = new Set();
  slots.forEach(slot=>{
    const uid = slot.dataset.avatarUid;
    const cached = getCachedAvatar(uid);
    if(cached !== undefined){
      applyAvatar(slot, cached);
    } else {
      uidsToFetch.add(uid);
    }
  });
  uidsToFetch.forEach(uid=>{
    fetchAvatar(uid).then(avatar=>{
      root.querySelectorAll(`[data-avatar-uid="${uid}"]`).forEach(slot=>applyAvatar(slot, avatar));
    });
  });
}

function applyAvatar(slot, avatar){
  const safe = safeImageSrc(avatar);
  if(safe){
    const cls = slot.dataset.avatarClass;
    slot.outerHTML = `<img class="${cls}" src="${safe}" alt="" data-avatar-uid="${slot.dataset.avatarUid}">`;
  }
}

export function populateCategorySelect(){
  document.getElementById('pCategory').innerHTML =
    `<option value="" disabled selected>Select category</option>` +
    CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
}

export function renderChips(){
  const chips = document.getElementById('chips');
  chips.innerHTML = ['All', ...CATEGORIES].map(c=>{
    const active = (c === 'All' && !state.activeCategory) || c === state.activeCategory;
    return `<button class="chip ${active ? 'active' : ''}" data-cat="${c}">${c}</button>`;
  }).join('');
  chips.querySelectorAll('.chip').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.activeCategory = btn.dataset.cat === 'All' ? null : btn.dataset.cat;
      renderChips();
      renderGrid();
    });
  });
}

// Live public feed — the query itself only ever asks Firestore for
// non-sold listings, so sold items are never sent to other visitors.
export function startPublicFeed(){
  const publicQuery = query(collection(db, 'products'), where('sold', '==', false));

  // Campus connections can be genuinely slow, not just broken — so we
  // give it a full minute before saying anything's wrong, and the
  // spinner keeps spinning the whole time either way so it never looks
  // like the page has frozen.
  const timeoutId = setTimeout(()=>{
    if(state.loading){
      document.getElementById('grid').innerHTML = `
        <div class="empty loading-slow">
          <div class="spinner"></div>
          <h3>This is taking longer than expected</h3>
          <p>Your connection to the site may be slow. Still trying — you can also refresh, or switch networks (e.g. wifi to mobile data) if it keeps happening.</p>
        </div>`;
    }
  }, 60000);

  onSnapshot(publicQuery, (snap)=>{
    clearTimeout(timeoutId);
    state.products = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest);
    state.loading = false;
    renderGrid();
  }, (err)=>{
    clearTimeout(timeoutId);
    console.error(err);
    state.loading = false;
    document.getElementById('grid').innerHTML =
      '<div class="empty"><h3>Could not load listings</h3><p>Check your connection and refresh.</p></div>';
  });
}

function getFiltered(){
  return state.products.filter(p=>{
    if(state.activeCategory && p.category !== state.activeCategory) return false;
    if(state.search){
      const q = state.search.toLowerCase();
      if(!p.name.toLowerCase().includes(q) && !(p.description||'').toLowerCase().includes(q)) return false;
    }
    if(state.minPrice != null && p.price < state.minPrice) return false;
    if(state.maxPrice != null && p.price > state.maxPrice) return false;
    return true;
  });
}

function priceTagHtml(p, includeCountdown){
  if(isDiscountActive(p)){
    const countdown = includeCountdown ? `<div class="discount-countdown">${formatTimeRemaining(p)}</div>` : '';
    return `
      <div class="price-row">
        <span class="tag tag-discount">K${p.discountPrice}</span>
        <span class="price-original">K${p.price}</span>
      </div>
      ${countdown}`;
  }
  return `<span class="tag">K${p.price}</span>`;
}

export function renderGrid(){
  const grid = document.getElementById('grid');
  if(state.loading){
    grid.innerHTML = '<div class="loading"><div class="spinner"></div>Loading listings…</div>';
    return;
  }
  const items = getFiltered();
  if(items.length === 0){
    grid.innerHTML = `<div class="empty"><h3>Nothing here yet</h3><p>${state.products.length===0 ? 'Be the first to list a product.' : 'Try a different search or filter.'}</p></div>`;
    return;
  }
  grid.innerHTML = items.map(p => `
    <button class="card" data-id="${p.id}">
      <img class="card-photo" src="${safeImageSrc(p.photo)}" alt="${escapeHtml(p.name)}">
      <div class="card-body">
        <div class="card-cat">${escapeHtml(p.category)}</div>
        <div class="card-name">${escapeHtml(p.name)}</div>
        ${priceTagHtml(p, false)}
        <div class="card-seller">
          <span data-avatar-uid="${p.sellerUid}" data-avatar-class="card-avatar"></span>
          <span>by ${escapeHtml(p.sellerName)}</span>
        </div>
      </div>
    </button>
  `).join('');
  grid.querySelectorAll('.card').forEach(card=>{
    card.addEventListener('click', ()=>openDetail(card.dataset.id));
  });
  fillAvatarSlots(grid);
}

function findProduct(id){
  return state.products.find(x => x.id === id) || state.myProducts.find(x => x.id === id);
}

export function openDetail(id){
  const p = findProduct(id);
  if(!p) return;
  const isOwner = state.user && state.user.uid === p.sellerUid;
  const waMessage = `Hi! I'm interested in your "${p.name}" listed on CBU Marketplace for K${p.price}.`;
  const waLink = p.contact ? `https://wa.me/${p.contact.replace(/\D/g,'')}?text=${encodeURIComponent(waMessage)}` : null;

  document.getElementById('detailSheet').innerHTML = `
    <button class="sheet-close" data-close="detailOverlay">✕</button>
    <img class="detail-photo" src="${safeImageSrc(p.photo)}" alt="${escapeHtml(p.name)}">
    <div class="detail-cat">${escapeHtml(p.category)}</div>
    <div class="detail-name">${escapeHtml(p.name)}</div>
    ${priceTagHtml(p, true)}
    ${p.sold ? '<span class="sold-stamp" style="position:static;display:inline-block;margin-left:8px;">SOLD</span>' : ''}
    <div class="detail-desc">${escapeHtml(p.description) || 'No description provided.'}</div>
    <div class="detail-seller">
      <div class="detail-seller-row">
        <span data-avatar-uid="${p.sellerUid}" data-avatar-class="detail-avatar"></span>
        <span>Sold by <strong>${escapeHtml(p.sellerName)}</strong></span>
      </div>
      ${p.contact && !p.sold ? `<div style="margin-top:8px;">${waLink ? `<a class="btn-secondary" style="display:block;text-align:center;text-decoration:none;" href="${waLink}" target="_blank">Message on WhatsApp</a>` : escapeHtml(p.contact)}</div>` : ''}
    </div>
    ${isOwner ? `
      <div class="owner-actions">
        <button id="editBtn">Edit</button>
        <button id="discountBtn">Discount</button>
        <button id="soldBtn">${p.sold ? 'Mark available' : 'Mark sold'}</button>
        <button class="danger" id="deleteBtn">Delete</button>
      </div>` : ''}
  `;

  fillAvatarSlots(document.getElementById('detailSheet'));

  document.querySelector('[data-close="detailOverlay"]').addEventListener('click', ()=>closeOverlay('detailOverlay'));

  if(isOwner){
    document.getElementById('editBtn').addEventListener('click', async ()=>{
      closeOverlay('detailOverlay');
      const { openSellForm } = await import('./sellform.js');
      openSellForm(p);
    });
    document.getElementById('discountBtn').addEventListener('click', async ()=>{
      closeOverlay('detailOverlay');
      const { openDiscountForm } = await import('./discount.js');
      openDiscountForm(p);
    });
    document.getElementById('soldBtn').addEventListener('click', async ()=>{
      try{
        await updateDoc(doc(db, 'products', p.id), { sold: !p.sold });
        closeOverlay('detailOverlay');
        toast(!p.sold ? 'Marked as sold — removed from public listings' : 'Marked as available again');
      }catch(e){ toast('Could not update — try again'); }
    });
    document.getElementById('deleteBtn').addEventListener('click', async ()=>{
      if(!confirm('Delete this listing? This cannot be undone.')) return;
      try{
        await deleteDoc(doc(db, 'products', p.id));
        closeOverlay('detailOverlay');
        toast('Listing deleted');
      }catch(e){ toast('Could not delete — try again'); }
    });
  }

  openOverlay('detailOverlay');
}

export function initSearchAndFilters(){
  document.getElementById('searchInput').addEventListener('input', (e)=>{
    state.search = e.target.value.trim();
    renderGrid();
  });
  document.getElementById('filterToggle').addEventListener('click', ()=>{
    document.getElementById('priceFilter').classList.toggle('open');
    document.getElementById('filterToggle').classList.toggle('active');
  });
  document.getElementById('minPrice').addEventListener('input', (e)=>{
    state.minPrice = e.target.value === '' ? null : Number(e.target.value);
    renderGrid();
  });
  document.getElementById('maxPrice').addEventListener('input', (e)=>{
    state.maxPrice = e.target.value === '' ? null : Number(e.target.value);
    renderGrid();
  });
  document.getElementById('clearPrice').addEventListener('click', ()=>{
    state.minPrice = null; state.maxPrice = null;
    document.getElementById('minPrice').value = '';
    document.getElementById('maxPrice').value = '';
    renderGrid();
  });
}
