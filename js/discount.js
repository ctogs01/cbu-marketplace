import {
  doc, updateDoc, deleteField, Timestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { toast, openOverlay, closeOverlay } from "./ui-helpers.js";

export const DISCOUNT_DURATIONS = [
  { label: '24 hours', ms: 24 * 60 * 60 * 1000 },
  { label: '3 days',   ms: 3  * 24 * 60 * 60 * 1000 },
  { label: '7 days',   ms: 7  * 24 * 60 * 60 * 1000 },
  { label: '14 days',  ms: 14 * 24 * 60 * 60 * 1000 },
  { label: '30 days',  ms: 30 * 24 * 60 * 60 * 1000 },
];

let currentProduct = null;

// A discount only counts as "active" if it has a price AND hasn't
// passed its end time yet — nothing needs to clean up expired ones,
// they just silently stop displaying as a discount.
export function isDiscountActive(p){
  return !!(p.discountPrice && p.discountEndsAt && p.discountEndsAt.toMillis && p.discountEndsAt.toMillis() > Date.now());
}

export function formatTimeRemaining(p){
  if(!isDiscountActive(p)) return null;
  const msLeft = p.discountEndsAt.toMillis() - Date.now();
  const days = Math.floor(msLeft / 86400000);
  if(days >= 1) return `${days} day${days > 1 ? 's' : ''} left`;
  const hours = Math.floor(msLeft / 3600000);
  if(hours >= 1) return `${hours} hour${hours > 1 ? 's' : ''} left`;
  const mins = Math.max(1, Math.floor(msLeft / 60000));
  return `${mins} min left`;
}

function populateDurationSelect(){
  document.getElementById('discountDuration').innerHTML =
    DISCOUNT_DURATIONS.map((d, i) => `<option value="${i}">${d.label}</option>`).join('');
}

export function openDiscountForm(product){
  currentProduct = product;
  document.getElementById('discountError').style.display = 'none';
  document.getElementById('discountOriginalPrice').textContent = `Original price: K${product.price}`;
  document.getElementById('discountPriceInput').value = isDiscountActive(product) ? product.discountPrice : '';
  document.getElementById('discountDuration').value = 0;
  document.getElementById('discountRemoveBtn').style.display = isDiscountActive(product) ? 'block' : 'none';
  document.getElementById('discountStatus').textContent = isDiscountActive(product)
    ? `Currently discounted to K${product.discountPrice} — ${formatTimeRemaining(product)}`
    : '';
  openOverlay('discountOverlay');
}

export function initDiscountForm(){
  populateDurationSelect();

  document.getElementById('discountSubmit').addEventListener('click', async ()=>{
    const errEl = document.getElementById('discountError');
    errEl.style.display = 'none';
    const price = Number(document.getElementById('discountPriceInput').value);
    const durationIdx = Number(document.getElementById('discountDuration').value);

    if(!price || price <= 0){
      errEl.textContent = 'Enter a valid discount price.';
      errEl.style.display = 'block';
      return;
    }
    if(price >= currentProduct.price){
      errEl.textContent = `Discount price must be lower than the original price (K${currentProduct.price}).`;
      errEl.style.display = 'block';
      return;
    }

    const durationMs = DISCOUNT_DURATIONS[durationIdx].ms;
    const endsAt = Timestamp.fromMillis(Date.now() + durationMs);

    const btn = document.getElementById('discountSubmit');
    btn.disabled = true; btn.textContent = 'Saving…';
    try{
      await updateDoc(doc(db, 'products', currentProduct.id), {
        discountPrice: price,
        discountEndsAt: endsAt
      });
      closeOverlay('discountOverlay');
      toast('Discount added');
    }catch(e){
      errEl.textContent = 'Could not save — try again.';
      errEl.style.display = 'block';
    }
    btn.disabled = false; btn.textContent = 'Save discount';
  });

  document.getElementById('discountRemoveBtn').addEventListener('click', async ()=>{
    try{
      await updateDoc(doc(db, 'products', currentProduct.id), {
        discountPrice: deleteField(),
        discountEndsAt: deleteField()
      });
      closeOverlay('discountOverlay');
      toast('Discount removed');
    }catch(e){
      toast('Could not remove — try again');
    }
  });
}
