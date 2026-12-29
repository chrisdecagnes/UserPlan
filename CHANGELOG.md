# Historique des versions

## 1.0.1 — corrections demandées par la certification Homey

- **Clé API Homey retirée** : plus de saisie de clé dans les réglages ni de recopie de « endormi » et de la présence dans les utilisateurs Homey (`NativeSync`, option « Statuts Homey » de chaque personne, route `/native/test`). Une clé enregistrée par la 1.0.0 est effacée au démarrage. Les états de UserPlan (appareils, Flows, widget, API) ne changent pas ; la présence par géolocalisation reste lue.
- « Appliquer maintenant » recalcule les états, sans rien envoyer à Homey.
- Nouvelle carte Flow **« Forcer un état jusqu’à une date »** (date incluse).
- Réglages : quand le télétravail ou les sorties n’ont aucune plage, un bouton propose le **modèle** du cahier des charges (télétravail lundi et jeudi 8 h – 18 h ; sorties en semaine 7 h 45 – 18 h 30).
- Descriptions du store (`README*.txt`) ramenées à deux paragraphes, sans liste des cartes Flow.
- Nouvelles images : image de l'app (photo : une personne dort, une autre part travailler), image et icône du pilote « Utilisateur », aperçus du widget sans texte.

## 1.0.0 — première publication

- Première version publiée sur GitHub et sur le Homey App Store, sans changement de fonctionnement par rapport à la précédente.
- Descriptions du store en 4 langues (`README.txt`, `README.fr.txt`, `README.nl.txt`, `README.de.txt`), dossier `.github` (tests automatiques, modèles de tickets), `docs/PUBLICATION.md`, `docs/RELEASE-1.0.0.md`, captures d'écran (`docs/screenshots`).

## 0.3.1

- Widget « Statut maison » : icônes plus grandes (42 px au lieu de 30, plus faciles à toucher), initiales plus grandes.

## 0.3.0 — widget « Statut maison »

- **Widget de tableau de bord** (`widgets/statut-maison`, repris et enrichi de celui de GestPresence) : mode général et compteurs (télétravail, à la maison, endormis) ; pour chaque personne, initiales, prochain changement, icônes Télétravail / Présence / Sommeil.
- **Toucher une icône** force l’état jusqu’au prochain changement programmé (contour pointillé) ; toucher à nouveau revient au programme.
- **Mise à jour en direct** à chaque changement (événement `statusChanged`), et toutes les minutes.
- **Réglages du widget** : afficher le mode et les compteurs, afficher le prochain changement, n’afficher que les personnes en télétravail, autoriser le toucher.

## 0.2.0 — reprise de GestPresence

UserPlan remplace GestPresence (`fr.chris.gestpresence`) et GestTeletrav, qui faisaient doublon.

- **Interface de GestPresence** : en-tête avec enregistrement, onglets Aperçu / Utilisateurs / Réglages ; cartes utilisateur avec avatar Homey (ou initiales), prochain changement, pastilles Télétravail / Présence / Sommeil à toucher pour forcer (contour pointillé), frises 0 h – 24 h (télétravail, absence, sommeil) avec l’heure actuelle ; éditeur par utilisateur en accordéon.
- **Mode général** (réglage `house_mode`) : Automatique, Bureau (personne en télétravail), Vacances (tout le monde en congés). Priorité : exception > mode général > mode utilisateur > programme.
- **Mode par utilisateur** : Automatique, Bureau, Vacances, Télétravail.
- **Programmation activable** par utilisateur (désactivée : rien de programmé, présence Homey si le compte est lié).
- **« Appliquer maintenant »** : recalcul et envoi des états actuels aux statuts Homey.
- **Variables Flow par utilisateur** : « Télétravail – Nom », « Nom à la maison », « Nom endormi ».
- **Cartes Flow** : « changer le mode général », « le mode général est… », « changer le mode de l’utilisateur », « activer / désactiver la programmation ».
- Clé API : même adresse locale que GestPresence (`homey.api.getLocalUrl()`).

## 0.1.0

Première version (voir `docs/CAHIER-DES-CHARGES.md`).

- **Appareil « Utilisateur »** (pilote `user`), un par habitant : à l’appairage, un compte Homey ou « autre personne ». Capacités `userplan_present`, `userplan_telework`, `userplan_holiday`, `userplan_asleep` (interrupteurs : toucher = exception jusqu’au prochain changement du programme) et `userplan_status` (résumé : à la maison, en télétravail, sorti, en congés, endormi).
- **Calcul des états** (`lib/engine.js`), chaque minute :
  - congés : périodes datées (option « voyage » = absent), jours fériés français calculés sans connexion (option Alsace-Moselle), vacances scolaires en option (calendrier iCalendar du ministère par zone, `lib/calendar.js`, téléchargé chaque semaine et gardé en cache) ;
  - télétravail : plages hebdomadaires, jours exceptionnels (oui/non), jamais en congés ni un jour férié ;
  - sommeil : plages des nuits avant un jour travaillé et des nuits avant un jour de repos (week-end, férié, congés) ;
  - présence : géolocalisation Homey, ou programme des sorties (présent en télétravail et en congés, absent en voyage).
- **Exceptions manuelles** (`lib/manager.js`) : jusqu’au prochain changement du programme, jusqu’à minuit, pendant N heures, jusqu’à une date ou jusqu’à nouvel ordre.
- **Cartes Flow** : « X commence / termine le télétravail (congés, sommeil, présence) », « le résumé de X change », « quelqu’un commence… », « plus personne… » ; conditions « X est… », « au moins un utilisateur est… », « aujourd’hui est un jour férié / de vacances scolaires » ; actions « forcer un état », « forcer pendant N heures », « revenir au programme », « ajouter des congés ». Jetons : nombre de personnes en télétravail, à la maison, endormies.
- **États natifs de Homey** (`lib/services.js`) : recopie de « endormi » et de la présence (présence « programme ») dans l’utilisateur Homey lié, avec une clé API « Présence » saisie dans les réglages.
- **API** pour ThermoPlan et GlobalScheduler : `GET /users` (états, sources, prochains changements).
- **Page de réglages** : Aujourd’hui, Programmes, Congés (périodes, jours exceptionnels, fériés et vacances de l’année), Réglages (zone scolaire, Alsace-Moselle, clé API, sauvegarde). Français, anglais, néerlandais, allemand.
