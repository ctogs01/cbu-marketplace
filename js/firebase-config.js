// Connects this site to our Firebase project (Auth + Firestore database).
// Safe to be public: this is an address, not a secret. Real security lives
// in the Firestore Rules set up in the Firebase console.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAH37-f-2H6kdjAB8tLGw_fpN0cxQ8Oi2w",
  authDomain: "cbu-marketplace.firebaseapp.com",
  projectId: "cbu-marketplace",
  storageBucket: "cbu-marketplace.firebasestorage.app",
  messagingSenderId: "799401924030",
  appId: "1:799401924030:web:60275d929d7d9734ae55ef"
};

const fbApp = initializeApp(firebaseConfig);
export const auth = getAuth(fbApp);
export const db = getFirestore(fbApp);
