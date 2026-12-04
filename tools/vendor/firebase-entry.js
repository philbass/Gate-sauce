export { initializeApp } from 'firebase/app';
export { initializeAuth, browserLocalPersistence, indexedDBLocalPersistence, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
export { getDatabase, connectDatabaseEmulator, ref, child, get, set, update, remove, push, onValue, onChildAdded, onDisconnect, runTransaction, serverTimestamp, goOffline, goOnline } from 'firebase/database';
