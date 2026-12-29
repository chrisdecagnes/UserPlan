# UserPlan — cahier des charges

Version du document : 1.0 (4 décembre 2026) · Application visée : UserPlan 0.1 → 1.0 · Homey Pro (2023), SDK 3

## 1. Objet

UserPlan donne à chaque habitant de la maison un **état programmé** — en télétravail, en congés, endormi ou réveillé, présent ou sorti — calculé à partir de programmes hebdomadaires, de périodes datées, des jours fériés et (en option) des vacances scolaires.

Ces états servent aux autres applications de la maison sans qu'elles aient à les recalculer :

- **ThermoPlan** : un programme de chauffage ou de climatisation s'applique selon les occupants choisis (« dès qu'un des utilisateurs choisis est en télétravail »), à la place des paires de programmes basculées par Flow (« Salon-chaud » / « Salon-chaud (télétrav) ») ;
- **GlobalScheduler** et les Flows : cartes déclencheur / condition / action par utilisateur et par état.

UserPlan remplace les interrupteurs virtuels utilisés aujourd'hui (« Télétravail », « conges-voyage »).

## 2. Périmètre

| Dans UserPlan | Hors UserPlan |
|---|---|
| États par utilisateur, programmes, congés, fériés, vacances scolaires, exceptions | Le pilotage du chauffage (reste dans ThermoPlan) |
| Lecture de la présence Homey (géolocalisation) des comptes liés | La géolocalisation et les états natifs « présent » / « endormi » de Homey (UserPlan ne les modifie pas, § 4.2) |
| Cartes Flow, appareils « utilisateur », API pour les autres apps | Les plannings des autres apps (GlobalScheduler) |

## 3. Utilisateurs

- Un **appareil Homey « utilisateur »** par personne (pilote `user`), ajouté par l'assistant d'appairage.
- À l'appairage, on choisit un **utilisateur Homey** (liste des comptes Homey) ou « **autre personne** » (enfant, invité sans compte Homey). Le lien avec le compte Homey sert à lire la présence par géolocalisation.
- Nom, zone et icône se règlent comme pour tout appareil Homey. Suppression de l'appareil = suppression de l'utilisateur et de ses programmes.

## 4. États

| État | Capacité (tuile, Insights) | Source | Valeur par défaut |
|---|---|---|---|
| Télétravail | `userplan_telework` (oui/non) | programme hebdomadaire + jours exceptionnels | non |
| Congés | `userplan_holiday` (oui/non) | périodes datées + fériés (option) + vacances scolaires (option) | non |
| Endormi | `userplan_asleep` (oui/non) | programme hebdomadaire (nuits) | non |
| Présent | `userplan_present` (oui/non) | géolocalisation Homey, ou programme des sorties (au choix) | présent |
| Résumé | `userplan_status` (liste) | calculé : `asleep`, `holiday`, `telework`, `away`, `home` | — |

### 4.1 Règles de calcul (priorités)

Pour chaque utilisateur, à chaque minute et à chaque événement :

