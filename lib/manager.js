'use strict';

const { EventEmitter } = require('events');
const Engine = require('./engine');
const Cal = require('./calendar');
const { localParts } = require('./time');

/**
 * Cœur de UserPlan : configuration des utilisateurs, exceptions manuelles, calcul
 * des états chaque minute, événements de changement.
 *
 * Réglages : « users » { idAppareil: config }, « overrides » { idAppareil: { état: { value, until } } },
 * « school_zone », « alsace ».
 *
 * Événement « change » (idAppareil, état, valeur, précédente, infos).
 */
class UserManager extends EventEmitter {

  /**
   * @param {object} opts
   * @param {object} opts.homey
   * @param {function(): object[]} opts.devices appareils { id, name, apply(states) }
   * @param {object} [opts.school] SchoolCalendar
   * @param {function(string): (boolean|null)} [opts.nativePresent] présence native d'un compte Homey
   * @param {function} [opts.log]
   */
  constructor({
    homey, devices, school, nativePresent, log,
  }) {
    super();
    this.homey = homey;
    this.devices = devices;
    this.school = school || null;
    this.nativePresent = nativePresent || (() => null);
    this.log = log || (() => {});
    this.last = new Map(); // id -> états précédents
    this.users = this.read('users', {});
    this.overrides = this.read('overrides', {});
  }

  read(key, def) {
    try {
      const v = this.homey.settings.get(key);
      return v && typeof v === 'object' ? v : def;
    } catch (e) {
      return def;
    }
  }

  setting(key, def) {
    try {
      const v = this.homey.settings.get(key);
      return v == null ? def : v;
    } catch (e) {
      return def;
    }
  }

  timezone() {
    try { return this.homey.clock.getTimezone() || 'Europe/Paris'; } catch (e) { return 'Europe/Paris'; }
  }

  localAt(date) {
    return localParts(date, this.timezone());
  }

  env(cfg) {
    const zone = this.setting('school_zone', 'B');
    return {
      houseMode: this.houseMode(),
      alsace: this.setting('alsace', false) === true,
      schoolPeriods: this.school ? this.school.periods(zone) : [],
      nativePresent: cfg && cfg.homeyUser ? this.nativePresent(cfg.homeyUser) : null,
    };
  }

  /** Mode général de la maison : 'auto' | 'office' | 'holiday'. */
  houseMode() {
    const m = this.setting('house_mode', 'auto');
    return Engine.HOUSE_MODES.includes(m) ? m : 'auto';
  }

  setHouseMode(mode) {
    if (!Engine.HOUSE_MODES.includes(mode)) throw new Error(`mode inconnu : ${mode}`);
    this.save('house_mode', mode);
  }

  // ------------------------------------------------------------------ configuration

  config(id) {
    return Engine.normalizeUser(this.users[id] || {});
  }

  /** Crée (à l'appairage) ou remplace la configuration d'un utilisateur. */
  setConfig(id, input) {
    this.users[id] = Engine.normalizeUser(input);
    this.save('users', this.users);
    return this.users[id];
  }

  ensure(id, homeyUser = null) {
    if (!this.users[id]) {
      this.users[id] = Engine.defaultUser(homeyUser);
      this.save('users', this.users);
    }
    return this.users[id];
  }

  remove(id) {
    delete this.users[id];
    delete this.overrides[id];
    this.last.delete(id);
    this.save('users', this.users);
    this.save('overrides', this.overrides);
  }

  save(key, value) {
    try { this.homey.settings.set(key, value); } catch (e) { this.log('Réglages', e.message); }
  }

  addHoliday(id, {
    from, to, label, travel,
  }) {
    const cfg = this.config(id);
    cfg.holidays.periods.push({
      from, to: to || from, label, travel: !!travel,
    });
    this.setConfig(id, cfg);
  }

  // ------------------------------------------------------------------ exceptions manuelles

  /**
   * Exception sur un état.
   * @param {string} id
   * @param {string} state telework | holiday | asleep | present
   * @param {boolean} value
   * @param {'next'|'midnight'|'hours'|'date'|'forever'} until
   * @param {number|string} [arg] nombre d'heures, ou date AAAA-MM-JJ (incluse)
   */
  setOverride(id, state, value, until = 'next', arg = null, now = new Date()) {
    if (!Engine.STATES.includes(state)) throw new Error(`état inconnu : ${state}`);
    const cfg = this.config(id);
    let end = null;
    if (until === 'midnight') end = this.midnightAfter(now, 0);
    else if (until === 'hours') end = now.getTime() + Math.max(0.25, Number(arg) || 1) * 3600000;
    else if (until === 'date' && Cal.isValidKey(String(arg))) {
      const days = Math.round((Cal.toUtc(String(arg)) - Cal.toUtc(this.localAt(now).dateKey)) / 86400000);
      end = this.midnightAfter(now, Math.max(0, days));
    } else if (until === 'next') {
      const base = Engine.baseStates(cfg, this.localAt(now), this.env(cfg));
      if (base[state] === value) {
        // même valeur que le programme : pas d'exception, on revient simplement au programme
        this.clearOverride(id, state);
        return null;
      }
      const next = Engine.nextChanges(cfg, now, (d) => this.localAt(d), this.env(cfg))[state];
      end = next || this.midnightAfter(now, 0);
    }
    const o = this.overrides[id] || (this.overrides[id] = {});
    o[state] = { value: !!value, until: end, at: now.getTime() };
    this.save('overrides', this.overrides);
    return o[state];
  }

