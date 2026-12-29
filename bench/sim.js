'use strict';

/**
 * Banc d'essai : Homey simulé + vraie application UserPlan.
 * Aucun module npm requis : « homey » et « homey-api » sont remplacés ici.
 *
 *   const { startApp } = require('./bench/sim');
 *   const { app, homey } = await startApp({ lang: 'fr' });
 */
const path = require('path');
const Module = require('module');
const { EventEmitter } = require('events');

const ROOT = path.resolve(__dirname, '..');

// ------------------------------------------------------------------ traductions
function loadLocale(lang) {
  try { return require(path.join(ROOT, 'locales', `${lang}.json`)); } catch (e) { return require(path.join(ROOT, 'locales', 'en.json')); }
}
function translator(lang) {
  const dict = loadLocale(lang);
  const en = loadLocale('en');
  const get = (d, key) => key.split('.').reduce((n, p) => (n ? n[p] : undefined), d);
  return (key, tokens) => {
    let s = get(dict, key);
    if (typeof s !== 'string') s = get(en, key);
    if (typeof s !== 'string') return key;
    Object.entries(tokens || {}).forEach(([k, v]) => { s = s.split(`__${k}__`).join(v); });
    return s;
  };
}

// ------------------------------------------------------------------ cartes Flow
function card(log, store, id) {
  if (store && store[id]) return store[id];
  const c = {
    registerRunListener(fn) { c.run = fn; return c; },
    registerArgumentAutocompleteListener() { return this; },
    trigger: async (...a) => { log.push(a); },
  };
  if (store) store[id] = c;
  return c;
}

// ------------------------------------------------------------------ appareils simulés (pilote user)
const devices = [];
class Device {
  constructor(data, store, name) {
    this._data = data; this._store = store; this._name = name; this._caps = {}; this._listeners = {};
  }
  getData() { return this._data; }
  getStore() { return this._store; }
  getName() { return this._name; }
  hasCapability(c) { return c in this._caps; }
  async addCapability(c) { this._caps[c] = null; }
  getCapabilityValue(c) { return this._caps[c]; }
  async setCapabilityValue(c, v) { this._caps[c] = v; }
  registerCapabilityListener(c, f) { this._listeners[c] = f; }
  async _toggle(c, v) { this._caps[c] = v; await this._listeners[c](v); }
  log() {}
  error(...a) { console.error('[device]', ...a); }
}

// ------------------------------------------------------------------ API Homey simulée
function mockApi() {
  const users = new EventEmitter();
  return {
    users: Object.assign(users, {
      getUsers: async () => ({
        u1: { id: 'u1', name: 'Christophe', present: true, asleep: false },
        u2: { id: 'u2', name: 'Sophie', present: false, asleep: false },
      }),
      connect: async () => {},
    }),
  };
}

function mockHomey({ lang = 'fr', settings = {} } = {}) {
  const store = { ...settings };
  const ee = new EventEmitter();
  const timers = new Set();
  const triggers = [];
  const homey = {
    manifest: require(path.join(ROOT, 'app.json')),
    app: null,
    __: translator(lang),
    i18n: { getLanguage: () => lang },
    settings: {
      get: (k) => (k in store ? store[k] : null),
      set: (k, v) => { store[k] = v; ee.emit('set', k); },
      unset: (k) => { delete store[k]; ee.emit('unset', k); },
      getKeys: () => Object.keys(store),
      on: (e, f) => ee.on(e, f),
    },
    clock: { getTimezone: () => 'Europe/Paris' },
    api: { realtime: (ev, data) => { homey._realtime.push([ev, data]); } },
    cloud: { getLocalAddress: async () => '192.168.1.10' },
    drivers: { getDriver: () => ({ getDevices: () => devices }) },
    flow: {
      createToken: async () => ({ setValue: async () => {} }),
      getTriggerCard: () => card(triggers),
      getActionCard: (id) => card(triggers, homey._actions, id),
      getConditionCard: () => card(triggers),
      getDeviceTriggerCard: () => card(triggers),
    },
    setTimeout: (f, ms) => { const t = setTimeout(f, ms); timers.add(t); return t; },
    clearTimeout: (t) => clearTimeout(t),
    setInterval: (f, ms) => { const t = setInterval(f, ms); timers.add(t); return t; },
    clearInterval: (t) => clearInterval(t),
    _store: store,
    _realtime: [],
    _actions: {},
    _triggers: triggers,
    _stop: () => timers.forEach((t) => { clearTimeout(t); clearInterval(t); }),
  };
  return homey;
}

// ------------------------------------------------------------------ remplacement des modules npm
let currentApi = null;
const stubs = {
  homey: {
    App: class App {
      log(...a) { if (process.env.BENCH_LOG) console.log('[app]', ...a); }
      error(...a) { console.error('[app]', ...a); }
    },
    Driver: class Driver {},
    Device,
  },
  'homey-api': {
    HomeyAPI: {
      createAppAPI: async () => currentApi,
    },
  },
};
const origLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return origLoad.call(this, request, parent, isMain);
};

// ------------------------------------------------------------------ données de démonstration
const WD = [1, 2, 3, 4, 5];
function demoUsers() {
  return {
    'd-chris': {
      homeyUser: 'u1',
      telework: { slots: [{ days: [1, 4], start: '08:30', end: '17:30' }], exceptions: [] },
      sleep: { slots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '23:00', end: '06:30' }], offSlots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '23:30', end: '08:30' }] },
      holidays: { periods: [{ from: '2026-12-21', to: '2027-01-02', label: 'Noël', travel: false }], publicHolidays: true, school: false },
    },
    'd-leo': {
      homeyUser: null,
      presenceSource: 'schedule',
      outings: { slots: [{ days: WD, start: '08:00', end: '16:30' }] },
      sleep: { slots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '21:00', end: '07:00' }], offSlots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '22:00', end: '09:00' }] },
      holidays: { periods: [], publicHolidays: true, school: true },
    },
  };
}

// vacances scolaires zone B 2026-2027 (extrait simulé, pas de réseau sur le banc)
const SCHOOL = {
  zone: 'B',
  fetchedAt: Date.now(),
  error: null,
  periods: [
    { from: '2026-12-19', to: '2027-01-03', label: 'Vacances de Noël' },
    { from: '2027-02-20', to: '2027-03-07', label: 'Vacances d\'hiver' },
  ],
};

async function startApp(opts = {}) {
  currentApi = mockApi();
  devices.length = 0;
  const homey = mockHomey({
    lang: opts.lang || 'fr',
    settings: {
      users: opts.users || demoUsers(), school_zone: 'B', school_cache: SCHOOL, ...opts.settings,
    },
  });
  const names = { 'd-chris': ['Christophe', { homeyUser: 'u1' }], 'd-leo': ['Léo', { homeyUser: null }] };
  const UserDevice = require(path.join(ROOT, 'drivers/user/device.js'));
  Object.entries(names).forEach(([id, [name, st]]) => {
    const d = new UserDevice({ id }, st, name);
    d.homey = homey;
    devices.push(d);
  });
  const App = require(path.join(ROOT, 'app.js'));
  const app = new App();
  app.homey = homey;
  homey.app = app;
  await app.onInit();
  for (const d of devices) await d.onInit();
  await app.manager.tick(new Date());
  return {
    app, homey, devices,
    stop: async () => { if (app.onUninit) await app.onUninit(); homey._stop(); },
  };
}

module.exports = {
  startApp, mockHomey, translator, ROOT,
};
