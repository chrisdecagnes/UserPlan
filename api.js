'use strict';

/** API de l'application : page de réglages et autres applications (ThermoPlan, GlobalScheduler). */
module.exports = {

  async getStatus({ homey }) {
    return homey.app.apiStatus();
  },

  async getUsers({ homey }) {
    return homey.app.apiUsers();
  },

  async putUser({ homey, params, body }) {
    return homey.app.apiPutUser(params.id, body);
  },

  async setOverride({ homey, params, body }) {
    return homey.app.apiSetOverride(params.id, body || {});
  },

  async clearOverride({ homey, params, query }) {
    return homey.app.apiClearOverride(params.id, query && query.state);
  },

  async setHouseMode({ homey, body }) {
    return homey.app.apiSetHouseMode(body && body.mode);
  },

  async apply({ homey }) {
    return homey.app.apiApply();
  },

  async getCalendar({ homey, query }) {
    return homey.app.apiCalendar(query && query.year);
  },

  async refreshSchool({ homey }) {
    return homey.app.apiRefreshSchool();
  },

  async getBackup({ homey }) {
    return homey.app.apiBackup();
  },

  async putBackup({ homey, body }) {
    return homey.app.apiRestore(body);
  },

};