1. **Exception manuelle en cours** (tuile, Flow, page de réglages) : elle l'emporte sur tout le reste pour l'état concerné, jusqu'à sa fin (prochain changement du programme, fin de journée, durée ou date choisie).
2. **Congés** : vrai si la date du jour est dans une période de congés de l'utilisateur, ou un jour férié (option « jours fériés = congés »), ou un jour de vacances scolaires de la zone choisie (option « vacances scolaires = congés », pour un enfant par exemple).
3. **Télétravail** : vrai si l'heure est dans une plage de télétravail **et** que l'utilisateur n'est pas en congés **et** que le jour n'est pas férié. Un « jour exceptionnel » (date + oui/non) remplace le programme pour cette date.
4. **Endormi** : vrai si l'heure est dans une plage de sommeil. Option « pas pendant les congés » non retenue : les nuits restent les nuits ; un programme de sommeil « week-end et congés » distinct peut être choisi (§ 5).
5. **Présent** :
   - source « géolocalisation » (défaut si l'utilisateur est lié à un compte Homey) : état natif de Homey, non modifié par UserPlan ;
   - source « programme » : absent pendant les plages de sortie (travail, école…), **sauf** en télétravail ou en congés (présent), **sauf** pendant une période de congés marquée « voyage » (absent toute la période) ;
   - un utilisateur « autre personne » utilise toujours la source « programme ».
6. **Résumé** : `asleep` > `holiday` (si présent) > `telework` > `away` > `home`.

### 4.2 États natifs de Homey (lecture seule)

- UserPlan **lit** la présence des utilisateurs Homey liés (source « géolocalisation ») mais **ne modifie pas** les états natifs « présent / absent » et « endormi / réveillé » de Homey.
- Abandon de la synchronisation (version 1.0.1) : elle demandait de coller une clé API Homey dans les réglages, ce que Homey refuse à la certification (une app ne doit pas recueillir la clé API de l'utilisateur). La clé éventuellement enregistrée par la 1.0.0 est effacée au démarrage.
- Les états de UserPlan restent disponibles pour les Flows (cartes, variables par personne), les appareils « Utilisateur », le widget et l'API lue par ThermoPlan et GlobalScheduler. Pour recopier un état dans Homey, l'utilisateur peut faire un Flow avec les cartes de Homey.

## 5. Programmes

- **Éditeur à plages** identique à celui de ThermoPlan (jours cochés, heure de début, heure de fin, plages qui passent minuit), un programme par état : télétravail, sommeil, sorties.
- Modèles proposés : télétravail « lundi et jeudi 8 h – 18 h » ; sommeil « semaine 23 h – 6 h 30, week-end 23 h 30 – 8 h » ; sorties « semaine 7 h 45 – 18 h 30 ».
- Sommeil : deux variantes possibles, « jours travaillés » et « week-end, fériés et congés », la seconde s'appliquant automatiquement les jours non travaillés.

## 6. Congés, jours fériés, vacances scolaires

### 6.1 Périodes de congés
Liste par utilisateur : du (date) au (date) inclus, libellé, case « voyage (absent) ». Ajout depuis la page de réglages ou par Flow (« Ajouter des congés à X du … au … »).

### 6.2 Jours fériés (option par utilisateur, activée par défaut)
- Calculés par l'application, sans connexion : 1er janvier, lundi de Pâques, 1er mai, 8 mai, Ascension, lundi de Pentecôte, 14 juillet, 15 août, 1er novembre, 11 novembre, 25 décembre.
- Option « Alsace-Moselle » : Vendredi saint et 26 décembre en plus.
- Effet : le jour férié compte comme jour de congé (pas de télétravail, présence « congés », sommeil « week-end »).

### 6.3 Vacances scolaires (option par utilisateur, désactivée par défaut)
- Zone choisie dans les réglages généraux : A, B, C, Corse (et DOM en option).
- Source : calendrier officiel du ministère de l'Éducation nationale (fichiers iCalendar publics par zone, `fr.ftp.opendatasoft.com/openscol/fr-en-calendrier-scolaire/Zone-X.ics`), téléchargé au démarrage puis une fois par semaine, conservé en cache (l'application continue avec le cache si le téléchargement échoue).
- Effet : les jours de vacances scolaires comptent comme congés pour les utilisateurs qui ont coché l'option (enfants, personnel de l'Éducation nationale).

## 7. Exceptions manuelles

| Moyen | Effet |
|---|---|
| Tuile de l'appareil (interrupteurs « télétravail », « congés », « endormi ») | exception jusqu'au prochain changement du programme |
| Flow « Mettre X en télétravail / congés / endormi / présent … » | exception jusqu'au prochain changement, jusqu'à ce soir minuit, pendant N heures, ou jusqu'à une date |
| Flow « Revenir au programme pour X » | supprime les exceptions de X |
| Page de réglages, « jours exceptionnels » | télétravail oui/non pour une date donnée |

## 8. Cartes Flow

**Déclencheurs**
- L'état d'un utilisateur change (utilisateur, état, devient vrai/faux) — avec jeton « utilisateur ».
- Quelqu'un commence / plus personne n'est en télétravail (idem congés, endormi, présent).

