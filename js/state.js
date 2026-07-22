export const CATEGORIES = [
  "Perfumes & Body Care",
  "Electronics",
  "Fashion & Accessories",
  "Food & Snacks",
  "Books & Stationery",
  "Services",
  "Other"
];

export const EMAIL_SUFFIX = "@cbumarketplace.local";
export const PHONE_RE = /^\+\d{9,15}$/;

// Single shared object every module reads from and writes to,
// so the whole app stays in sync without passing data around manually.
export const state = {
  user: null,        // { uid, name, phone } once logged in
  products: [],       // public feed: active (not sold) listings from everyone
  myProducts: [],      // owner-only feed: all of my own listings, active + sold
  loading: true,
  activeCategory: null,
  search: "",
  minPrice: null,
  maxPrice: null,
  editingId: null,
  photoData: null,
};
