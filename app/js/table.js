// La table en ligne : salon, présence et synchronisation par Firebase Realtime Database.
//
// tables/{CODE}/
//   meta      { host, state: 'lobby' | 'game' | 'closed', created, level, chrono, game }
//   seats     { [uid ou ia-x]: { name, cook, ai?, level?, at } }
//   online    { [uid]: true }               (effacé à la déconnexion)
//   views     { [uid]: JSON de la vue }     (écrit par l'hôte, lisible par ce joueur seulement)
//   inbox     { [uid]: { [id]: JSON d'une action } }  (écrit par le joueur, lu par l'hôte)
//   snap      JSON de l'état complet        (hôte seulement, pour reprendre après un rechargement)

import { FIREBASE_CONFIG } from './firebase-config.js';
import { Host } from './host.js';
import { COOKS } from './cooks.js';
import { MAX_PLAYERS, MIN_PLAYERS } from './engine.js';

export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_RE = /^[A-HJ-NP-Z]{4}$/;
const STALE_MS = 12 * 3600 * 1000;

let fb = null; // module Firebase (chargé à la demande)
let db = null;
let uid = null;
let offset = 0;

export const serverNow = () => Date.now() + offset;
/** Pour les tests de bout en bout (émulateur) : accès direct à la base. */
export const debugHandles = () => ({ fb, db, uid });
export const myUid = () => uid;

function emulatorHost() {
  try {
    const q = new URLSearchParams(location.search).get('emu');
    if (q) { localStorage.setItem('gs-emu', q); return q; }
    return localStorage.getItem('gs-emu');
  } catch { return null; }
}

export function isConfigured() { return !!FIREBASE_CONFIG || !!emulatorHost(); }

