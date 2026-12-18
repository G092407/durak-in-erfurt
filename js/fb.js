// Firebase-Bausteine, direkt vom offiziellen Google-Server geladen (kein Build nötig).
export { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
export { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
export {
  getDatabase, ref, get, set, update, remove, push, onValue, off, onChildAdded, onDisconnect,
  serverTimestamp, runTransaction, query, orderByValue, endAt, connectDatabaseEmulator,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
