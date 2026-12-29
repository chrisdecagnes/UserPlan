# Publier UserPlan 1.0.0

Dossiers du projet :

- `develop_user-plan` : version en cours de développement et de test (et les zips livrés) ;
- `install_user-plan` : dernière version installée sur la Homey ;
- `github_user-plan` : clone du dépôt GitHub (dernière version poussée) ;
- `publication_user-plan` : dernière version publiée (GitHub et Homey).

Deux paquets sont livrés pour chaque version :

- `userplan-<version>-github.zip` : le dépôt complet (sources, tests, banc d'essai, docs), sans `node_modules` ;
- `userplan-<version>-homey-store.zip` : uniquement ce que Homey installe (fichiers de `.homeyignore` exclus), sans `node_modules`.

## 1. Créer le dépôt GitHub (première fois seulement)

1. Sur github.com : **New repository**, nom **`UserPlan`**, propriétaire `chrisdecagnes`, **Public** (licence GPL-3.0, et `app.json` pointe vers https://github.com/chrisdecagnes/UserPlan), sans README ni licence (ils sont dans le zip).
2. Dans GitHub Desktop : **File → Clone repository** → `chrisdecagnes/UserPlan`, chemin local : le dossier `github_user-plan` du projet.

## 2. Pousser la version sur GitHub

1. Décompressez `userplan-1.0.0-github.zip`, ouvrez le dossier `UserPlan` qu'il contient, sélectionnez **tout son contenu** (Ctrl+A) et copiez-le dans `github_user-plan`, en remplaçant les fichiers. Pour voir `.github`, `.gitignore` et `.homeyignore` : **Affichage → Afficher → Éléments masqués**. Ne copiez pas de `node_modules`.
2. GitHub Desktop, onglet **Changes** : tout cocher, **Summary** : `UserPlan v1.0.0`, **Commit to main** puis **Publish branch** (ou **Push origin**).
3. Onglet **Actions** sur github.com : les tests se lancent (Node 18, 20, 22).
4. **Releases → Draft a new release** : tag `v1.0.0`, titre `UserPlan 1.0.0`, texte = `docs/RELEASE-1.0.0.md`. Joignez `userplan-1.0.0-homey-store.zip`.

## 3. Publier sur le Homey App Store

Décompressez `userplan-1.0.0-homey-store.zip` dans `publication_user-plan`, puis, **depuis le dossier `UserPlan` obtenu**, dans PowerShell :

```powershell
npm install
homey login
homey app validate --level publish
homey app publish
```

- `npm install` est indispensable (dépendance `homey-api`).
- Quand `homey app publish` propose d'augmenter la version, répondez **Non** : elle est déjà à 1.0.0.
- Sur [tools.developer.homey.app](https://tools.developer.homey.app) : la version arrive en **Test**. Vérifiez la fiche (description en 4 langues, images, captures), installez-la depuis le lien de test, puis **Submit for certification**.

### Images (règles du store)

- Image de l'app : photo « lifestyle » (pas l'icône sur un fond coloré), 250 × 175, 500 × 350, 1000 × 700. Montage de deux photos Unsplash, voir `docs/images-src/CREDITS.md`.
- Image du pilote : sur fond blanc, ce que représente l'appareil, distincte de l'image et de l'icône de l'app ; 75 × 75, 500 × 500, 1000 × 1000.
- Icône du pilote : différente de l'icône de l'app, traits seuls, fond transparent, 960 × 960.
- Aperçus du widget : 1024 × 1024, clair et sombre, fond transparent, formes simples, **sans texte et sans capture d'écran**.
- Sources SVG dans `docs/images-src`, export avec `npm run images`.

### Texte pour la certification (anglais)

> UserPlan gives each person in the house a "User" device with scheduled states: working from home, holidays (French public and school holidays), asleep and present, with manual exceptions and a house-wide mode. It is used on its own in Flows, and by my apps ThermoPlan and Global Scheduler (heating or plugs only when someone works from home).
>
> Permission `homey:manager:api` is used to read the Homey users (link a person to their Homey account and read their geolocation presence). UserPlan does not ask for a Homey API key and does not change the users' native presence or sleep states.

## 4. Après la publication

- Publiez **UserPlan avant** les versions de ThermoPlan (3.1.1) et de Global Scheduler (2.0.1) qui proposent de l'installer : leur bouton « Installer » ouvre https://homey.app/a/userplan.
- Versions suivantes : travaillez dans `develop_user-plan`, changez la version dans `.homeycompose/app.json` et `package.json`, ajoutez l'entrée dans `.homeychangelog.json` (fr, en, nl, de) et `CHANGELOG.md`, puis `npm run compose` et `npm test`.
