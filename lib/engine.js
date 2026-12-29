'use strict';

/**
 * Calcul des états d'un utilisateur (cahier des charges § 4).
 *
 * Configuration d'un utilisateur (réglage « users », une entrée par appareil) :
 * {
 *   homeyUser: id du compte Homey lié ou null,
 *   presenceSource: 'homey' | 'schedule',
 *   telework: { slots: [...], exceptions: { 'AAAA-MM-JJ': true|false } },
 *   sleep: { slots: [...], offSlots: [...] }   offSlots : nuits qui précèdent un jour non travaillé
 *                                              (week-end, férié, congés ; facultatif)
 *   outings: { slots: [...] }                   sorties (présence « programme »)
 *   holidays: { periods: [{ from, to, label, travel }], publicHolidays: bool, school: bool },
 *   enabled: bool                               programmation active (sinon : rien de programmé)
 *   mode: 'auto'|'office'|'holiday'|'telework'  mode de l'utilisateur (repris de GestPresence)
 * }
 *
 * Mode général de la maison (env.houseMode) : 'auto' | 'office' (pas de télétravail) |
 * 'holiday' (tout le monde en congés). Priorité : exception > mode général > mode utilisateur > programme.
 */
const Cal = require('./calendar');
const Weekly = require('./weekly');

const STATES = ['telework', 'holiday', 'asleep', 'present'];
const HOUSE_MODES = ['auto', 'office', 'holiday'];
const USER_MODES = ['auto', 'office', 'holiday', 'telework'];

function cleanPeriods(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => {
      if (!p || !Cal.isValidKey(p.from) || !Cal.isValidKey(p.to || p.from)) return null;
      const from = p.from;
      const to = p.to && p.to >= from ? p.to : from;
      return {
        from, to, label: p.label ? String(p.label).slice(0, 60) : '', travel: p.travel === true,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, 200);
}

function cleanExceptions(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj && typeof obj === 'object' ? obj : {})) {
    if (Cal.isValidKey(k) && typeof v === 'boolean') out[k] = v;
  }
  return out;
}

/** Configuration nettoyée (valeurs par défaut du cahier des charges). */
function normalizeUser(input = {}) {
  const i = input && typeof input === 'object' ? input : {};
  const homeyUser = i.homeyUser ? String(i.homeyUser) : null;
  return {
    homeyUser,
    presenceSource: i.presenceSource === 'schedule' || !homeyUser ? 'schedule' : 'homey',
    telework: {
      slots: Weekly.cleanSlots(i.telework && i.telework.slots),
      exceptions: cleanExceptions(i.telework && i.telework.exceptions),
    },
    sleep: {
      slots: Weekly.cleanSlots(i.sleep && i.sleep.slots),
      offSlots: Weekly.cleanSlots(i.sleep && i.sleep.offSlots),
    },
    outings: { slots: Weekly.cleanSlots(i.outings && i.outings.slots) },
    holidays: {
      periods: cleanPeriods(i.holidays && i.holidays.periods),
      publicHolidays: !(i.holidays && i.holidays.publicHolidays === false),
      school: !!(i.holidays && i.holidays.school === true),
    },
    enabled: i.enabled !== false,
    mode: USER_MODES.includes(i.mode) ? i.mode : 'auto',
  };
}

/** Modèles proposés à la création d'un utilisateur. */
function defaultUser(homeyUser = null) {
  return normalizeUser({
    homeyUser,
    telework: { slots: [] },
    sleep: {
      slots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '23:00', end: '06:30' }],
      offSlots: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '23:30', end: '08:00' }],
    },
    outings: { slots: [] },
  });
}

/**
 * Informations d'une journée : congés (période, férié, vacances scolaires), voyage,
 * jour non travaillé.
 */
