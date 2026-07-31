import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
  doc, setDoc, getDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { state, EMAIL_SUFFIX, PHONE_RE } from "./state.js";
import { toast, openOverlay, closeOverlay, compressImage, safeImageSrc } from "./ui-helpers.js";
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

  document.getElementById('dashAvatarEdit').addEventListener('click', ()=>{
    document.getElementById('avatarError').style.display = 'none';
    document.getElementById('avatarDropText').innerHTML = state.user?.avatar
      ? `<img src="${safeImageSrc(state.user.avatar)}">`
      : 'Tap to upload a photo';
    document.getElementById('avatarInput').value = '';
    pendingAvatar = state.user?.avatar || null;
    openOverlay('avatarOverlay');
  });
  document.getElementById('avatarInput').addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    compressImage(file, (dataUrl)=>{
      pendingAvatar = dataUrl;
      document.getElementById('avatarDropText').innerHTML = `<img src="${dataUrl}">`;
    }, 300, 0.7); // avatars can be small — 300px is plenty for a profile photo
  });
  document.getElementById('avatarSubmit').addEventListener('click', handleAvatarSave);
}

let pendingAvatar = null;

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
      const phoneDoc = await getDoc(doc(db, 'phones', phone));
      if(phoneDoc.exists()) throw { code: 'phone-taken' };
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, 'usernames', lower), { uid: cred.user.uid, name });
      await setDoc(doc(db, 'users', cred.user.uid), { phone });
      await setDoc(doc(db, 'phones', phone), { uid: cred.user.uid });
      toast('Account created — welcome!');
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
      toast('Welcome back!');
    }
    closeOverlay('authOverlay');
  }catch(e){
    let msg = 'Something went wrong. Please try again.';
    if(e.code === 'name-taken' || e.code === 'auth/email-already-in-use') msg = 'That name is already taken. Try logging in instead.';
    else if(e.code === 'phone-taken') msg = 'That WhatsApp number is already registered to another account.';
    else if(e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password') msg = 'Incorrect name or password.';
    else if(e.code === 'auth/user-not-found') msg = 'No account with that name. Try signing up instead.';
    else if(e.code === 'auth/weak-password') msg = 'Password should be at least 6 characters.';
    errEl.textContent = msg;
    errEl.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = authMode === 'login' ? 'Log in' : 'Create account';
}

async function handleAvatarSave(){
  const errEl = document.getElementById('avatarError');
  if(!pendingAvatar){
    errEl.textContent = 'Choose a photo first.';
    errEl.style.display = 'block';
    return;
  }
  try{
    await setDoc(doc(db, 'profiles', state.user.uid), { avatar: pendingAvatar }, { merge: true });
    state.user.avatar = pendingAvatar;
    closeOverlay('avatarOverlay');
    renderDashboard();
    toast('Profile picture updated');
  }catch(e){
    errEl.textContent = 'Could not save — try again.';
    errEl.style.display = 'block';
  }
}

async function handlePhoneSave(){
  const val = document.getElementById('phoneInput').value.trim();
  const errEl = document.getElementById('phoneError');
  const btn = document.getElementById('phoneSubmit');
  if(!PHONE_RE.test(val)){
    errEl.textContent = 'Enter a valid number with country code, e.g. +26096xxxxxxxx';
    errEl.style.display = 'block';
    return;
  }
  const oldPhone = state.user.phone;
  if(val === oldPhone){
    closeOverlay('phoneOverlay');
    return;
  }
  btn.disabled = true; btn.textContent = 'Saving…';
  try{
    const claimDoc = await getDoc(doc(db, 'phones', val));
    if(claimDoc.exists() && claimDoc.data().uid !== state.user.uid){
      errEl.textContent = 'This number is already registered to another account.';
      errEl.style.display = 'block';
      btn.disabled = false; btn.textContent = 'Save';
      return;
    }
    await setDoc(doc(db, 'users', state.user.uid), { phone: val }, { merge: true });
    await setDoc(doc(db, 'phones', val), { uid: state.user.uid });
    if(oldPhone && oldPhone !== val){
      await deleteDoc(doc(db, 'phones', oldPhone)).catch(()=>{}); // free up the old number
    }
    state.user.phone = val;
    closeOverlay('phoneOverlay');
    renderDashboard();
    toast('Number updated — applies to new listings from now on');
  }catch(e){
    errEl.textContent = 'Could not save — try again.';
    errEl.style.display = 'block';
  }
  btn.disabled = false; btn.textContent = 'Save';
}
