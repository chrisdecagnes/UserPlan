'use strict';

/**
 * Services externes : calendrier scolaire (téléchargement + cache).
 */
const Cal = require('./calendar');

const WEEK = 7 * 86400000;

// ------------------------------------------------------------------ calendrier scolaire

class SchoolCalendar {

  constructor({ homey, log, fetchText }) {
    this.homey = homey;
    this.log = log || (() => {});
    this.fetchText = fetchText || defaultFetchText;
    let cache = null;
    try { cache = homey.settings.get('school_cache'); } catch (e) { /* illisible */ }
    this.cache = cache && Array.isArray(cache.periods) ? cache : { zone: null, fetchedAt: null, periods: [], error: null };
  }

  periods(zone) {
    return this.cache.zone === zone ? this.cache.periods : [];
  }

  status() {
    return {
      zone: this.cache.zone, fetchedAt: this.cache.fetchedAt, count: this.cache.periods.length, error: this.cache.error || null,
    };
  }

  /** Télécharge le calendrier si la zone a changé ou si le cache a plus d'une semaine. */
  async ensure(zone, { force = false } = {}) {
    if (!zone) return this.status();
    const fresh = this.cache.zone === zone && this.cache.fetchedAt && Date.now() - this.cache.fetchedAt < WEEK;
    if (fresh && !force) return this.status();
    try {
      const text = await this.fetchText(Cal.SCHOOL_URL(zone));
      const periods = Cal.parseSchoolIcs(text);
      if (!periods.length) throw new Error('calendrier vide');
      this.cache = {
        zone, fetchedAt: Date.now(), periods, error: null,
      };
      this.log(`Vacances scolaires ${zone} : ${periods.length} périodes`);
    } catch (e) {
      this.log('Vacances scolaires', e.message);
      // on garde l'ancien cache s'il est de la même zone
      if (this.cache.zone !== zone) this.cache = { zone, fetchedAt: null, periods: [], error: e.message };
      else this.cache.error = e.message;
    }
    try { this.homey.settings.set('school_cache', this.cache); } catch (e) { /* ignoré */ }
    return this.status();
  }

}

async function defaultFetchText(url) {
  if (typeof fetch === 'function') {
    const res = await fetch(url, { headers: { Accept: 'text/calendar' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
  // Node sans fetch : module https
  return new Promise((resolve, reject) => {
    require('https').get(url, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`HTTP ${res.statusCode}`)); res.resume(); return; }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

// ------------------------------------------------------------------ états natifs de Homey

module.exports = { SchoolCalendar, defaultFetchText };
