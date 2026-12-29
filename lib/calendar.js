'use strict';

/**
 * Dates « AAAA-MM-JJ » : arithmétique, jours fériés français, calendrier scolaire.
 * Les jours sont des jours calendaires locaux (fuseau de Homey), manipulés en UTC
 * pour éviter les changements d'heure.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Date UTC (minuit) d'une clé AAAA-MM-JJ. */
function toUtc(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function keyOf(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function addDays(key, n) {
  const d = toUtc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return keyOf(d);
}

/** Jour de la semaine (0 = dimanche) d'une clé. */
function weekdayOf(key) {
  return toUtc(key).getUTCDay();
}

function isValidKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return keyOf(toUtc(key)) === key;
}

/** Dimanche de Pâques (algorithme de Meeus / Jones / Butcher). */
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Jours fériés français d'une année : { 'AAAA-MM-JJ': 'nom' }.
 * @param {number} year
 * @param {{alsace?: boolean}} [opts] Alsace-Moselle : Vendredi saint et 26 décembre
 */
function publicHolidays(year, opts = {}) {
  const e = easter(year);
  const out = {
    [`${year}-01-01`]: 'new_year',
    [addDays(e, 1)]: 'easter_monday',
    [`${year}-05-01`]: 'labour_day',
    [`${year}-05-08`]: 'victory_1945',
    [addDays(e, 39)]: 'ascension',
    [addDays(e, 50)]: 'whit_monday',
    [`${year}-07-14`]: 'bastille_day',
    [`${year}-08-15`]: 'assumption',
    [`${year}-11-01`]: 'all_saints',
    [`${year}-11-11`]: 'armistice',
    [`${year}-12-25`]: 'christmas',
  };
  if (opts.alsace) {
    out[addDays(e, -2)] = 'good_friday';
    out[`${year}-12-26`] = 'st_stephen';
  }
  return out;
}

/** Nom (clé de traduction) du jour férié, ou null. */
function publicHolidayOf(key, opts = {}) {
  const year = Number(key.slice(0, 4));
  return publicHolidays(year, opts)[key] || null;
}

// ------------------------------------------------------------------ calendrier scolaire (iCalendar)

const SCHOOL_ZONES = {
  A: 'Zone-A', B: 'Zone-B', C: 'Zone-C', corse: 'Corse',
  guadeloupe: 'Guadeloupe', guyane: 'Guyane', martinique: 'Martinique', mayotte: 'Mayotte', reunion: 'Reunion',
};
const SCHOOL_URL = (zone) => `https://fr.ftp.opendatasoft.com/openscol/fr-en-calendrier-scolaire/${SCHOOL_ZONES[zone] || SCHOOL_ZONES.B}.ics`;

/** Lignes d'un fichier iCalendar, lignes de continuation recollées. */
function icsLines(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

/** Valeur AAAA-MM-JJ d'une propriété DTSTART / DTEND (date ou date-heure). */
function icsDate(value) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(value || '').trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * Périodes de vacances d'un calendrier iCalendar du ministère.
 * Règle officielle : départ après la classe du jour de début, reprise le matin du
 * jour de fin. Les jours de vacances sont donc ceux strictement compris entre les
 * deux dates. Seuls les événements « Vacances … » et « Pont … » sont retenus.
 * @returns {{label:string, from:string, to:string}[]} from / to inclus
 */
function parseSchoolIcs(text) {
  const out = [];
  let ev = null;
  for (const line of icsLines(text)) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') {
      if (ev && ev.start && ev.end && /vacances|pont/i.test(ev.summary || '')) {
        const from = addDays(ev.start, 1);
        const to = addDays(ev.end, -1);
        if (from <= to) out.push({ label: (ev.summary || '').trim(), from, to });
      }
      ev = null;
      continue;
    }
    if (!ev) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const name = line.slice(0, i).split(';')[0].toUpperCase();
    const value = line.slice(i + 1);
    if (name === 'DTSTART') ev.start = icsDate(value);
    else if (name === 'DTEND') ev.end = icsDate(value);
    else if (name === 'SUMMARY') ev.summary = value.replace(/\\,/g, ',').replace(/\\;/g, ';');
  }
  // fusion des doublons (un même événement peut apparaître pour plusieurs académies)
  const seen = new Set();
  return out.filter((p) => {
    const k = `${p.from}|${p.to}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => a.from.localeCompare(b.from));
}

/** Période scolaire contenant le jour, ou null. */
function schoolPeriodOf(key, periods) {
  return (periods || []).find((p) => p.from <= key && key <= p.to) || null;
}

module.exports = {
  toUtc, keyOf, addDays, weekdayOf, isValidKey, easter,
  publicHolidays, publicHolidayOf,
  SCHOOL_ZONES, SCHOOL_URL, parseSchoolIcs, schoolPeriodOf,
};
