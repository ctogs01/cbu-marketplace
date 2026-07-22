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
