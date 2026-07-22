import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
  doc, setDoc, getDoc
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { state, EMAIL_SUFFIX, PHONE_RE } from "./state.js";
import { toast, openOverlay, closeOverlay } from "./ui-helpers.js";
import { renderDashboard } from "./dashboard.js";

let authMode = 'login';

export function updateAuthUI(){
  const btn = document.getElementById('acctBtn');
  const fab = document.getElementById('fabSell');
  if(state.user){
    btn.textContent = state.user.name;
    fab.style.display = 'block';
  } else {
    btn.textContent = 'Log in';
    fab.style.display = 'none';
  }
}

function setAuthMode(mode){
  authMode = mode;
  document.getElementById('tabLogin').classList.toggle('active', mode==='login');
  document.getElementById('tabSignup').classList.toggle('active', mode==='signup');
  document.getElementById('authSubmit').textContent = mode==='login' ? 'Log in' : 'Create account';
  document.getElementById('authPhoneField').style.display = mode==='signup' ? 'block' : 'none';
  document.getElementById('authError').style.display = 'none';
}

export function initAuthUI(){
  document.getElementById('tabLogin').addEventListener('click', ()=>setAuthMode('login'));
  document.getElementById('tabSignup').addEventListener('click', ()=>setAuthMode('signup'));

  document.getElementById('acctBtn').addEventListener('click', ()=>{
    if(state.user){
      renderDashboard();
      openOverlay('dashOverlay');
    } else {
      document.getElementById('authName').value = '';
      document.getElementById('authPassword').value = '';
      document.getElementById('authPhone').value = '';
      setAuthMode('login');
      openOverlay('authOverlay');
    }
  });

  document.getElementById('authSubmit').addEventListener('click', handleAuthSubmit);
  document.getElementById('logoutBtn').addEventListener('click', async ()=>{
    await signOut(auth);
    closeOverlay('dashOverlay');
  });

  document.getElementById('dashPhoneEdit').addEventListener('click', ()=>{
    document.getElementById('phoneInput').value = state.user?.phone || '';
    document.getElementById('phoneError').style.display = 'none';
    openOverlay('phoneOverlay');
  });
  document.getElementById('phoneSubmit').addEventListener('click', handlePhoneSave);
}

async function handleAuthSubmit(){
  const name = document.getElementById('authName').value.trim();
  const pass = document.getElementById('authPassword').value;
  const phone = document.getElementById('authPhone').value.trim();
  const errEl = document.getElementById('authError');
  const btn = document.getElementById('authSubmit');
  errEl.style.display = 'none';

  if(!name || !pass || pass.length < 6){
    errEl.textContent = 'Enter a name and a password of at least 6 characters.';
    errEl.style.display = 'block';
    return;
  }
  if(authMode === 'signup' && !PHONE_RE.test(phone)){
    errEl.textContent = 'Enter a valid WhatsApp number with country code, e.g. +26096xxxxxxxx';
    errEl.style.display = 'block';
    return;
  }

  const lower = name.toLowerCase().replace(/\s+/g, '_');
  const email = lower + EMAIL_SUFFIX;
  btn.disabled = true; btn.textContent = 'Please wait…';
  try{
    if(authMode === 'signup'){
      const nameDoc = await getDoc(doc(db, 'usernames', lower));
      if(nameDoc.exists()) throw { code: 'name-taken' };
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, 'usernames', lower), { uid: cred.user.uid, name });
      await setDoc(doc(db, 'users', cred.user.uid), { phone });
      toast('Account created — welcome!');
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
      toast('Welcome back!');
    }
    closeOverlay('authOverlay');
  }catch(e){
    let msg = 'Something went wrong. Please try again.';
    if(e.code === 'name-taken' || e.code === 'auth/email-already-in-use') msg = 'That name is already taken. Try logging in instead.';
    else if(e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password') msg = 'Incorrect name or password.';
    else if(e.code === 'auth/user-not-found') msg = 'No account with that name. Try signing up instead.';
    else if(e.code === 'auth/weak-password') msg = 'Password should be at least 6 characters.';
    errEl.textContent = msg;
    errEl.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = authMode === 'login' ? 'Log in' : 'Create account';
}

async function handlePhoneSave(){
  const val = document.getElementById('phoneInput').value.trim();
  const errEl = document.getElementById('phoneError');
  if(!PHONE_RE.test(val)){
    errEl.textContent = 'Enter a valid number with country code, e.g. +26096xxxxxxxx';
    errEl.style.display = 'block';
    return;
  }
  try{
    await setDoc(doc(db, 'users', state.user.uid), { phone: val }, { merge: true });
    state.user.phone = val;
    closeOverlay('phoneOverlay');
    renderDashboard();
    toast('Number updated — applies to new listings from now on');
  }catch(e){
    errEl.textContent = 'Could not save — try again.';
    errEl.style.display = 'block';
  }
}
