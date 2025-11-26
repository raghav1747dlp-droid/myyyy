// app.js (ES module)
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
  getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  getFirestore, collection, addDoc, serverTimestamp, query, orderBy, limit, startAfter, getDocs, where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import {
  getStorage, ref as storageRef, uploadBytesResumable, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

/*
  // Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDei5XQ0y0T6PrcqqV2hkFhMdqHKDnLd8E",
  authDomain: "okkkk-cd1b9.firebaseapp.com",
  projectId: "okkkk-cd1b9",
  storageBucket: "okkkk-cd1b9.firebasestorage.app",
  messagingSenderId: "297590991934",
  appId: "1:297590991934:web:3f8ddbd1a298cbc506756f"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
const db = getFirestore(app);
const storage = getStorage(app);

const ui = {
  btnSignin: document.getElementById('btn-signin'),
  userArea: document.getElementById('user-area'),
  fileInput: document.getElementById('file-input'),
  titleInput: document.getElementById('title-input'),
  tagsInput: document.getElementById('tags-input'),
  notesInput: document.getElementById('notes-input'),
  uploadForm: document.getElementById('upload-form'),
  uploadProgress: document.getElementById('upload-progress'),
  itemsDiv: document.getElementById('items'),
  template: document.getElementById('item-template'),
  searchInput: document.getElementById('search-input'),
  filterType: document.getElementById('filter-type'),
  refreshBtn: document.getElementById('refresh-btn'),
  prevPage: document.getElementById('prev-page'),
  nextPage: document.getElementById('next-page'),
  pageInfo: document.getElementById('page-info')
};

// Authentication
ui.btnSignin.addEventListener('click', async () => {
  if (!auth.currentUser) {
    await signInWithPopup(auth, provider);
  } else {
    await signOut(auth);
  }
});

onAuthStateChanged(auth, user => {
  if (user) {
    ui.userArea.innerHTML = `
      <span style="margin-right:8px">Hi, ${user.displayName || user.email}</span>
      <button id="signout">Sign out</button>
    `;
    document.getElementById('signout').addEventListener('click', () => signOut(auth));
  } else {
    ui.userArea.innerHTML = `<button id="btn-signin">Sign in</button>`;
    document.getElementById('btn-signin').addEventListener('click', () => signInWithPopup(auth, provider));
  }
  refreshList(true);
});

// Upload handler
ui.uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = ui.fileInput.files[0];
  const title = ui.titleInput.value.trim() || (file ? file.name : '');
  const tags = ui.tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
  const notes = ui.notesInput.value.trim();
  if (!file) return alert('Please choose a file to upload.');
  if (!auth.currentUser) return alert('Please sign in first.');
  const uid = auth.currentUser.uid;

  const folder = `documents/${uid}`;
  const fileRef = storageRef(storage, `${folder}/${Date.now()}_${file.name}`);

  const uploadTask = uploadBytesResumable(fileRef, file);
  ui.uploadProgress.style.display = 'inline-block';

  uploadTask.on('state_changed', snapshot => {
    const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
    ui.uploadProgress.value = pct;
  }, error => {
    console.error(error);
    alert('Upload failed: ' + error.message);
    ui.uploadProgress.style.display = 'none';
  }, async () => {
    const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
    // Save metadata to Firestore
    await addDoc(collection(db, 'documents'), {
      ownerId: uid,
      title,
      tags,
      notes,
      fileName: file.name,
      storagePath: uploadTask.snapshot.ref.fullPath,
      url: downloadURL,
      contentType: file.type,
      size: file.size,
      createdAt: serverTimestamp()
    });
    ui.uploadProgress.style.display = 'none';
    ui.uploadForm.reset();
    refreshList(true);
  });
});

// Listing / Pagination / Search
let lastDoc = null;
let firstPage = true;
const PAGE_SIZE = 10;

async function refreshList(reset=false){
  if (reset) {
    ui.itemsDiv.innerHTML = '';
    lastDoc = null;
    firstPage = true;
    ui.pageInfo.textContent = 'Page 1';
  }
  await loadPage();
}

async function loadPage(next=true){
  if (!auth.currentUser) {
    ui.itemsDiv.innerHTML = `<div style="color:#666;padding:10px">Sign in to view your documents.</div>`;
    return;
  }
  const uid = auth.currentUser.uid;
  const search = ui.searchInput.value.trim().toLowerCase();
  const filterType = ui.filterType.value;

  // Base query: documents owned by user, newest first
  let q = query(collection(db,'documents'), where('ownerId','==',uid), orderBy('createdAt','desc'), limit(PAGE_SIZE));
  if (lastDoc && next) q = query(collection(db,'documents'), where('ownerId','==',uid), orderBy('createdAt','desc'), startAfter(lastDoc), limit(PAGE_SIZE));
  // Note: The SDK query composition above is simple; for complex server-side search consider Firestore indexes or Algolia.

  const snaps = await getDocs(q);
  const docs = snaps.docs.map(d => ({ id: d.id, ...d.data() }));

  // Client-side filter/search
  const filtered = docs.filter(doc => {
    if (!search && !filterType) return true;
    const txt = ((doc.title||'') + ' ' + (doc.tags||[]).join(' ') + ' ' + (doc.notes||'')).toLowerCase();
    let okSearch = search ? txt.includes(search) : true;
    let okFilter = true;
    if (filterType) {
      if (filterType === 'pdf') okFilter = doc.contentType === 'application/pdf';
      else if (filterType === 'image') okFilter = doc.contentType?.startsWith('image/');
      else if (filterType === 'doc') okFilter = /word|msword|officedocument/.test(doc.contentType || '');
    }
    return okSearch && okFilter;
  });

  renderItems(filtered);

  // Simple pagination controls
  if (snaps.docs.length > 0) {
    lastDoc = snaps.docs[snaps.docs.length - 1];
    ui.nextPage.disabled = snaps.docs.length < PAGE_SIZE;
  } else {
    ui.nextPage.disabled = true;
  }
  ui.prevPage.disabled = firstPage;
}

function renderItems(items){
  ui.itemsDiv.innerHTML = '';
  if (items.length === 0) {
    ui.itemsDiv.innerHTML = '<div style="color:#666;padding:10px">No documents found.</div>';
    return;
  }
  items.forEach(item => {
    const tpl = ui.template.content.cloneNode(true);
    const el = tpl.querySelector('.item');
    tpl.querySelector('.item-title').textContent = item.title || item.fileName || 'Untitled';
    tpl.querySelector('.item-tags').textContent = (item.tags||[]).join(', ');
    tpl.querySelector('.item-date').textContent = item.createdAt && item.createdAt.toDate ? item.createdAt.toDate().toLocaleString() : '';
    const previewBtn = tpl.querySelector('.btn-preview');
    const downloadAnchor = tpl.querySelector('.btn-download');
    const deleteBtn = tpl.querySelector('.btn-delete');

    // download link
    downloadAnchor.href = item.url;
    downloadAnchor.download = item.fileName || '';

    previewBtn.addEventListener('click', () => {
      // Preview for images/pdf in new tab; otherwise download
      if (item.contentType && item.contentType.startsWith('image/')) {
        window.open(item.url, '_blank');
      } else if (item.contentType === 'application/pdf') {
        window.open(item.url, '_blank');
      } else {
        window.open(item.url, '_blank');
      }
    });

    deleteBtn.addEventListener('click', async () => {
      if (!confirm('Delete this document?')) return;
      try {
        // delete storage object
        const sref = storageRef(storage, item.storagePath);
        await deleteObject(sref);
      } catch (err) {
        // storage might already be gone; continue
        console.warn('Storage delete error:', err);
      }
      // Delete Firestore doc
      try {
        const docRef = await import('https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js').then(mod => mod.doc);
        // easier to call deleteDoc
        const { deleteDoc } = await import('https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js');
        const dref = docRef(db, 'documents', item.id);
        await deleteDoc(dref);
      } catch (err) {
        console.error(err);
      }
      refreshList(true);
    });

    ui.itemsDiv.appendChild(tpl);
  });
}

// Controls
ui.searchInput.addEventListener('input', () => refreshList(true));
ui.filterType.addEventListener('change', () => refreshList(true));
ui.refreshBtn.addEventListener('click', () => refreshList(true));
ui.nextPage.addEventListener('click', () => { firstPage = false; loadPage(true); ui.pageInfo.textContent = 'Page (next)'; });
ui.prevPage.addEventListener('click', async () => {
  // For simplicity: prev will just refresh first page
  firstPage = true;
  lastDoc = null;
  await refreshList(true);
});

// Initial UI
refreshList(true);
