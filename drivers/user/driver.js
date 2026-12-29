'use strict';

const Homey = require('homey');
const crypto = require('crypto');

/**
 * Pilote « Utilisateur » : un appareil par habitant. À l'appairage, on choisit un
 * compte Homey (présence par géolocalisation) ou
 * « autre personne » (enfant, invité sans compte Homey).
 */
class UserDriver extends Homey.Driver {

  async onPairListDevices() {
    const { app } = this.homey;
    try { await app.loadHomeyUsers(); } catch (e) { /* liste vide */ }
    const used = new Set(this.getDevices().map((d) => d.getStore().homeyUser).filter(Boolean));
    const list = Object.values(app.homeyUsers || {})
      .filter((u) => !used.has(u.id))
      .map((u) => ({
        name: u.name,
        data: { id: crypto.randomUUID() },
        store: { homeyUser: u.id },
      }));
    list.push({
      name: this.homey.__('pair.other'),
      data: { id: crypto.randomUUID() },
      store: { homeyUser: null },
    });
    return list;
  }

}

module.exports = UserDriver;