function dayInfo(cfg, key, env = {}) {
  const weekday = Cal.weekdayOf(key);
  const period = cfg.holidays.periods.find((p) => p.from <= key && key <= p.to) || null;
  const pub = Cal.publicHolidayOf(key, { alsace: !!env.alsace });
  const school = Cal.schoolPeriodOf(key, env.schoolPeriods);
  let holiday = null;
  if (period) holiday = { source: 'period', label: period.label };
  else if (pub && cfg.holidays.publicHolidays) holiday = { source: 'public', label: pub };
  else if (school && cfg.holidays.school) holiday = { source: 'school', label: school.label };
  return {
    key,
    weekday,
    holiday,
    travel: !!(period && period.travel),
    publicHoliday: pub,
    off: weekday === 0 || weekday === 6 || !!holiday || !!pub,
  };
}

/**
 * États programmés (sans exception manuelle) à l'instant `local`.
 * @param {object} cfg configuration normalisée
 * @param {object} local parties locales (time.localParts)
 * @param {object} env { alsace, schoolPeriods, nativePresent }
 */
function baseStates(cfg, local, env = {}, force = {}) {
  const key = local.dateKey;
  const minute = local.hour * 60 + local.minute;
  const yesterday = Cal.addDays(key, -1);
  const today = dayInfo(cfg, key, env);
  const sources = {};

  const house = HOUSE_MODES.includes(env.houseMode) ? env.houseMode : 'auto';
  const mode = cfg.mode || 'auto';
  // programmation désactivée (et aucun mode imposé) : rien n'est programmé
  if (cfg.enabled === false && house === 'auto' && mode === 'auto'
    && typeof force.holiday !== 'boolean' && typeof force.telework !== 'boolean') {
    const native = cfg.presenceSource === 'homey' && typeof env.nativePresent === 'boolean' ? env.nativePresent : true;
    return {
      telework: false,
      holiday: false,
      asleep: false,
      present: native,
      sources: {
        telework: 'disabled', holiday: 'disabled', asleep: 'disabled', present: typeof env.nativePresent === 'boolean' && cfg.presenceSource === 'homey' ? 'homey' : 'disabled',
      },
      holidayLabel: null,
    };
  }

  // congés (une exception manuelle passe par `force` : la présence en dépend)
  let holiday;
  if (typeof force.holiday === 'boolean') {
    holiday = force.holiday;
    sources.holiday = 'override';
  } else if (house === 'holiday') {
    holiday = true;
    sources.holiday = 'house';
  } else if (mode === 'holiday') {
    holiday = true;
    sources.holiday = 'mode';
  } else {
    holiday = !!today.holiday;
    sources.holiday = today.holiday ? today.holiday.source : 'none';
  }

  // télétravail : jour exceptionnel, sinon programme ; jamais en congés ni un jour férié
  let telework;
  const exc = cfg.telework.exceptions[key];
  if (typeof force.telework === 'boolean') {
    telework = force.telework;
    sources.telework = 'override';
  } else if (house === 'office' || (house === 'auto' && mode === 'office')) {
    telework = false;
    sources.telework = house === 'office' ? 'house' : 'mode';
  } else if (house === 'auto' && mode === 'telework' && !holiday) {
    telework = true;
    sources.telework = 'mode';
  } else if (holiday || today.publicHoliday) {
    telework = false;
    sources.telework = holiday ? 'holiday' : 'public';
  } else if (typeof exc === 'boolean') {
    // jour exceptionnel : « oui » = télétravail aux heures habituelles (celles des plages,
    // quel que soit leur jour ; 8 h – 18 h s'il n'y en a pas), « non » = pas de télétravail
    const ALL = [0, 1, 2, 3, 4, 5, 6];
    const hours = cfg.telework.slots.length
      ? cfg.telework.slots.map((sl) => ({ ...sl, days: ALL }))
      : [{ days: ALL, start: '08:00', end: '18:00' }];
    telework = exc && Weekly.isActive((k) => (k === key ? hours : []), key, today.weekday, minute, yesterday);
    sources.telework = 'exception';
  } else {
    telework = Weekly.isActive(() => cfg.telework.slots, key, today.weekday, minute, yesterday);
    sources.telework = 'schedule';
  }

  // sommeil : une nuit suit le lendemain — veille d'un jour non travaillé (week-end,
  // férié, congés) : plages « off » (coucher et lever plus tardifs)
  const sleepFor = (k) => {
    if (!cfg.sleep.offSlots.length) return cfg.sleep.slots;
    return dayInfo(cfg, Cal.addDays(k, 1), env).off ? cfg.sleep.offSlots : cfg.sleep.slots;
  };
  const asleep = Weekly.isActive((k) => sleepFor(k), key, today.weekday, minute, yesterday);
  sources.asleep = 'schedule';

  // présence
  let present;
  if (cfg.presenceSource === 'homey' && typeof env.nativePresent === 'boolean') {
    present = env.nativePresent;
    sources.present = 'homey';
  } else if (today.travel) {
    present = false;
    sources.present = 'travel';
  } else if (holiday || telework) {
    present = true;
    sources.present = holiday ? 'holiday' : 'telework';
  } else {
    present = !Weekly.isActive(() => cfg.outings.slots, key, today.weekday, minute, yesterday);
    sources.present = 'schedule';
  }

  return {
    telework, holiday, asleep, present, sources, holidayLabel: today.holiday ? today.holiday.label : null,
  };
}

