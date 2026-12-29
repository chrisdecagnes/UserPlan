'use strict';

const test = require('node:test');
const assert = require('node:assert');
const Cal = require('../lib/calendar');
const Engine = require('../lib/engine');
const Weekly = require('../lib/weekly');
const { UserManager } = require('../lib/manager');
const { localParts } = require('../lib/time');

const TZ = 'Europe/Paris';
const at = (iso) => localParts(new Date(iso), TZ);
const WEEKDAYS = [1, 2, 3, 4, 5];

// ------------------------------------------------------------------ calendrier

test('Pâques et jours fériés', () => {
  assert.strictEqual(Cal.easter(2026), '2026-04-05');
  assert.strictEqual(Cal.easter(2027), '2027-03-28');
  const h = Cal.publicHolidays(2027);
  assert.strictEqual(h['2027-03-29'], 'easter_monday');
  assert.strictEqual(h['2027-05-06'], 'ascension');
  assert.strictEqual(h['2027-05-17'], 'whit_monday');
  assert.strictEqual(Object.keys(h).length, 11);
  assert.strictEqual(Cal.publicHolidayOf('2026-12-26'), null);
  assert.strictEqual(Cal.publicHolidayOf('2026-12-26', { alsace: true }), 'st_stephen');
  assert.strictEqual(Cal.publicHolidayOf('2026-04-03', { alsace: true }), 'good_friday');
});

test('dates : ajout de jours, jour de la semaine, validité', () => {
  assert.strictEqual(Cal.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(Cal.addDays('2027-03-01', -1), '2027-02-28');
  assert.strictEqual(Cal.weekdayOf('2026-12-04'), 5);
  assert.ok(Cal.isValidKey('2026-02-28'));
  assert.ok(!Cal.isValidKey('2026-02-30'));
});

test('calendrier scolaire iCalendar : vacances entre le départ et la reprise, doublons fusionnés', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20261017',
    'DTEND;VALUE=DATE:20261102',
    'SUMMARY:Vacances de la Toussaint - Zone B',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20261017T000000',
    'DTEND:20261102T000000',
    'SUMMARY:Vacances de la Toussaint - Zone B',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20260901',
    'DTEND;VALUE=DATE:20260901',
    'SUMMARY:Rentrée scolaire des élèves',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20261218',
    'DTEND;VALUE=DATE:2027',
    ' 0104',
    'SUMMARY:Vacances de Noël',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const p = Cal.parseSchoolIcs(ics);
  assert.deepStrictEqual(p, [
    { label: 'Vacances de la Toussaint - Zone B', from: '2026-10-18', to: '2026-11-01' },
    { label: 'Vacances de Noël', from: '2026-12-19', to: '2027-01-03' },
  ]);
  assert.ok(Cal.schoolPeriodOf('2026-12-25', p));
  assert.strictEqual(Cal.schoolPeriodOf('2026-11-02', p), null);
});

test('plages hebdomadaires : passage de minuit', () => {
  const slots = Weekly.cleanSlots([{ days: [5], start: '23:00', end: '07:00' }]);
  const f = () => slots;
  assert.ok(Weekly.isActive(f, 'x', 5, 23 * 60 + 30, 'y')); // vendredi 23 h 30
  assert.ok(Weekly.isActive(f, 'x', 6, 6 * 60, 'y')); // samedi 6 h
  assert.ok(!Weekly.isActive(f, 'x', 6, 7 * 60, 'y')); // samedi 7 h : fin
  assert.ok(!Weekly.isActive(f, 'x', 0, 1 * 60, 'y')); // dimanche 1 h : la plage du samedi n'existe pas
  assert.strictEqual(Weekly.cleanSlot({ days: [], start: '08:00', end: '09:00' }), null);
});

// ------------------------------------------------------------------ états

const cfg = Engine.normalizeUser({
  homeyUser: 'u1',
  presenceSource: 'schedule',
  telework: { slots: [{ days: [1, 4], start: '08:00', end: '18:00' }], exceptions: { '2026-12-08': true, '2026-12-10': false } },
  sleep: {
    slots: [{ days: [0, 1, 2, 3, 4], start: '23:00', end: '06:30' }],
    offSlots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '23:30', end: '08:00' }],
  },
  outings: { slots: [{ days: WEEKDAYS, start: '07:45', end: '18:30' }] },
  holidays: { periods: [{ from: '2026-12-21', to: '2026-12-31', label: 'Noël' }, { from: '2027-02-15', to: '2027-02-20', travel: true }] },
});

