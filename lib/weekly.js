'use strict';

/**
 * Plages hebdomadaires : { days: [0..6] (0 = dimanche), start: 'HH:MM', end: 'HH:MM' }.
 * Une plage dont la fin est avant (ou égale à) son début passe minuit : elle
 * appartient au jour de son début et se termine le lendemain.
 */

const MAX_SLOTS = 40;

function toMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  return (h * 60 + mi) % 1440;
}

function fmt(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function cleanSlot(s) {
  if (!s || typeof s !== 'object') return null;
  const days = [...new Set((Array.isArray(s.days) ? s.days : []).map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const start = toMin(s.start);
  const end = toMin(s.end);
  if (!days.length || start == null || end == null) return null;
  return { days, start: fmt(start), end: fmt(end) };
}

function cleanSlots(list) {
  return (Array.isArray(list) ? list : []).map(cleanSlot).filter(Boolean).slice(0, MAX_SLOTS);
}

/**
 * La minute `minute` du jour `key` (jour de semaine `weekday`) est-elle couverte ?
 * @param {function(string, number): object[]} slotsFor plages applicables à une date
 *        (permet des plages différentes selon le type de jour)
 * @param {string} key date AAAA-MM-JJ
 * @param {number} weekday 0 = dimanche
 * @param {number} minute minute du jour
 * @param {string} yesterday date de la veille
 */
function isActive(slotsFor, key, weekday, minute, yesterday) {
  for (const s of slotsFor(key, weekday)) {
    if (!s.days.includes(weekday)) continue;
    const a = toMin(s.start);
    const b = toMin(s.end);
    if (b > a ? (minute >= a && minute < b) : minute >= a) return true;
  }
  const yWeekday = (weekday + 6) % 7;
  for (const s of slotsFor(yesterday, yWeekday)) {
    if (!s.days.includes(yWeekday)) continue;
    const a = toMin(s.start);
    const b = toMin(s.end);
    if (b <= a && minute < b) return true;
  }
  return false;
}

module.exports = {
  toMin, fmt, cleanSlot, cleanSlots, isActive, MAX_SLOTS,
};
