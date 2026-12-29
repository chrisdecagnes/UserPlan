# UserPlan pour Homey

[![Tests](https://github.com/chrisdecagnes/UserPlan/actions/workflows/ci.yml/badge.svg)](https://github.com/chrisdecagnes/UserPlan/actions/workflows/ci.yml)
![Homey SDK 3](https://img.shields.io/badge/Homey-SDK%203-3B5BDB)
![Homey Pro 2023](https://img.shields.io/badge/Homey%20Pro-2023-3B5BDB)
[![Licence GPL-3.0](https://img.shields.io/badge/licence-GPL--3.0-blue.svg)](LICENSE)

> **English** — Working from home, holidays, sleep and presence for each person in the house, week by week — for ThermoPlan, Global Scheduler and your Flows. Languages: French, English, Dutch, German.

<p align="center">
  <img src="docs/screenshots/apercu.png" width="220" alt="Aperçu">
  <img src="docs/screenshots/utilisateurs.png" width="220" alt="Utilisateurs">
  <img src="docs/screenshots/widget.png" width="300" alt="Widget Statut maison">
</p>

> Depuis la 0.2.0, UserPlan remplace GestPresence et GestTeletrav (même interface, mêmes fonctions, plus les jours fériés, les vacances scolaires et l’API pour ThermoPlan / GlobalScheduler).

Télétravail, congés, sommeil et présence de chaque habitant, au fil de la semaine — pour ThermoPlan, GlobalScheduler et vos Flows.

- **Un appareil « Utilisateur » par personne**, lié à son compte Homey ou non (enfant, invité).
- **États programmés** : télétravail (plages de la semaine, jours exceptionnels), congés (périodes, jours fériés, vacances scolaires en option), sommeil (nuits de semaine et de week-end), présence (géolocalisation Homey ou programme des sorties).
- **Exceptions** depuis la tuile ou par Flow : jusqu’au prochain changement, jusqu’à minuit, pendant quelques heures…
- **Cartes Flow** pour chaque état, par personne ou pour toute la maison.

## Installation depuis un ordinateur

```
npm install
homey app install
```

## Développement

```
npm test            # tests (node --test)
npm run compose     # régénère app.json depuis .homeycompose et drivers/*/driver*.compose.json
npm run bench       # page de réglages sur une Homey simulée : http://localhost:8124/settings/
npm run check-ui    # contrôle de la page de réglages dans les 4 langues (Playwright)
npm run images      # redessine les images du store (docs/images-src) et les exporte aux tailles Homey
```

Arborescence :

```
app.js / api.js          application et API (page de réglages, autres apps)
lib/engine.js            calcul des états d'un utilisateur
lib/manager.js           utilisateurs, exceptions, passage chaque minute, événements
lib/calendar.js          dates, jours fériés français, calendrier scolaire (iCalendar)
lib/weekly.js            plages hebdomadaires
lib/services.js          téléchargement du calendrier scolaire
drivers/user/            appareil « Utilisateur »
settings/                page de réglages
docs/CAHIER-DES-CHARGES.md
```

## Pour les autres applications

Les appareils du pilote `homey:app:fr.cpistre.userplan:user` exposent `userplan_present`, `userplan_telework`, `userplan_holiday`, `userplan_asleep` et `userplan_status`. L’API `GET /api/app/fr.cpistre.userplan/users` donne aussi la source de chaque état et son prochain changement.

## Langues

Français, anglais, néerlandais et allemand : page de réglages, appareils, cartes Flow, widget, notifications et description du store (`README.txt`, `README.fr.txt`, `README.nl.txt`, `README.de.txt`).

## Publication

Homey App Store : https://homey.app/a/userplan — procédure : [docs/PUBLICATION.md](docs/PUBLICATION.md).

## Licence

GPL-3.0.
