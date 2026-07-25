export function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}

export function openOverlay(id){
  document.getElementById(id).classList.add('open');
}

export function closeOverlay(id){
  document.getElementById(id).classList.remove('open');
}

export function escapeHtml(s){
  const d = document.createElement('div');
  d.textContent = s ?? '';
  return d.innerHTML;
}

export function byNewest(a, b){
  const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
  const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
  return tb - ta;
}

// Every overlay with data-close="someId" closes that overlay when clicked.
export function wireCloseButtons(){
  document.querySelectorAll('[data-close]').forEach(el=>{
    el.addEventListener('click', ()=>closeOverlay(el.dataset.close));
  });
}

// Shrinks and compresses an uploaded photo in the browser before it's
// stored, so listings and profile pictures load fast even on slow wifi.
// maxDim/quality can be tuned per use case (e.g. avatars can be smaller).
export function compressImage(file, callback, maxDim = 640, quality = 0.65){
  const reader = new FileReader();
  reader.onload = (e)=>{
    const img = new Image();
    img.onload = ()=>{
      attempt(maxDim, quality);
      function attempt(dim, q){
        let w = img.width, h = img.height;
        if(w > h && w > dim){ h = h * (dim / w); w = dim; }
        else if(h > dim){ w = w * (dim / h); h = dim; }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if(dataUrl.length > 700000 && q > 0.35){
          attempt(dim > 400 ? dim - 100 : dim, q - 0.1);
        } else {
          callback(dataUrl);
        }
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}
