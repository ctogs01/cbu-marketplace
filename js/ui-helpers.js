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

// Safe for BOTH text-node content (e.g. a product name shown as text)
// AND attribute values (e.g. alt="..."). The plain textContent->innerHTML
// trick alone only neutralizes < > & — it does NOT escape quote
// characters, which matters wherever a value is placed inside a quoted
// HTML attribute. Encoding quotes here closes that gap everywhere this
// function is already used, without needing a second "attribute-safe"
// variant sprinkled through the codebase.
export function escapeHtml(s){
  const d = document.createElement('div');
  d.textContent = s ?? '';
  return d.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// Photo/avatar fields should always be a browser-generated image data
// URL (that's all our own upload code ever produces). Firestore's
// security rules only check WHO can write a field, not what shape the
// value takes — so this is a defense-in-depth check before we ever
// render one of these as an <img src>, in case a field was ever set to
// something else by a means other than our own upload flow.
export function isValidImageDataUrl(s){
  return typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(s);
}

// The one place every file should get a safe <img src> value from.
// Returns '' for anything that isn't a well-formed image data URL,
// so a tampered field renders as a blank image instead of executing.
export function safeImageSrc(url){
  return isValidImageDataUrl(url) ? escapeHtml(url) : '';
}

// A listing's position in the feed is based on whichever is more
// recent: when it was first posted, or the last time it was bumped.
export function effectiveTimestamp(p){
  const created = p.createdAt?.toMillis ? p.createdAt.toMillis() : 0;
  const bumped = p.lastBumpedAt?.toMillis ? p.lastBumpedAt.toMillis() : 0;
  return Math.max(created, bumped);
}

export function byNewest(a, b){
  return effectiveTimestamp(b) - effectiveTimestamp(a);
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