test('télétravail : programme, jours exceptionnels, congés et fériés', () => {
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-07T09:00:00+01:00')).telework, true); // lundi
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-07T19:00:00+01:00')).telework, false);
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-09T09:00:00+01:00')).telework, false); // mercredi
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-08T09:00:00+01:00')).telework, true); // mardi exceptionnel
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-10T09:00:00+01:00')).telework, false); // jeudi annulé
  const noel = Engine.baseStates(cfg, at('2026-12-21T09:00:00+01:00')); // lundi en congés
  assert.strictEqual(noel.telework, false);
  assert.strictEqual(noel.holiday, true);
  assert.strictEqual(noel.holidayLabel, 'Noël');
  const ferie = Engine.baseStates(cfg, at('2027-05-17T09:00:00+02:00')); // lundi de Pentecôte
  assert.strictEqual(ferie.telework, false);
  assert.strictEqual(ferie.holiday, true);
  assert.strictEqual(ferie.sources.holiday, 'public');
});

test('sommeil : nuits de semaine et nuits de week-end', () => {
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-08T06:00:00+01:00')).asleep, true); // mardi 6 h
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-08T07:00:00+01:00')).asleep, false);
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-12T07:30:00+01:00')).asleep, true); // samedi : nuit de vendredi (off)
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-11T23:15:00+01:00')).asleep, false); // vendredi 23 h 15 : nuit off dès 23 h 30
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-22T07:30:00+01:00')).asleep, true); // congés : grasse matinée
});

test('présence « programme » : sorties, télétravail, congés, voyage', () => {
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-09T10:00:00+01:00')).present, false); // mercredi au travail
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-07T10:00:00+01:00')).present, true); // lundi télétravail
  assert.strictEqual(Engine.baseStates(cfg, at('2026-12-22T10:00:00+01:00')).present, true); // congés
  const voyage = Engine.baseStates(cfg, at('2027-02-16T10:00:00+01:00'));
  assert.strictEqual(voyage.present, false);
  assert.strictEqual(voyage.sources.present, 'travel');
  assert.strictEqual(Engine.statusOf(voyage), 'away');
});

test('présence « Homey » et options par défaut', () => {
  const c = Engine.normalizeUser({ homeyUser: 'u1' });
  assert.strictEqual(c.presenceSource, 'homey');
  assert.strictEqual(c.holidays.publicHolidays, true);
  assert.strictEqual(c.holidays.school, false);
  assert.strictEqual(Engine.baseStates(c, at('2026-12-09T10:00:00+01:00'), { nativePresent: false }).present, false);
  assert.strictEqual(Engine.normalizeUser({}).presenceSource, 'schedule'); // « autre personne »
});

test('vacances scolaires en option par utilisateur', () => {
  const periods = [{ label: 'Hiver', from: '2027-02-06', to: '2027-02-21' }];
  const kid = Engine.normalizeUser({ holidays: { school: true } });
  assert.strictEqual(Engine.baseStates(kid, at('2027-02-10T10:00:00+01:00'), { schoolPeriods: periods }).holiday, true);
  assert.strictEqual(Engine.baseStates(cfg, at('2027-02-10T10:00:00+01:00'), { schoolPeriods: periods }).holiday, false);
});

test('exceptions manuelles et résumé', () => {
  const now = new Date('2026-12-09T10:00:00+01:00');
  const s = Engine.states(cfg, localParts(now, TZ), {}, now.getTime(), { telework: { value: true, until: now.getTime() + 3600000 } });
  assert.strictEqual(s.telework, true);
  assert.strictEqual(s.sources.telework, 'override');
  assert.strictEqual(s.status, 'telework');
  const expired = Engine.states(cfg, localParts(now, TZ), {}, now.getTime(), { telework: { value: true, until: now.getTime() - 1 } });
  assert.strictEqual(expired.telework, false);
});

test('prochain changement de chaque état', () => {
  const from = new Date('2026-12-07T09:00:00+01:00'); // lundi en télétravail
  const n = Engine.nextChanges(cfg, from, (d) => localParts(d, TZ), {});
  assert.strictEqual(new Date(n.telework).toISOString(), '2026-12-07T17:00:00.000Z'); // 18 h
  assert.strictEqual(new Date(n.asleep).toISOString(), '2026-12-07T22:00:00.000Z'); // 23 h
  assert.strictEqual(n.holiday, null); // pas de congés dans les 8 jours
  const n2 = Engine.nextChanges(cfg, new Date('2026-12-18T09:00:00+01:00'), (d) => localParts(d, TZ), {});
  assert.strictEqual(new Date(n2.holiday).toISOString(), '2026-12-20T23:00:00.000Z'); // congés le 21 à 0 h
});

// ------------------------------------------------------------------ gestionnaire

function mockHomey(store = {}) {
  return {
    settings: { get: (k) => store[k], set: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); } },
    clock: { getTimezone: () => TZ },
    _store: store,
  };
}