/** Connexion (anonyme) à Firebase. Renvoie l'identifiant du téléphone. */
export async function connect() {
  if (uid) return uid;
  const emu = emulatorHost();
  if (!FIREBASE_CONFIG && !emu) throw new Error('config');
  fb = await import('./vendor/firebase.js');
  const config = emu
    ? { apiKey: 'demo-key', projectId: 'demo-gate-sauce', databaseURL: `http://${emu}:9000?ns=demo-gate-sauce-default-rtdb` }
    : FIREBASE_CONFIG;
  const app = fb.initializeApp(config);
  const auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  db = fb.getDatabase(app);
  if (emu) {
    fb.connectAuthEmulator(auth, `http://${emu}:9099`, { disableWarnings: true });
    fb.connectDatabaseEmulator(db, emu, 9000);
  }
  const user = await new Promise((resolve, reject) => {
    const stop = fb.onAuthStateChanged(auth, (u) => {
      if (u) { stop(); resolve(u); }
    }, reject);
    fb.signInAnonymously(auth).catch(reject);
  });
  uid = user.uid;
  fb.onValue(fb.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  return uid;
}

const R = (path) => fb.ref(db, path);
const randomCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');

/** Choisit un cuisinier libre, de préférence celui demandé. */
export function freeCook(seats, wanted, exceptKey = null) {
  const taken = new Set(Object.entries(seats || {}).filter(([k]) => k !== exceptKey).map(([, s]) => s.cook));
  if (wanted && !taken.has(wanted)) return wanted;
  return COOKS.map((c) => c.id).find((id) => !taken.has(id)) || COOKS[0].id;
}

export class OnlineTable {
  constructor(code, onChange) {
    this.code = code;
    this.onChange = onChange || (() => {});
    this.meta = null;
    this.seats = {};
    this.online = {};
    this.view = null;
    this.host = null;
    this.unsubs = [];
    this.inboxSeen = new Set();
    this.pending = null;
    this.closed = false;
  }

  get uid() { return uid; }
  get isHost() { return !!this.meta && this.meta.host === uid; }
  get state() { return this.meta?.state || null; }
  get base() { return `tables/${this.code}`; }
  get seatList() {
    return Object.entries(this.seats).map(([key, s]) => ({ key, ...s })).sort((a, b) => (a.at || 0) - (b.at || 0) || a.key.localeCompare(b.key));
  }
  get loaded() { return !!this.gotMeta && !!this.gotSeats; }
  get hostOnline() { return !!this.meta && !!this.online[this.meta.host]; }
  get joinUrl() { return `${location.origin}${location.pathname}?table=${this.code}`; }

  /** Crée une nouvelle table dont ce téléphone est l'hôte. */
  static async create(profile, settings, onChange) {
    await connect();
    for (let tries = 0; tries < 8; tries++) {
      const code = randomCode();
      const snap = await fb.get(R(`tables/${code}/meta`)).catch(() => null);
      const m = snap && snap.val();
      if (m && m.created > Date.now() - STALE_MS) continue;
      const created = fb.serverTimestamp();
      try {
        await fb.set(R(`tables/${code}`), {
          meta: { host: uid, state: 'lobby', created, level: settings.level || 'chef', chrono: settings.chrono !== false, game: 0 },
          seats: { [uid]: { name: profile.name, cook: profile.cook, at: created } },
        });
      } catch { continue; }
      const t = new OnlineTable(code, onChange);
      await t.open();
      return t;
    }
    throw new Error('Impossible de créer une table, réessaie.');
  }

  /** Rejoint la table au code donné. Lève une erreur lisible si ce n'est pas possible. */
  static async join(code, profile, onChange) {
    await connect();
    code = String(code || '').toUpperCase().trim();
    if (!CODE_RE.test(code)) throw new Error('Le code fait 4 lettres.');
    const m = (await fb.get(R(`tables/${code}/meta`))).val();
    if (!m || m.state === 'closed' || m.created < Date.now() - STALE_MS) throw new Error(`Aucune table « ${code} ».`);
    const seats = (await fb.get(R(`tables/${code}/seats`))).val() || {};
    if (!seats[uid]) {
      if (m.state !== 'lobby') throw new Error('La partie a déjà commencé à cette table.');
      if (Object.keys(seats).length >= MAX_PLAYERS) throw new Error('La table est complète (8 cuisiniers).');
      await fb.set(R(`tables/${code}/seats/${uid}`), { name: profile.name, cook: freeCook(seats, profile.cook), at: fb.serverTimestamp() });
    }
    const t = new OnlineTable(code, onChange);
    await t.open();
    return t;
  }

  /** Reprend une table après un rechargement de la page (si on y a encore sa place). */
  static async resume(code, onChange) {
    await connect();
    const m = (await fb.get(R(`tables/${code}/meta`))).val();
    if (!m || m.state === 'closed') return null;
    const seat = (await fb.get(R(`tables/${code}/seats/${uid}`))).val();
    if (!seat) return null;
    const t = new OnlineTable(code, onChange);
    await t.open();
    return t;
  }

  async open() {
    const b = this.base;
    const on = (path, fn) => this.unsubs.push(fb.onValue(R(path), (s) => fn(s.val()), () => {}));
    // Présence : true tant que le téléphone est connecté.
    on('.info/connected', (c) => {
      if (!c || this.closed) return;
      const me = R(`${b}/online/${uid}`);
      fb.onDisconnect(me).remove().then(() => fb.set(me, true)).catch(() => {});
    });
    on(`${b}/meta`, (m) => { this.meta = m; this.gotMeta = true; this.sync(); });
    on(`${b}/seats`, (s) => { this.seats = s || {}; this.gotSeats = true; this.sync(); });
    on(`${b}/online`, (o) => { this.online = o || {}; this.syncPresence(); this.emit(); });
    on(`${b}/views/${uid}`, (v) => {
      if (this.host) return; // l'hôte reçoit sa vue directement
      this.view = v ? JSON.parse(v) : null;
      this.emit();
    });
  }

  emit() { if (!this.closed) this.onChange(this); }

  /** Réagit aux changements du salon (début de partie, reprise par l'hôte, fin). */
  async sync() {
    const m = this.meta;
    if (!m) { this.emit(); return; }
    if (this.isHost && m.state === 'game' && !this.host && !this.starting) await this.resumeHost();
    if (this.host && m.state !== 'game') this.stopHost();
    if (m.state === 'lobby') this.view = null;
    this.emit();
  }

  syncPresence() {
    if (!this.host) return;
    for (const s of this.host.seats) if (!s.ai) this.host.setOnline(s.key, !!this.online[s.key]);
  }

  // ---------- Salon ----------
  async setProfile({ name, cook }) {
    const cur = this.seats[uid];
    if (!cur) return;
    const next = { ...cur };
    if (name != null) next.name = String(name).slice(0, 14) || cur.name;
    if (cook != null) next.cook = freeCook(this.seats, cook, uid);
    await fb.set(R(`${this.base}/seats/${uid}`), next);
  }

  async addAI() {
    if (!this.isHost || Object.keys(this.seats).length >= MAX_PLAYERS) return;
    const cook = freeCook(this.seats, null);
    const c = COOKS.find((x) => x.id === cook);
    await fb.set(R(`${this.base}/seats/ia-${cook}`), { name: c.name, cook, ai: true, level: this.meta.level || 'chef', at: fb.serverTimestamp() });
  }

  async removeSeat(key) {
    if (!this.isHost || key === uid) return;
    await fb.remove(R(`${this.base}/seats/${key}`));
  }

  async setSettings(patch) {
    if (!this.isHost) return;
    const up = {};
    if (patch.level) {
      up['meta/level'] = patch.level;
      for (const [k, s] of Object.entries(this.seats)) if (s.ai) up[`seats/${k}/level`] = patch.level;
    }
    if (patch.chrono != null) up['meta/chrono'] = !!patch.chrono;
    await fb.update(R(this.base), up);
  }

  canStart() {
    const n = Object.keys(this.seats).length;
    return this.isHost && n >= MIN_PLAYERS && n <= MAX_PLAYERS;
  }

  /** L'hôte lance la partie : il devient l'arbitre. */
  async start() {
    if (!this.canStart()) return;
    this.starting = true;
    try {
      // Ordre de la table : celui des arrivées. Les doublons de cuisinier sont corrigés.
      const used = {};
      const seats = this.seatList.map((s) => {
        const cook = used[s.cook] ? freeCook(used, null) : s.cook;
        used[cook] = { cook };
        return { key: s.key, name: s.name, cook, ai: !!s.ai, level: s.level || this.meta.level };
      });
      await fb.remove(R(`${this.base}/inbox`));
      this.launchHost(seats, null);
      await fb.update(R(this.base), { 'meta/state': 'game', 'meta/game': (this.meta.game || 0) + 1 });
    } finally {
      this.starting = false;
    }
  }

  async resumeHost() {
    const raw = (await fb.get(R(`${this.base}/snap`))).val();
    if (!raw || this.host) return;
    const snap = JSON.parse(raw);
    this.launchHost(snap.seats, snap);
  }

  launchHost(seats, snapshot) {
    this.stopHost();
    this.host = new Host(seats, {
      hostKey: uid,
      level: this.meta.level,
      chrono: this.meta.chrono !== false,
      now: serverNow,
      snapshot,
      publish: (views) => {
        this.view = views[uid] || null;
        this.queue({ views });
        this.emit();
      },
      save: (s) => this.queue({ snap: { ...s, seats: this.host ? this.host.seats : seats } }),
    });
    // Actions envoyées par les autres téléphones.
    const stop = fb.onValue(R(`${this.base}/inbox`), (s) => this.readInbox(s.val() || {}), () => {});
    this.hostUnsubs = [stop];
    this.syncPresence();
    this.host.start();
  }

  readInbox(box) {
    const done = {};
    for (const [key, items] of Object.entries(box)) {
      for (const [id, raw] of Object.entries(items || {}).sort(([a], [b]) => a.localeCompare(b))) {
        done[`inbox/${key}/${id}`] = null;
        if (this.inboxSeen.has(id)) continue;
        this.inboxSeen.add(id);
        let a = null;
        try { a = JSON.parse(raw); } catch { /* ignoré */ }
        if (a && this.host) this.host.act(key, a);
      }
    }
    if (Object.keys(done).length) fb.update(R(this.base), done).catch(() => {});
  }

  /** Regroupe les écritures de l'hôte (vues + sauvegarde) en un seul envoi. */
  queue(part) {
    const first = !this.pending;
    this.pending = { ...(this.pending || {}), ...part };
    if (!first) return;
    queueMicrotask(() => {
      const p = this.pending;
      this.pending = null;
      if (this.closed) return;
      const up = {};
      if (p.views) for (const [k, v] of Object.entries(p.views)) if (k !== uid) up[`views/${k}`] = JSON.stringify(v);
      if (p.snap) up.snap = JSON.stringify(p.snap);
      fb.update(R(this.base), up).catch((e) => console.warn('Envoi refusé', e));
    });
  }

  stopHost() {
    if (!this.host) return;
    this.host.stop();
    this.host = null;
    (this.hostUnsubs || []).forEach((f) => f());
    this.hostUnsubs = [];
  }

  // ---------- En jeu ----------
  act(action) {
    if (this.host) return this.host.act(uid, action);
    fb.push(R(`${this.base}/inbox/${uid}`), JSON.stringify(action)).catch((e) => console.warn('Action non envoyée', e));
    return { ok: true };
  }

  /** Après la partie, l'hôte ramène tout le monde au salon. */
  async backToLobby() {
    if (!this.isHost) return;
    this.stopHost();
    await fb.update(R(this.base), { 'meta/state': 'lobby', views: null, snap: null, inbox: null });
  }

  /** Quitter la table. L'hôte qui part ferme la table pour tout le monde. */
  async leave() {
    const b = this.base;
    this.stopHost();
    this.closed = true;
    this.unsubs.forEach((f) => f());
    this.unsubs = [];
    try {
      await fb.onDisconnect(R(`${b}/online/${uid}`)).cancel();
      if (this.isHost) await fb.set(R(b), null);
      else {
        await fb.remove(R(`${b}/online/${uid}`));
        if (this.meta?.state === 'lobby') await fb.remove(R(`${b}/seats/${uid}`));
      }
    } catch { /* déjà parti */ }
  }
}
