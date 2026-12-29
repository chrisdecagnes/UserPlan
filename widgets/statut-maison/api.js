'use strict';

/** API du widget « Statut maison » (routes déclarées dans widget.compose.json). */
module.exports = {
  async getStatus({ homey }) {
    return homey.app.widgetStatus();
  },

  async force({ homey, params, body }) {
    return homey.app.widgetForce(params.id, body && body.state);
  },
};