/** Résumé pour la tuile : endormi > congés > télétravail > sorti > à la maison. */
function statusOf(s) {
  if (s.asleep) return 'asleep';
  if (s.holiday && s.present) return 'holiday';
  if (s.telework) return 'telework';
  if (!s.present) return 'away';
  return 'home';
}

/** Exception en cours pour un état ? */
function overrideActive(o, nowMs) {
  return !!o && typeof o.value === 'boolean' && (o.until == null || nowMs < o.until);
}

/**
 * États finaux : programme + exceptions manuelles. Les exceptions sur les congés et
 * le télétravail sont injectées dans le calcul (la présence « programme » en dépend) ;
 * celles sur le sommeil et la présence remplacent simplement la valeur.
 */
function states(cfg, local, env, nowMs, overrides = {}) {
  const force = {};
  for (const st of ['holiday', 'telework']) {
    if (overrideActive(overrides[st], nowMs)) force[st] = overrides[st].value;
  }
  const out = baseStates(cfg, local, env, force);
  for (const st of ['asleep', 'present']) {
    if (overrideActive(overrides[st], nowMs)) {
      out[st] = overrides[st].value;
      out.sources[st] = 'override';
    }
  }
  out.status = statusOf(out);
  return out;
}

/**
 * Prochain changement de chaque état programmé, à partir de `from` (balayage par
 * quart d'heure puis à la minute près, sur 8 jours au plus).
 * @param {function(Date): object} localAt parties locales d'une date
 * @returns {{[state]: number|null}} horodatages (ms) ou null
 */
function nextChanges(cfg, from, localAt, env, horizonDays = 8) {
  const start = Math.floor(from.getTime() / 60000) * 60000; // changements à la minute pile
  const first = baseStates(cfg, localAt(from), env);
  const out = {};
  const pending = new Set(STATES);
  const STEP = 15 * 60000;
  let prev = first;
  let prevT = start;
  for (let t = start + STEP; t <= start + horizonDays * 86400000 && pending.size; t += STEP) {
    const cur = baseStates(cfg, localAt(new Date(t)), env);
    for (const st of [...pending]) {
      if (cur[st] === prev[st]) continue;
      // affinage à la minute dans le dernier quart d'heure
      let found = t;
      for (let u = prevT + 60000; u <= t; u += 60000) {
        if (baseStates(cfg, localAt(new Date(u)), env)[st] !== first[st]) { found = u; break; }
      }
      out[st] = found;
      pending.delete(st);
    }
    prev = cur;
    prevT = t;
  }
  for (const st of pending) out[st] = null;
  return out;
}

module.exports = {
  STATES,
  HOUSE_MODES,
  USER_MODES, normalizeUser, defaultUser, dayInfo, baseStates, statusOf, overrideActive, states, nextChanges, cleanPeriods,
};
