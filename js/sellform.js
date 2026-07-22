import {
  collection, doc, addDoc, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { state, CATEGORIES, PHONE_RE } from "./state.js";
import { toast, openOverlay, closeOverlay } from "./ui-helpers.js";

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
  document.getElementById('pCategory').value = product ? product.category : CATEGORIES[0];
  document.getElementById('pPrice').value = product ? product.price : '';
  document.getElementById('pDesc').value = product ? product.description : '';
  document.getElementById('photoDropText').innerHTML = product && product.photo ? `<img src="${product.photo}">` : 'Tap to upload a photo';
  document.getElementById('photoInput').value = '';
  openOverlay('sellOverlay');
}

function compressImage(file, callback){
  const reader = new FileReader();
  reader.onload = (e)=>{
    const img = new Image();
    img.onload = ()=>{
      attempt(640, 0.65);
      function attempt(maxDim, quality){
        let w = img.width, h = img.height;
        if(w > h && w > maxDim){ h = h * (maxDim / w); w = maxDim; }
        else if(h > maxDim){ w = w * (maxDim / h); h = maxDim; }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if(dataUrl.length > 700000 && quality > 0.35){
          attempt(maxDim > 400 ? maxDim - 100 : maxDim, quality - 0.1);
        } else {
          callback(dataUrl);
        }
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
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
