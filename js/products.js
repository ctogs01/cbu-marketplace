import {
  collection, doc, getDoc, query, where, orderBy, limit, onSnapshot,
  updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state, CATEGORIES } from "./state.js";
import { toast, openOverlay, closeOverlay, escapeHtml, safeImageSrc } from "./ui-helpers.js";
import { isDiscountActive, formatTimeRemaining } from "./discount.js";

// Normal browsing loads a small page at a time (fast, and stays fast
// no matter how many listings exist). While actively searching or
// filtering, we widen the pool substantially so search can still find
// things beyond just the first page — Firestore has no full-text
// search, so this stays a client-side filter over a larger server-side
// pool rather than a true server-side search.
const PAGE_SIZE = 16;
const FILTER_POOL_SIZE = 300;

let currentLimit = PAGE_SIZE;
let unsubFeed = null;
let hasMore = true;
let loadingMore = false;
let filterDebounceTimer = null;

function isFiltering(){
  return !!(state.search || state.activeCategory || state.minPrice != null || state.maxPrice != null);
}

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
      subscribeFeed();
    });
  });
}

// Live feed — server-side ordered and limited, so it stays fast no
// matter how many listings exist. The query itself only ever asks for
// non-sold listings, so sold items are never sent to other visitors.
function subscribeFeed(){
  if(unsubFeed) unsubFeed();

  const effectiveLimit = isFiltering() ? FILTER_POOL_SIZE : currentLimit;
  const publicQuery = query(
    collection(db, 'products'),
    where('sold', '==', false),
    orderBy('createdAt', 'desc'),
    limit(effectiveLimit)
  );

  // Only escalate to the "taking longer than expected" message when
  // there's genuinely nothing on screen yet — ordinary refetches
  // (typing a search, scrolling for more) shouldn't ever blank out
  // what's already showing.
  let timeoutId = null;
  if(state.products.length === 0){
    timeoutId = setTimeout(()=>{
      if(state.loading){
        document.getElementById('grid').innerHTML = `
          <div class="empty loading-slow">
            <div class="spinner"></div>
            <h3>This is taking longer than expected</h3>
            <p>Your connection to the site may be slow. Still trying — you can also refresh, or switch networks (e.g. wifi to mobile data) if it keeps happening.</p>
          </div>`;
      }
    }, 60000);
  }

  unsubFeed = onSnapshot(publicQuery, (snap)=>{
    if(timeoutId) clearTimeout(timeoutId);
    state.products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    hasMore = snap.docs.length === effectiveLimit; // got a full page — there might be more
    state.loading = false;
    loadingMore = false;
    renderGrid();
  }, (err)=>{
    if(timeoutId) clearTimeout(timeoutId);
    console.error(err);
    state.loading = false;
    loadingMore = false;
    if(state.products.length === 0){
      document.getElementById('grid').innerHTML =
        '<div class="empty"><h3>Could not load listings</h3><p>Check your connection and refresh.</p></div>';
    } else {
      toast('Could not refresh listings — showing what was already loaded');
    }
  });
}

// Automatically loads the next page when the sentinel near the bottom
// of the grid scrolls into view. Disabled while actively filtering,
// since filtering already fetches a much larger pool up front.
function setupInfiniteScroll(){
  const sentinel = document.getElementById('scrollSentinel');
  if(!sentinel) return;
  const observer = new IntersectionObserver((entries)=>{
    if(entries[0].isIntersecting && hasMore && !loadingMore && !state.loading && !isFiltering()){
      loadingMore = true;
      currentLimit += PAGE_SIZE;
      renderGrid(); // shows the inline "loading more" row immediately
      subscribeFeed();
    }
  }, { rootMargin: '400px' }); // start loading a bit before the user actually hits bottom
  observer.observe(sentinel);
}

export function startPublicFeed(){
  subscribeFeed();
  setupInfiniteScroll();
}

// Search/category/price changes need a fresh server query (since
// filtering switches the fetch between a small page and a much larger
// pool) — debounced for typing so it doesn't refetch on every
// keystroke, immediate for deliberate actions like tapping a category.
function refetchDebounced(){
  clearTimeout(filterDebounceTimer);
  filterDebounceTimer = setTimeout(subscribeFeed, 350);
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
  const loadMoreRow = loadingMore
    ? '<div class="loading-more"><div class="spinner"></div>Loading more…</div>'
    : '';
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
  `).join('') + loadMoreRow;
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
    renderGrid(); // instant re-filter of what's already loaded, while the wider pool fetches in the background
    refetchDebounced();
  });
  document.getElementById('filterToggle').addEventListener('click', ()=>{
    document.getElementById('priceFilter').classList.toggle('open');
    document.getElementById('filterToggle').classList.toggle('active');
  });
  document.getElementById('minPrice').addEventListener('input', (e)=>{
    state.minPrice = e.target.value === '' ? null : Number(e.target.value);
    renderGrid();
    refetchDebounced();
  });
  document.getElementById('maxPrice').addEventListener('input', (e)=>{
    state.maxPrice = e.target.value === '' ? null : Number(e.target.value);
    renderGrid();
    refetchDebounced();
  });
  document.getElementById('clearPrice').addEventListener('click', ()=>{
    state.minPrice = null; state.maxPrice = null;
    document.getElementById('minPrice').value = '';
    document.getElementById('maxPrice').value = '';
    renderGrid();
    subscribeFeed();
  });
}
