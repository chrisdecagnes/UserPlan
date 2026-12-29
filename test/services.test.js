'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { SchoolCalendar } = require('../lib/services');
const { startApp } = require('../bench/sim');

function settings(init = {}) {
  const s = { ...init };
  return { get: (k) => (k in s ? s[k] : null), set: (k, v) => { s[k] = v; }, _s: s };
}

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261219', 'DTEND;VALUE=DATE:20270104', 'SUMMARY:Vacances de Noël', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20260901', 'DTEND;VALUE=DATE:20260902', 'SUMMARY:Rentrée scolaire des élèves', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('calendrier scolaire : téléchargement, cache, échec réseau', async () => {
  const st = settings();
  let calls = 0;
  let fail = false;
  const sc = new SchoolCalendar({
    homey: { settings: st },
    fetchText: async (url) => { calls += 1; assert.match(url, /Zone-B/); if (fail) throw new Error('réseau'); return ICS; },
  });
  const s1 = await sc.ensure('B');
  assert.strictEqual(s1.count, 1);
  assert.ok(st._s.school_cache.periods.length === 1);
  await sc.ensure('B'); // cache frais : pas de nouvel appel
  assert.strictEqual(calls, 1);
  fail = true;
  const s2 = await sc.ensure('B', { force: true }); // échec : ancien cache gardé
  assert.strictEqual(s2.count, 1);
  assert.strictEqual(s2.error, 'réseau');
  assert.deepStrictEqual(sc.periods('A'), []);
});

test('application sur Homey simulé : appareils, exception depuis la tuile, retour au programme', async () => {
  const sim = await startApp({ lang: 'fr' });
  try {
    const [chris] = sim.devices;
    const before = chris.getCapabilityValue('userplan_telework');
    await chris._toggle('userplan_telework', !before);
    await sim.app.manager.tick(new Date());
    assert.strictEqual(chris.getCapabilityValue('userplan_telework'), !before);
    assert.ok(sim.homey._triggers.length > 0, 'cartes Flow déclenchées');
    sim.app.manager.clearOverride('d-chris', 'telework');
    await sim.app.manager.tick(new Date());
    assert.strictEqual(chris.getCapabilityValue('userplan_telework'), before);
  } finally {
    await sim.stop();
  }
});

test('application : bandes du jour, mode général, appliquer maintenant', async () => {
  const sim = await startApp({ lang: 'fr' });
  try {
    const st = sim.app.apiStatus();
    assert.strictEqual(st.houseMode, 'auto');
    const u = st.users[0];
    assert.ok(Array.isArray(u.bands.asleep) && u.bands.asleep.length >= 1);
    u.bands.asleep.forEach(([a, b]) => assert.ok(a >= 0 && b <= 1440 && a < b));
    const st2 = await sim.app.apiSetHouseMode('holiday');
    assert.strictEqual(st2.houseMode, 'holiday');
    assert.ok(st2.users.every((x) => x.states.holiday));
    await assert.rejects(() => sim.app.apiSetHouseMode('n_importe'));
    const r = await sim.app.apiApply();
    assert.strictEqual(r.status.houseMode, 'holiday');
    assert.strictEqual(r.status.settings.api_key, undefined);
    // variables par utilisateur
    assert.ok(sim.app.userTokens && Object.keys(sim.app.userTokens).length === sim.devices.length);
  } finally {
    await sim.stop();
  }
});

test('widget « Statut maison » : état, toucher une icône, mise à jour en direct', async () => {
  const sim = await startApp({ lang: 'fr' });
  try {
    const w = sim.app.widgetStatus();
    assert.strictEqual(w.users.length, sim.devices.length);
    const u = w.users[0];
    assert.deepStrictEqual(Object.keys(u.forced).sort(), ['asleep', 'holiday', 'present', 'telework']);
    assert.ok(u.next === null || (typeof u.next.at === 'number' && typeof u.next.to === 'boolean'));
    const before = u.states.present;
    const after = await sim.app.widgetForce(u.id, 'present');
    const u2 = after.users.find((x) => x.id === u.id);
    assert.strictEqual(u2.states.present, !before);
    assert.strictEqual(u2.forced.present, true);
    assert.ok(sim.homey._realtime.some(([ev]) => ev === 'statusChanged'));
    const back = await sim.app.widgetForce(u.id, 'present');
    assert.strictEqual(back.users.find((x) => x.id === u.id).forced.present, false);
    await assert.rejects(() => sim.app.widgetForce(u.id, 'n_importe'));
    const api = require('../widgets/statut-maison/api.js');
    const wc = require('../widgets/statut-maison/widget.compose.json');
    for (const name of Object.keys(wc.api)) assert.strictEqual(typeof api[name], 'function', name);
  } finally {
    await sim.stop();
  }
});

test('carte « Forcer un état jusqu’à une date » et effacement de la clé API de la 1.0.0', async () => {
  const sim = await startApp({ lang: 'fr', settings: { api_key: 'ancienne-clé' } });
  try {
    assert.strictEqual(sim.homey._store.api_key, undefined);
    const card = sim.homey._actions.set_state_date;
    assert.ok(card && typeof card.run === 'function');
    const [chris] = sim.devices;
    const d = new Date(Date.now() + 3 * 86400000);
    const date = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    await card.run({ device: chris, state: 'holiday', value: 'on', date });
    const o = sim.app.manager.overrides['d-chris'].holiday;
    assert.strictEqual(o.value, true);
    assert.ok(o.until > Date.now() + 2 * 86400000 && o.until < Date.now() + 5 * 86400000);
    assert.strictEqual(chris.getCapabilityValue('userplan_holiday'), true);
    await assert.rejects(() => card.run({ device: chris, state: 'holiday', value: 'on', date: 'n’importe' }));
  } finally {
    await sim.stop();
  }
});
