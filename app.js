'use strict';

const Homey = require('homey');
const { HomeyAPI } = require('homey-api');
const { UserManager } = require('./lib/manager');
const { SchoolCalendar } = require('./lib/services');
const Engine = require('./lib/engine');
const Cal = require('./lib/calendar');

const MINUTE = 60000;

/**
 * UserPlan : états programmés de chaque habitant (télétravail, congés, sommeil,
 * présence), pour ThermoPlan, GlobalScheduler et les Flows.
 * Cahier des charges : docs/CAHIER-DES-CHARGES.md
 */
class UserPlanApp extends Homey.App {

  async onInit() {
    this.log(`Démarrage v${this.homey.manifest.version}`);
    const log = (...a) => this.log(...a);

    this.school = new SchoolCalendar({ homey: this.homey, log });
    this.homeyUsers = {}; // id -> { id, name, present, asleep }
    // 1.0.0 stockait une clé API Homey : on l'efface (UserPlan n'écrit plus les états natifs)
    if (this.homey.settings.get('api_key') != null) this.homey.settings.unset('api_key');
    try {
      this.api = await HomeyAPI.createAppAPI({ homey: this.homey });
      await this.loadHomeyUsers();
    } catch (e) {
      this.log('API Homey', e.message);
    }

    this.manager = new UserManager({
      homey: this.homey,
      log,
      school: this.school,
      devices: () => this.userDevices(),
      nativePresent: (uid) => (this.homeyUsers[uid] ? this.homeyUsers[uid].present : null),
    });
    this.manager.on('change', (id, state, value, prev, info) => this.onChange(id, state, value, prev, info)
      .catch((e) => this.log('Changement', e.message)));

    this.registerFlow();
    await this.registerTokens();

    this.homey.settings.on('set', (key) => {
      if (key === 'school_zone') this.refreshSchool(true).catch(() => {});
      if (key === 'school_zone' || key === 'alsace' || key === 'house_mode') this.tickSoon();
    });

    this.refreshSchool(false).catch(() => {});
    this.homey.setInterval(() => this.refreshSchool(false).catch(() => {}), 24 * 3600000);
    this.scheduleTick();
    this.log('Prêt');
  }

  // ------------------------------------------------------------------ utilisateurs Homey

  async loadHomeyUsers() {
    if (!this.api || !this.api.users) return;
    const all = await this.api.users.getUsers();
    this.homeyUsers = {};
    for (const u of Object.values(all || {})) {
      if (!u || !u.id) continue;
      this.homeyUsers[u.id] = {
        id: u.id,
        name: u.name,
        avatar: u.avatar || null,
        present: typeof u.present === 'boolean' ? u.present : null,
        asleep: typeof u.asleep === 'boolean' ? u.asleep : null,
      };
    }
    if (!this.usersConnected) {
      this.usersConnected = true;
      try {
        await this.api.users.connect();
        ['create', 'update', 'delete'].forEach((ev) => this.api.users.on(`user.${ev}`, () => {
          this.loadHomeyUsers().then(() => this.tickSoon()).catch(() => {});
        }));
      } catch (e) {
        this.log('Utilisateurs Homey', e.message);
      }
    }
  }

  // ------------------------------------------------------------------ appareils

  userDevices() {
    let list = [];
    try {
      list = this.homey.drivers.getDriver('user').getDevices();
    } catch (e) {
      return [];
    }
    return list.map((d) => ({
      id: d.getData().id,
      name: d.getName(),
      device: d,
      apply: (s) => d.applyStates(s),
    }));
  }

  deviceById(id) {
    return this.userDevices().find((d) => d.id === id) || null;
  }

  // ------------------------------------------------------------------ calcul

  scheduleTick() {
    const now = Date.now();
    const delay = MINUTE - (now % MINUTE) + 500;
    this.tickTimer = this.homey.setTimeout(async () => {
      await this.tick();
      this.scheduleTick();
    }, delay);
  }

  tickSoon() {
    if (this.soonTimer) return;
    this.soonTimer = this.homey.setTimeout(() => {
      this.soonTimer = null;
      this.tick().catch(() => {});
    }, 1000);
  }

  async tick() {
    try {
      await this.manager.tick(new Date());
      await this.updateTokens();
    } catch (e) {
      this.log('Calcul', e.message);
    }
  }

