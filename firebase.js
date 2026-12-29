/* Verbindet die App mit Firebase: Anmeldung, Datenbank, Zwischenspeicher für Funklöcher */
import {initializeApp} from './vendor/firebase-app.js';
import {getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, connectAuthEmulator} from './vendor/firebase-auth.js';
import {initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, setDoc, deleteDoc, collection, query, where, onSnapshot, getDocsFromServer} from './vendor/firebase-firestore.js';
import {firebaseConfig, emulator} from './config.js';

const USERS = {steuerung: 'steuerung@example.com', aufgaben: 'aufgaben@example.com'};   // Platzhalter, passend zu den Zugriffsregeln
const box = document.getElementById('login');
const page = html => { box.innerHTML = `<div class="pick"><div class="wrap">${html}</div></div>`; box.hidden = false; };

if (!firebaseConfig.apiKey) page('<h1>Noch nicht eingerichtet</h1><p>Es fehlen die Angaben aus Firebase in der Datei config.js.</p>');
else start();

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const fs = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({cacheSizeBytes: 100 * 1024 * 1024, tabManager: persistentMultipleTabManager()})
  });
  if (emulator) {
    connectAuthEmulator(auth, emulator.auth, {disableWarnings: true});
    connectFirestoreEmulator(fs, emulator.host, emulator.port);
  }

  /* Ohne Internet meldet Firestore ein Speichern erst später zurück. Lokal ist es sofort sichtbar,
     deshalb wartet die App höchstens kurz. Eine Ablehnung in dieser Zeit wird als Fehler gemeldet. */
  const soon = job => {
    job.catch(e => console.error(e.code || e));
    return Promise.race([job, new Promise(ok => setTimeout(ok, navigator.onLine ? 2500 : 150))]);
  };
  const col = (name, ...cond) => ({
    where: (...c) => col(name, ...cond, where(...c)),
    onSnapshot: (next, error) => onSnapshot(query(collection(fs, name), ...cond), {includeMetadataChanges: true}, next, error)
  });
  const db = {
    collection: name => col(name),
    doc: path => ({set: data => soon(setDoc(doc(fs, path), data)), delete: () => soon(deleteDoc(doc(fs, path)))})
  };
  const readAll = async names => {
    const out = {};
    for (const n of names) out[n] = (await getDocsFromServer(collection(fs, n))).docs.map(d => ({...d.data(), id: d.id}));
    return out;
  };

  let role = '';
  onAuthStateChanged(auth, user => {
    const now = user ? Object.keys(USERS).find(r => USERS[r] === user.email) || '' : '';
    if (role && now !== role) return location.reload();
    if (!now) return login(user ? 'Dieser Zugang gehört nicht zur App.' : '');
    role = now;
    box.hidden = true; box.innerHTML = '';
    window.appReady({db, role, readAll, signOut: () => signOut(auth)});
  });

  function login(note) {
    page(`<h1>Anmelden</h1><form id="lf">
      <fieldset class="f"><legend>Dieses Handy ist für</legend><div class="chips">
        <label><input type="radio" name="who" id="who-a" value="aufgaben"><span>die Aufgaben</span></label>
        <label><input type="radio" name="who" id="who-s" value="steuerung"><span>die Steuerung</span></label></div></fieldset>
      <input type="text" id="lu" autocomplete="username" hidden>
      <label class="f">Passwort<input type="password" id="lp" autocomplete="current-password"></label>
      <p class="err" id="le" role="alert"></p><button class="btn" type="submit">Anmelden</button></form>`);
    const err = document.getElementById('le'), form = document.getElementById('lf'), user = document.getElementById('lu');
    err.textContent = note;
    form.addEventListener('change', e => { if (e.target.name === 'who') user.value = USERS[e.target.value]; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const pw = document.getElementById('lp').value, b = form.querySelector('.btn');
      if (!user.value) return err.textContent = 'Bitte auswählen, wofür dieses Handy ist.';
      if (!pw) return err.textContent = 'Bitte das Passwort eingeben.';
      b.disabled = true; err.textContent = '';
      try { await signInWithEmailAndPassword(auth, user.value, pw); }
      catch (x) {
        b.disabled = false;
        err.textContent = x.code === 'auth/network-request-failed' ? 'Keine Internetverbindung.'
          : x.code === 'auth/too-many-requests' ? 'Zu viele Versuche. Bitte warte ein paar Minuten.'
          : 'Das Passwort passt nicht.';
      }
    });
  }
}
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js');
