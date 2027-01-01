// Đăng nhập Google và đọc/ghi dữ liệu trên Firestore.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as authSignOut,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const accessRef = doc(db, "access", "main");

export const onUser = (callback) => onAuthStateChanged(auth, callback);
export const signIn = () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
};
export const signOut = () => authSignOut(auth);

// Chỉ chủ và thành viên đọc được danh sách quyền; chủ tạo danh sách ở lần đăng nhập đầu tiên.
export const loadAccess = async (user) => {
  const snapshot = await getDoc(accessRef);
  if (snapshot.exists()) return snapshot.data();
  const access = { owner: user.email.toLowerCase(), members: [] };
  await setDoc(accessRef, access);
  return access;
};
export const saveMembers = (members) => updateDoc(accessRef, { members });

export const subscribe = (name, onData, onError) =>
  onSnapshot(
    collection(db, name),
    (snapshot) => onData(snapshot.docs.map((d) => ({ ...d.data(), id: d.id }))),
    onError,
  );

export const save = async (name, id, data) => {
  if (id) {
    await setDoc(doc(db, name, id), data);
    return id;
  }
  return (await addDoc(collection(db, name), data)).id;
};
export const remove = (name, id) => deleteDoc(doc(db, name, id));