  async refreshSchool(force) {
    const zone = this.homey.settings.get('school_zone') || 'B';
    const needed = this.userDevices().some((d) => this.manager.config(d.id).holidays.school);
    if (!needed && !force) return this.school.status();
    return this.school.ensure(zone, { force });
  }

  /** Changement d'un état : Flows et widget. */
  async onChange(id, state, value, prev, { device, states }) {
    this.pushWidget();
    const dev = device.device;
    const user = { user: device.name };
    if (state === 'status') {
      await this.statusChanged.trigger(dev, { status: this.homey.__(`status.${value}`), ...user }).catch(this.error);
      return;
    }
    await this.stateChanged.trigger(dev, user, { state, change: value ? 'start' : 'stop' }).catch(this.error);
    // premier / dernier dans cet état
    const count = this.userDevices().filter((d) => {
      const s = d.id === id ? states : this.manager.last.get(d.id);
      return s && s[state] === true;
    }).length;
    if (value && count === 1) await this.someoneStarted.trigger(user, { state }).catch(this.error);
    if (!value && count === 0) await this.nobodyLeft.trigger(user, { state }).catch(this.error);
  }

  // ------------------------------------------------------------------ Flows

  registerFlow() {
    const flow = this.homey.flow;
    this.stateChanged = flow.getDeviceTriggerCard('state_changed');
    this.stateChanged.registerRunListener(async (args, state) => args.state === state.state && args.change === state.change);
    this.statusChanged = flow.getDeviceTriggerCard('status_changed');
    this.someoneStarted = flow.getTriggerCard('someone_started');
    this.someoneStarted.registerRunListener(async (args, state) => args.state === state.state);
    this.nobodyLeft = flow.getTriggerCard('nobody_left');
    this.nobodyLeft.registerRunListener(async (args, state) => args.state === state.state);

    flow.getConditionCard('is_state').registerRunListener(async ({ device, state }) => {
      const s = this.manager.statesOf(device.getData().id);
      return s[state] === true;
    });
    flow.getConditionCard('anyone_is').registerRunListener(async ({ state }) => this.manager.count(state) > 0);
    flow.getConditionCard('is_public_holiday').registerRunListener(async () => {
      const key = this.manager.localAt(new Date()).dateKey;
      return !!Cal.publicHolidayOf(key, { alsace: this.homey.settings.get('alsace') === true });
    });
    flow.getConditionCard('is_school_holiday').registerRunListener(async () => {
      await this.refreshSchool(false);
      const key = this.manager.localAt(new Date()).dateKey;
      return !!Cal.schoolPeriodOf(key, this.school.periods(this.homey.settings.get('school_zone') || 'B'));
    });

    flow.getActionCard('set_state').registerRunListener(async ({
      device, state, value, until,
    }) => {
      this.manager.setOverride(device.getData().id, state, value === 'on', until);
      await this.tick();
    });
    flow.getActionCard('set_state_hours').registerRunListener(async ({
      device, state, value, hours,
    }) => {
      this.manager.setOverride(device.getData().id, state, value === 'on', 'hours', hours);
      await this.tick();
    });
    flow.getActionCard('set_state_date').registerRunListener(async ({
      device, state, value, date,
    }) => {
      const key = flowDate(date);
      if (!key) throw new Error(this.homey.__('errors.bad_date'));
      this.manager.setOverride(device.getData().id, state, value === 'on', 'date', key);
      await this.tick();
    });
    flow.getActionCard('resume').registerRunListener(async ({ device }) => {
      this.manager.clearOverride(device.getData().id);
      await this.tick();
    });
    flow.getActionCard('set_house_mode').registerRunListener(async ({ mode }) => {
      this.manager.setHouseMode(mode);
      await this.tick();
    });
    flow.getConditionCard('house_mode_is').registerRunListener(async ({ mode }) => this.manager.houseMode() === mode);
    flow.getActionCard('set_user_mode').registerRunListener(async ({ device, mode }) => {
      const id = device.getData().id;
      this.manager.setConfig(id, { ...this.manager.config(id), mode });
      await this.tick();
    });
    flow.getActionCard('set_enabled').registerRunListener(async ({ device, enabled }) => {
      const id = device.getData().id;
      this.manager.setConfig(id, { ...this.manager.config(id), enabled: enabled === 'on' });
      await this.tick();
    });

    flow.getActionCard('add_holiday').registerRunListener(async ({
      device, from, to, travel,
    }) => {
      const f = flowDate(from);
      const t = flowDate(to) || f;
      if (!f) throw new Error(this.homey.__('errors.bad_date'));
      this.manager.addHoliday(device.getData().id, {
        from: f, to: t < f ? f : t, label: 'Flow', travel: travel === 'yes',
      });
      await this.tick();
    });
  }