  clearOverride(id, state = null) {
    if (!this.overrides[id]) return;
    if (state) delete this.overrides[id][state];
    else delete this.overrides[id];
    this.save('overrides', this.overrides);
  }

  /** Minuit (début du jour local) dans `days` + 1 jours. */
  midnightAfter(now, days) {
    const target = Cal.addDays(this.localAt(now).dateKey, days + 1);
    // recherche du premier instant (à la minute) dont la date locale est `target`
    let lo = Math.floor(now.getTime() / 60000); // en minutes
    let hi = lo + (days + 2) * 1440;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (this.localAt(new Date(mid * 60000)).dateKey >= target) hi = mid; else lo = mid;
    }
    return hi * 60000;
  }

  // ------------------------------------------------------------------ calcul

  statesOf(id, now = new Date()) {
    const cfg = this.config(id);
    return Engine.states(cfg, this.localAt(now), this.env(cfg), now.getTime(), this.overrides[id] || {});
  }

  /** Un passage : exceptions échues, états de chaque appareil, événements. */
  async tick(now = new Date()) {
    const nowMs = now.getTime();
    let dirty = false;
    for (const [id, o] of Object.entries(this.overrides)) {
      for (const [st, v] of Object.entries(o)) {
        if (!Engine.overrideActive(v, nowMs)) { delete o[st]; dirty = true; }
      }
      if (!Object.keys(o).length) { delete this.overrides[id]; dirty = true; }
    }
    if (dirty) this.save('overrides', this.overrides);

    for (const dev of this.devices()) {
      const s = this.statesOf(dev.id, now);
      const prev = this.last.get(dev.id);
      this.last.set(dev.id, s);
      try {
        await dev.apply(s);
      } catch (e) {
        this.log(`Mise à jour de ${dev.name}`, e.message);
      }
      if (!prev) continue;
      for (const st of [...Engine.STATES, 'status']) {
        if (prev[st] !== s[st]) this.emit('change', dev.id, st, s[st], prev[st], { device: dev, states: s });
      }
    }
  }

  /** Nombre d'utilisateurs dans un état. */
  count(state, now = new Date()) {
    return this.devices().filter((d) => {
      const s = this.last.get(d.id) || this.statesOf(d.id, now);
      return s[state] === true;
    }).length;
  }

  /**
   * Bandes de la journée en cours (minutes depuis minuit local), relevées toutes les 5 min :
   * télétravail, absence, sommeil — exceptions comprises.
   */
  dayBands(id, now = new Date()) {
    const cfg = this.config(id);
    const env = this.env(cfg);
    const o = this.overrides[id] || {};
    const start = this.midnightAfter(now, -1);
    const bands = { telework: [], away: [], asleep: [], holiday: false };
    const open = {};
    for (let m = 0; m <= 1440; m += 5) {
      const t = start + m * 60000;
      const s = m < 1440 ? Engine.states(cfg, this.localAt(new Date(t)), env, t, o) : null;
      const vals = s ? { telework: s.telework, away: !s.present, asleep: s.asleep } : { telework: false, away: false, asleep: false };
      if (s && s.holiday) bands.holiday = true;
      for (const k of ['telework', 'away', 'asleep']) {
        if (vals[k] && open[k] == null) open[k] = m;
        if (!vals[k] && open[k] != null) { bands[k].push([open[k], m]); open[k] = null; }
      }
    }
    return bands;
  }

  /** État détaillé pour l'API et la page de réglages. */
  status(now = new Date()) {
    return this.devices().map((d) => {
      const cfg = this.config(d.id);
      const s = this.statesOf(d.id, now);
      const next = Engine.nextChanges(cfg, now, (x) => this.localAt(x), this.env(cfg));
      return {
        id: d.id,
        name: d.name,
        config: cfg,
        states: {
          telework: s.telework, holiday: s.holiday, asleep: s.asleep, present: s.present, status: s.status,
        },
        sources: s.sources,
        holidayLabel: s.holidayLabel,
        next,
        overrides: this.overrides[d.id] || {},
        bands: this.dayBands(d.id, now),
        dayOff: Engine.dayInfo(cfg, this.localAt(now).dateKey, this.env(cfg)).off,
      };
    });
  }

}

module.exports = { UserManager };