test('gestionnaire : exceptions « jusqu’au prochain changement », événements, comptage', async () => {
  const homey = mockHomey();
  const applied = {};
  const dev = { id: 'd1', name: 'Christophe', apply: async (s) => { applied.d1 = s; } };
  const m = new UserManager({ homey, devices: () => [dev] });
  m.setConfig('d1', cfg);
  const t0 = new Date('2026-12-09T10:00:00+01:00'); // mercredi, pas de télétravail
  await m.tick(t0);
  assert.strictEqual(applied.d1.telework, false);
  const events = [];
  m.on('change', (id, st, v) => events.push(`${st}=${v}`));
  const o = m.setOverride('d1', 'telework', true, 'next', null, t0);
  assert.ok(o.until > t0.getTime()); // jusqu'au prochain télétravail programmé (jeudi est annulé : lundi suivant)
  await m.tick(new Date(t0.getTime() + 60000));
  assert.ok(events.includes('telework=true'));
  assert.ok(events.includes('present=true'));
  assert.strictEqual(m.count('telework'), 1);
  // « jusqu'à minuit »
  const o2 = m.setOverride('d1', 'asleep', true, 'midnight', null, t0);
  assert.strictEqual(new Date(o2.until).toISOString(), '2026-12-09T23:00:00.000Z');
  // même valeur que le programme : pas d'exception
  assert.strictEqual(m.setOverride('d1', 'holiday', false, 'next', null, t0), null);
  m.clearOverride('d1');
  await m.tick(new Date(t0.getTime() + 120000));
  assert.ok(events.includes('telework=false'));
  // congés ajoutés par Flow
  m.addHoliday('d1', { from: '2026-12-09', to: '2026-12-09', label: 'RTT' });
  await m.tick(new Date(t0.getTime() + 180000));
  assert.strictEqual(applied.d1.holiday, true);
  assert.ok(homey._store.users.d1.holidays.periods.some((p) => p.label === 'RTT'));
});

test('gestionnaire : exceptions échues supprimées, utilisateur supprimé', async () => {
  const homey = mockHomey();
  const dev = { id: 'd1', name: 'A', apply: async () => {} };
  const m = new UserManager({ homey, devices: () => [dev] });
  m.ensure('d1', 'u1');
  const t0 = new Date('2026-12-09T10:00:00+01:00');
  m.setOverride('d1', 'asleep', true, 'hours', 1, t0);
  await m.tick(new Date(t0.getTime() + 2 * 3600000));
  assert.deepStrictEqual(homey._store.overrides, {});
  m.remove('d1');
  assert.deepStrictEqual(homey._store.users, {});
});

test('modes repris de GestPresence : mode général, mode utilisateur, programmation désactivée', () => {
  const E = require('../lib/engine');
  const cfg = E.normalizeUser({
    telework: { slots: [{ days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' }] },
    outings: { slots: [{ days: [1, 2, 3, 4, 5], start: '12:00', end: '13:00' }] },
  });
  const mon10 = { dateKey: '2027-03-08', hour: 10, minute: 0, weekday: 1 };
  assert.strictEqual(cfg.enabled, true);
  assert.strictEqual(cfg.mode, 'auto');
  assert.strictEqual(E.baseStates(cfg, mon10, {}).telework, true);
  // mode général Bureau : pas de télétravail
  const office = E.baseStates(cfg, mon10, { houseMode: 'office' });
  assert.deepStrictEqual([office.telework, office.sources.telework], [false, 'house']);
  // mode général Vacances : congés pour tous, présent
  const hol = E.baseStates(cfg, mon10, { houseMode: 'holiday' });
  assert.deepStrictEqual([hol.holiday, hol.telework, hol.present, hol.sources.holiday], [true, false, true, 'house']);
  // mode utilisateur
  assert.strictEqual(E.baseStates({ ...cfg, mode: 'office' }, mon10, {}).telework, false);
  const sat = { dateKey: '2027-03-13', hour: 10, minute: 0, weekday: 6 };
  assert.strictEqual(E.baseStates({ ...cfg, mode: 'telework' }, sat, {}).telework, true);
  assert.strictEqual(E.baseStates({ ...cfg, mode: 'holiday' }, mon10, {}).holiday, true);
  // le mode général l'emporte sur le mode utilisateur
  assert.strictEqual(E.baseStates({ ...cfg, mode: 'telework' }, mon10, { houseMode: 'office' }).telework, false);
  // une exception l'emporte sur tout
  assert.strictEqual(E.baseStates(cfg, mon10, { houseMode: 'office' }, { telework: true }).telework, true);
  // programmation désactivée : rien de programmé, présence Homey si liée
  const off = E.baseStates({ ...cfg, enabled: false }, mon10, {});
  assert.deepStrictEqual([off.telework, off.holiday, off.asleep, off.present, off.sources.telework], [false, false, false, true, 'disabled']);
  const offHomey = E.baseStates(E.normalizeUser({ homeyUser: 'u1', enabled: false }), mon10, { nativePresent: false });
  assert.strictEqual(offHomey.present, false);
  // désactivée mais mode général Vacances : le mode s'applique
  assert.strictEqual(E.baseStates({ ...cfg, enabled: false }, mon10, { houseMode: 'holiday' }).holiday, true);
});