  async registerTokens() {
    try {
      this.tokens = {};
      for (const st of ['telework', 'present', 'asleep']) {
        this.tokens[st] = await this.homey.flow.createToken(`count_${st}`, {
          type: 'number', title: this.homey.__(`tokens.${st}`),
        });
      }
    } catch (e) {
      this.log('Jetons', e.message);
    }
  }

  async updateTokens() {
    if (!this.tokens) return;
    for (const [st, tok] of Object.entries(this.tokens)) {
      await tok.setValue(this.manager.count(st)).catch(() => {});
    }
    await this.updateUserTokens();
  }

  /** Variables par utilisateur (comme GestPresence) : « Télétravail de X », « X à la maison », « X endormi ». */
  async updateUserTokens() {
    this.userTokens = this.userTokens || {};
    const devs = this.userDevices();
    const ids = new Set(devs.map((d) => d.id));
    for (const [id, t] of Object.entries(this.userTokens)) {
      const d = devs.find((x) => x.id === id);
      if (!ids.has(id) || (d && d.name !== t.name)) {
        for (const k of ['telework', 'present', 'asleep']) await this.homey.flow.unregisterToken(t[k]).catch(() => {});
        delete this.userTokens[id];
      }
    }
    for (const d of devs) {
      const s = this.manager.last.get(d.id) || this.manager.statesOf(d.id);
      try {
        if (!this.userTokens[d.id]) {
          const mk = (k) => this.homey.flow.createToken(`${k}_${d.id}`, {
            type: 'boolean', title: this.homey.__(`tokens.user_${k}`, { name: d.name }), value: !!s[k],
          });
          this.userTokens[d.id] = {
            name: d.name, telework: await mk('telework'), present: await mk('present'), asleep: await mk('asleep'),
          };
        }
        const t = this.userTokens[d.id];
        for (const k of ['telework', 'present', 'asleep']) await t[k].setValue(!!s[k]).catch(() => {});
      } catch (e) {
        this.log(`Variables de ${d.name}`, e.message);
      }
    }
  }

  // ------------------------------------------------------------------ widget « Statut maison »

  /** État compact pour le widget. */
  widgetStatus() {
    const now = new Date();
    return {
      timezone: this.manager.timezone(),
      today: this.manager.localAt(now).dateKey,
      houseMode: this.manager.houseMode(),
      users: this.manager.status(now).map((u) => {
        const next = Object.entries(u.next || {})
          .filter(([, at]) => at)
          .sort((a, b) => a[1] - b[1])[0];
        const forced = {};
        for (const st of ['telework', 'holiday', 'asleep', 'present']) forced[st] = !!(u.overrides && u.overrides[st]);
        return {
          id: u.id,
          name: u.name,
          enabled: u.config.enabled !== false,
          states: u.states,
          forced,
          dayOff: u.dayOff,
          next: next ? { state: next[0], at: next[1], to: !u.states[next[0]] } : null,
        };
      }),
    };
  }

  /** Toucher une icône du widget : force l'état inverse, ou revient au programme s'il était forcé. */
  async widgetForce(id, state) {
    if (!['telework', 'holiday', 'asleep', 'present'].includes(state)) throw new Error('état inconnu');
    if (!this.deviceById(id)) throw new Error(this.homey.__('errors.unknown_user'));
    const o = this.manager.overrides[id] || {};
    if (o[state]) {
      this.manager.clearOverride(id, state);
    } else {
      const cur = this.manager.statesOf(id)[state];
      this.manager.setOverride(id, state, !cur, 'next');
    }
    await this.tick();
    const st = this.widgetStatus();
    this.pushWidget(st);
    return st;
  }

