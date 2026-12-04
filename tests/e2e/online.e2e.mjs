// Test de bout en bout du jeu entre amis, contre l'émulateur Firebase.
// Prérequis : émulateurs lancés (npm run emu) et appli servie (npm run serve).
//   node tests/e2e/online.e2e.mjs [humains=3] [ia=2]
// Chaque joueur humain est un navigateur séparé (identité anonyme différente).
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.APP_URL || 'http://127.0.0.1:8080/';
const HUMANS = Number(process.argv[2] || 3);
const AIS = Number(process.argv[3] || 2);
const NAMES = ['Eric', 'Julie', 'Tom', 'Sami', 'Léa', 'Max', 'Inès', 'Paul'];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch();
const players = [];
for (let i = 0; i < HUMANS; i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { log(`[${NAMES[i]}] ERREUR PAGE`, e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log(`[${NAMES[i]}] console.${m.type()}`, m.text()); });
  players.push({ name: NAMES[i], page, ctx });
}
const host = players[0];

async function enterName(page, name) {
  await page.locator('#pname').waitFor({ timeout: 10000 });
  await page.fill('#pname', name);
  await page.click('[data-act="nameOk"]');
}

// L'hôte crée la table.
await host.page.goto(`${BASE}?emu=127.0.0.1`);
await host.page.click('[data-act="go"][data-to="jouer"]');
await host.page.click('[data-act="create"]');
await enterName(host.page, host.name);
await host.page.locator('.codecard .code').waitFor({ timeout: 15000 });
const code = (await host.page.textContent('.codecard .code')).trim();
log('Table créée :', code);
await host.page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/salon-hote.png` : '/dev/null' }).catch(() => {});

// Les invités arrivent par le lien du QR code.
for (const p of players.slice(1)) {
  await p.page.goto(`${BASE}?emu=127.0.0.1&table=${code}`);
  await enterName(p.page, p.name);
  await p.page.locator('.codecard .code').waitFor({ timeout: 15000 });
  log(`${p.name} a rejoint`);
}
for (let i = 0; i < AIS; i++) await host.page.click('[data-act="addAI"]');
await host.page.waitForFunction((n) => document.querySelectorAll('.seatcard').length === n, HUMANS + AIS, { timeout: 10000 });
await players[1].page.waitForFunction((n) => document.querySelectorAll('.seatcard').length === n, HUMANS + AIS, { timeout: 10000 });
if (process.env.SHOTS) {
  await host.page.screenshot({ path: `${process.env.SHOTS}/salon-hote.png` });
  await players[1].page.screenshot({ path: `${process.env.SHOTS}/salon-invite.png` });
}

// Sécurité : un invité ne peut lire ni la vue d'un autre, ni l'état complet.
const sec = await players[1].page.evaluate(async ({ code }) => {
  const m = await import('./js/table.js');
  const { fb, db, uid } = m.debugHandles();
  const seats = (await fb.get(fb.ref(db, `tables/${code}/seats`))).val();
  const other = Object.keys(seats).find((k) => k !== uid && !seats[k].ai);
  const tryRead = async (path) => { try { await fb.get(fb.ref(db, path)); return 'lu'; } catch (e) { return 'refusé'; } };
  const tryWrite = async (path, v) => { try { await fb.set(fb.ref(db, path), v); return 'écrit'; } catch (e) { return 'refusé'; } };
  return {
    autreVue: await tryRead(`tables/${code}/views/${other}`),
    etatComplet: await tryRead(`tables/${code}/snap`),
    boiteHote: await tryRead(`tables/${code}/inbox`),
    listeTables: await tryRead('tables'),
    changerHote: await tryWrite(`tables/${code}/meta/host`, uid),
    siegeAutre: await tryWrite(`tables/${code}/seats/${other}/name`, 'Pirate'),
  };
}, { code });
log('Sécurité', JSON.stringify(sec));
if (Object.values(sec).some((v) => v !== 'refusé')) { log('ÉCHEC sécurité'); process.exitCode = 1; }

await host.page.click('[data-act="startOnline"]');
log('Partie lancée');

// Chaque joueur joue « au hasard » ce que l'écran lui propose.
async function autoplay(p) {
  const page = p.page;
  const t0 = Date.now();
  let shots = 0;
  for (;;) {
    if (p.reloadAt && Date.now() - t0 > p.reloadAt) {
      p.reloadAt = null;
      log(`${p.name} recharge la page`);
      await page.reload();
      await page.waitForTimeout(1500);
    }
    if (Date.now() - t0 > 9 * 60 * 1000) throw new Error(`${p.name} : partie trop longue`);
    const over = await page.locator('[data-act="again"], button:has-text("relance")').count();
    if (over) return page.evaluate(() => document.querySelector('.screen h1')?.textContent);
    const acts = await page.evaluate(() => [...document.querySelectorAll('#layer [data-close], #app [data-act]:not([disabled])')].map((e) => e.dataset.act || 'close'));
    const pickOne = (k) => acts.includes(k);
    let sel = null;
    if (acts.includes('close')) sel = '#layer [data-close]';
    else if (pickOne('ready')) sel = '[data-act="ready"]';
    else if (pickOne('announce')) {
      await page.click('[data-act="annT"][data-v="1"]').catch(() => {});
      sel = '[data-act="announce"]';
    } else if (pickOne('target')) sel = '[data-act="target"]';
    else if (pickOne('taste')) sel = '[data-act="taste"]';
    else if (pickOne('encore')) sel = Math.random() < 0.4 ? '[data-act="encore"]' : '[data-act="stop"]';
    else if (pickOne('lift')) sel = '[data-act="lift"]';
    else if (pickOne('next')) sel = '[data-act="next"]';
    if (sel) {
      if (process.env.SHOTS && shots < 4 && (sel.includes('lift') || sel.includes('announce') || sel.includes('ready'))) {
        await page.screenshot({ path: `${process.env.SHOTS}/${p.name}-${shots++}.png` });
      }
      const els = page.locator(sel);
      const n = await els.count();
      if (n) await els.nth(Math.floor(Math.random() * n)).click({ timeout: 2000 }).catch(() => {});
    }
    await page.waitForTimeout(300 + Math.random() * 400);
  }
}

// RELOAD=1 : l'hôte puis un invité rechargent leur page en pleine partie.
if (process.env.RELOAD) { host.reloadAt = 20000; players[1].reloadAt = 32000; }
const results = await Promise.all(players.map((p) => autoplay(p).then((r) => { log(`${p.name} voit la fin :`, r); return r; })));
if (process.env.SHOTS) for (const p of players.slice(0, 2)) await p.page.screenshot({ path: `${process.env.SHOTS}/fin-${p.name}.png` });
if (new Set(results).size !== 1) { log('ÉCHEC : fins différentes', results); process.exitCode = 1; }

// Rejouer : tout le monde revient au salon.
await host.page.click('[data-act="again"]');
await players[1].page.locator('.codecard .code').waitFor({ timeout: 10000 });
log('Retour au salon OK');

// L'hôte ferme la table : les invités sont prévenus.
await host.page.click('[data-act="leaveAsk"]');
await host.page.click('[data-act="leaveYes"]');
await players[1].page.locator('[data-act="create"]').waitFor({ timeout: 10000 });
log('Table fermée, invités renvoyés');

await browser.close();
log(process.exitCode ? 'ÉCHEC' : 'OK');
