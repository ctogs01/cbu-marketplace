import {
  collection, doc, addDoc, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state, PHONE_RE } from "./state.js";
import { toast, openOverlay, closeOverlay, compressImage, safeImageSrc } from "./ui-helpers.js";

export function openSellForm(product){
  if(!state.user){ toast('Please log in first'); return; }
  if(!product && !PHONE_RE.test(state.user.phone || '')){
    toast('Add your WhatsApp number first — open My Shop and tap Edit');
    return;
  }
  state.editingId = product ? product.id : null;
  state.photoData = product ? product.photo : null;
  document.getElementById('sellTitle').textContent = product ? 'Edit listing' : 'List a product';
  document.getElementById('sellError').style.display = 'none';
  document.getElementById('pName').value = product ? product.name : '';
  document.getElementById('pCategory').value = product ? product.category : "";
  document.getElementById('pPrice').value = product ? product.price : '';
  document.getElementById('pDesc').value = product ? product.description : '';
  document.getElementById('photoDropText').innerHTML = product && product.photo ? `<img src="${safeImageSrc(product.photo)}">` : 'Tap to upload a photo';
  document.getElementById('photoInput').value = '';
  openOverlay('sellOverlay');
}

export function initSellForm(){
  document.getElementById('photoInput').addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    compressImage(file, (dataUrl)=>{
      state.photoData = dataUrl;
      document.getElementById('photoDropText').innerHTML = `<img src="${dataUrl}">`;
    });
  });

  document.getElementById('sellSubmit').addEventListener('click', async ()=>{
    const errEl = document.getElementById('sellError');
    errEl.style.display = 'none';
    if(!state.user){ toast('Please log in first'); return; }

    const name = document.getElementById('pName').value.trim();
    const category = document.getElementById('pCategory').value;
    const price = Number(document.getElementById('pPrice').value);
    const description = document.getElementById('pDesc').value.trim();

    if(!category){
      errEl.textContent = 'Please select a category for your product.';
      errEl.style.display = 'block';
      return;
    }
    if(!name || !price || price <= 0 || !state.photoData){
      errEl.textContent = 'Please add a photo, name, and a valid price.';
      errEl.style.display = 'block';
      return;
    }

    const btn = document.getElementById('sellSubmit');
    btn.disabled = true; btn.textContent = 'Publishing…';
    try{
      if(state.editingId){
        await updateDoc(doc(db, 'products', state.editingId), {
          name, category, price, description, photo: state.photoData
        });
        toast('Listing updated');
      } else {
        await addDoc(collection(db, 'products'), {
          sellerUid: state.user.uid,
          sellerName: state.user.name,
          contact: state.user.phone,
          name, category, price, description,
          photo: state.photoData,
          sold: false,
          createdAt: serverTimestamp()
        });
        toast('Listing published');
      }
      closeOverlay('sellOverlay');
    }catch(e){
      console.error(e);
      errEl.textContent = 'Something went wrong saving your listing. Please try again.';
      errEl.style.display = 'block';
    }
    btn.disabled = false; btn.textContent = 'Publish listing';
  });

  document.getElementById('fabSell').addEventListener('click', ()=>openSellForm(null));
}
