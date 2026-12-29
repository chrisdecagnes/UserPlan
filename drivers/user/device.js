'use strict';

const Homey = require('homey');

const CAPS = {
  telework: 'userplan_telework',
  holiday: 'userplan_holiday',
  asleep: 'userplan_asleep',
  present: 'userplan_present',
};

/**
 * Appareil « Utilisateur » : affiche les états calculés ; un interrupteur actionné
 * depuis la tuile crée une exception jusqu'au prochain changement du programme.
 */
class UserDevice extends Homey.Device {

  async onInit() {
    const { app } = this.homey;
    app.manager.ensure(this.getData().id, this.getStore().homeyUser || null);
    for (const [state, cap] of Object.entries(CAPS)) {
      if (!this.hasCapability(cap)) await this.addCapability(cap).catch(this.error);
      this.registerCapabilityListener(cap, async (value) => {
        app.manager.setOverride(this.getData().id, state, !!value, 'next');
        app.tickSoon();
      });
    }
    if (!this.hasCapability('userplan_status')) await this.addCapability('userplan_status').catch(this.error);
    app.tickSoon();
  }

  /** Met à jour les capacités (seulement celles qui changent). */
  async applyStates(states) {
    for (const [state, cap] of Object.entries(CAPS)) {
      if (this.getCapabilityValue(cap) !== states[state]) await this.setCapabilityValue(cap, states[state]);
    }
    if (this.getCapabilityValue('userplan_status') !== states.status) await this.setCapabilityValue('userplan_status', states.status);
  }

  async onDeleted() {
    this.homey.app.manager.remove(this.getData().id);
  }

}

module.exports = UserDevice;