**Conditions**
- X !{{est|n'est pas}} en télétravail / congés / endormi / présent.
- Au moins un utilisateur !{{est|n'est pas}} en télétravail (/congés/endormi/présent).
- Aujourd'hui !{{est|n'est pas}} un jour férié ; !{{est|n'est pas}} un jour de vacances scolaires.

**Actions**
- Mettre X en état … (oui/non, jusqu'au prochain changement / à minuit / pendant N heures).
- Revenir au programme pour X.
- Ajouter des congés à X (du, au, voyage oui/non).

**Jetons globaux** : nombre de personnes en télétravail, à la maison, endormies.

## 9. Interface pour les autres applications

- **Appareils** : pilote `homey:app:fr.cpistre.userplan:user`, capacités du § 4 ; c'est l'interface stable que lisent ThermoPlan et GlobalScheduler (via le Web API Homey, comme ThermoPlan lit déjà les sondes et les clims).
- **API de l'app** (lecture) : `GET /api/app/fr.cpistre.userplan/users` → liste des utilisateurs, états actuels, prochain changement de chaque état, source de chaque état (programme, exception, congés…).
- **Côté ThermoPlan (version suivante)** : option de programme « S'applique selon les occupants » — utilisateurs choisis, état (télétravail, présent, endormi, congés), condition « au moins un » / « aucun » ; quand la condition est fausse, le programme se comporte comme désactivé.

## 10. Page de réglages

Onglets : **Aujourd'hui** (état de chaque personne, prochain changement, exceptions en cours) · **Programmes** (par personne : télétravail, sommeil, sorties, source de présence, options fériés/vacances) · **Congés** (périodes, jours exceptionnels, aperçu des fériés et vacances de l'année) · **Réglages** (zone scolaire, Alsace-Moselle, sauvegarde).

Langues : français, anglais, néerlandais, allemand (comme ThermoPlan).

## 11. Exigences techniques

- SDK 3, Homey Pro 2023, Homey ≥ 12.3.0, plate-forme `local`, permission `homey:manager:api`.
- Calcul : un passage par minute + à chaque événement (Flow, tuile, présence Homey). Écritures seulement au changement.
- Fuseau horaire : celui de Homey (`homey.clock.getTimezone()`), comme ThermoPlan.
- Données : réglages de l'app (`users`, `holidays`, `school_cache`), sauvegarde / restauration en JSON.
- Tests automatiques (`node --test`) pour le calcul des états, les fériés, la lecture du calendrier scolaire, les exceptions.
- Arborescence du projet identique à ThermoPlan : `github_user-plan`, `install_user-plan`, `publication_user-plan`, `develop_user-plan`.

## 12. Étapes

| Version | Contenu |
|---|---|
| **0.1** | Squelette de l'app, appareil « utilisateur », calcul des états (programmes, congés, fériés, vacances scolaires), exceptions, cartes Flow, page de réglages de base, tests |
| 0.2 | Éditeur à plages complet, aperçu annuel des congés / fériés / vacances, sauvegarde |
| 0.3 | ThermoPlan : option « S'applique selon les occupants » |
| 1.0 | Images définitives, traductions relues, publication GitHub et Homey App Store |

## 13. Points à vérifier sur la box

- Format exact des fichiers iCalendar du ministère (dates de début et de fin des vacances, jour de reprise exclu).

## Évolution 0.2.0 — reprise de GestPresence

GestPresence (`fr.chris.gestpresence` 2.0.0) faisait doublon avec UserPlan : il est remplacé. Repris dans UserPlan :

- l’interface (Aperçu avec mode général, compteurs, « Appliquer maintenant », cartes utilisateur avec pastilles à toucher et frises 0 h – 24 h ; onglet Utilisateurs en accordéon ; onglet Réglages avec la clé API) ;
- le **mode général** Automatique / Bureau / Vacances et le **mode par utilisateur** Automatique / Bureau / Vacances / Télétravail (priorité : exception > mode général > mode utilisateur > programme) ;
- l’activation de la programmation par utilisateur ;
- les variables Flow par utilisateur.

Non repris : les « jours types » Télétravail / Bureau / Libre de GestPresence (remplacés par les plages de télétravail et de sorties, plus souples) et le widget de tableau de bord (ajouté en 0.3.0).

## Évolution 0.3.0 — widget « Statut maison »

Widget de tableau de bord Homey : en-tête (mode général, compteurs), une ligne par personne (initiales, prochain changement, icônes Télétravail / Présence / Sommeil). Toucher une icône force l’état inverse jusqu’au prochain changement programmé ; toucher une icône forcée revient au programme. Réglages : en-tête, prochain changement, seulement le télétravail, toucher autorisé. API du widget : `GET /status`, `POST /users/:id/force` ; mise à jour en direct par `homey.api.realtime('statusChanged')`.