  /** Mise à jour en direct des widgets ouverts (regroupée : une fois par seconde au plus). */
  pushWidget(st) {
    if (st) {
      try { this.homey.api.realtime('statusChanged', st); } catch (e) { /* pas de widget ouvert */ }
      return;
    }
    if (this.widgetTimer) return;
    this.widgetTimer = this.homey.setTimeout(() => {
      this.widgetTimer = null;
      try { this.homey.api.realtime('statusChanged', this.widgetStatus()); } catch (e) { /* ignoré */ }
    }, 1000);
  }

  // ------------------------------------------------------------------ API (page de réglages, autres apps)

  apiStatus() {
    const now = new Date();
    const local = this.manager.localAt(now);
    return {
      version: this.homey.manifest.version,
      timezone: this.manager.timezone(),
      today: local.dateKey,
      now: {
        ms: now.getTime(), weekday: local.weekday, minute: local.hour * 60 + local.minute,
      },
      houseMode: this.manager.houseMode(),
      users: this.manager.status(now),
      homeyUsers: Object.values(this.homeyUsers).map((u) => ({ id: u.id, name: u.name, avatar: u.avatar })),
      school: this.school.status(),
      settings: {
        school_zone: this.homey.settings.get('school_zone') || 'B',
        alsace: this.homey.settings.get('alsace') === true,
      },
    };
  }

  apiUsers() {
    // forme compacte pour les autres applications (ThermoPlan, GlobalScheduler)
    return this.manager.status(new Date()).map((u) => ({
      id: u.id, name: u.name, homeyUser: u.config.homeyUser, states: u.states, sources: u.sources, next: u.next,
    }));
  }

  async apiPutUser(id, body) {
    if (!this.deviceById(id)) throw new Error(this.homey.__('errors.unknown_user'));
    const cfg = this.manager.setConfig(id, body || {});
    if (cfg.holidays.school) await this.refreshSchool(false);
    await this.tick();
    return this.manager.config(id);
  }

  async apiSetOverride(id, {
    state, value, until, arg,
  }) {
    if (!this.deviceById(id)) throw new Error(this.homey.__('errors.unknown_user'));
    this.manager.setOverride(id, state, !!value, until || 'next', arg);
    await this.tick();
    return true;
  }

  async apiSetHouseMode(mode) {
    this.manager.setHouseMode(mode);
    await this.tick();
    this.pushWidget();
    return this.apiStatus();
  }

  /** « Appliquer maintenant » : recalcul immédiat des états. */
  async apiApply() {
    await this.tick();
    return { status: this.apiStatus() };
  }

  async apiClearOverride(id, state) {
    this.manager.clearOverride(id, state || null);
    await this.tick();
    return true;
  }

  async apiCalendar(year) {
    const y = Number(year) || Number(this.manager.localAt(new Date()).dateKey.slice(0, 4));
    const alsace = this.homey.settings.get('alsace') === true;
    const zone = this.homey.settings.get('school_zone') || 'B';
    await this.refreshSchool(false);
    return {
      year: y,
      publicHolidays: Cal.publicHolidays(y, { alsace }),
      school: this.school.periods(zone).filter((p) => p.to >= `${y}-01-01` && p.from <= `${y}-12-31`),
      schoolStatus: this.school.status(),
    };
  }

  async apiRefreshSchool() {
    return this.refreshSchool(true);
  }

  apiBackup() {
    return { users: this.manager.users };
  }

  async apiRestore(body) {
    const users = body && body.users && typeof body.users === 'object' ? body.users : null;
    if (!users) throw new Error(this.homey.__('errors.bad_backup'));
    for (const d of this.userDevices()) {
      if (users[d.id]) this.manager.setConfig(d.id, users[d.id]);
    }
    await this.tick();
    return true;
  }

}

/** Date d'une carte Flow (« jj-mm-aaaa ») → AAAA-MM-JJ, ou null. */
function flowDate(v) {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(v || '').trim());
  if (!m) return Cal.isValidKey(String(v || '')) ? String(v) : null;
  const key = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return Cal.isValidKey(key) ? key : null;
}

UserPlanApp.flowDate = flowDate;
module.exports = UserPlanApp;
