# Plateforme de gestion des projets de fin d'études (PFE)

Plateforme web qui dématérialise tout le processus des PFE d'un établissement d'enseignement supérieur : proposition et validation des sujets, candidatures, affectations, dépôt des documents, programmation des soutenances, rapport de soutenance et archivage.

> Projet de fin d'études de Alaa Errahmane.

## Ce que fait la plateforme

| Profil | Fonctionnalités |
|---|---|
| **Étudiant** | Parcourir et rechercher les sujets validés, candidater (jusqu'à 5), suivre ses candidatures, consulter son projet et son encadrant, déposer son mémoire et son rapport de plagiat, consulter sa soutenance, recevoir des notifications |
| **Enseignant** | Proposer 2 à 3 sujets, suivre leur validation, examiner les candidatures, accepter ou refuser, déposer l'autorisation de soutenance, consulter ses soutenances (encadrant ou jury), déposer le rapport quand il préside le jury |
| **Administrateur** | Valider les sujets, superviser les affectations et les exporter (PDF, Excel), suivre les dossiers, gérer salles, créneaux et jurys, programmer les soutenances sans conflit, archiver, piloter avec le tableau de bord, gérer les comptes, consulter le journal d'audit |

## Technologies

Node.js 22 et Express 5 · MongoDB 7 (Mongoose) · React 19 et Vite · Argon2id, sessions serveur, protection CSRF · zod (validation) · Vitest et Supertest (tests) · Docker, Caddy (HTTPS automatique), ClamAV.

## Démarrage rapide (développement, Windows)

Prérequis : Node.js 20 ou plus, Docker Desktop, Git.

```powershell
# 1. Base de données de développement
docker run -d --name pfe-mongo-dev --restart unless-stopped -p 127.0.0.1:27017:27017 -v pfe-mongo-dev:/data/db mongo:7

# 2. Configuration : copier backend/.env.example en backend/.env, puis le compléter
cd backend
npm install
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # valeur de SESSION_SECRET
npm run seed          # comptes et sujets de démonstration
npm run seed:demo     # dossiers de démonstration
npm run dev           # API sur http://localhost:5000

# 3. Dans un autre terminal
cd frontend
npm install
npm run dev           # application sur http://localhost:5173
```

Comptes de démonstration (mot de passe `Pfe@Dev2026!Test`) : `admin@univ.test`, `k.benali@univ.test`, `imane.taleb@etu.univ.test`. Les e-mails (lien d'activation) s'affichent dans le terminal de l'API.

## Tests

```powershell
cd backend
npm test                # tous les tests (498)
npm run test:security   # la campagne de sécurité
npx vitest run tests/acceptance.test.js   # le parcours complet d'un PFE
cd ../frontend
npm run lint ; npm run build
```

## Déploiement

Un seul serveur, avec Docker : `docker-compose.yml`, guide pas à pas dans [`docs/deployment.md`](docs/deployment.md) (HTTPS automatique, MongoDB à droits minimaux, antivirus, sauvegardes, création du premier administrateur, import des listes).

## Sécurité en bref

Sessions serveur à cookie `__Host-` HttpOnly · mots de passe Argon2id · verrouillage après échecs · permissions centralisées, ressources d'autrui invisibles (404) · validation stricte de toute entrée, anti-injection · dépôts PDF contrôlés (type réel, structure, contenu actif, antivirus) · règles métier garanties par la base de données (index uniques) · CSP, HSTS, CORS restreint · journal d'audit non modifiable · serveur qui refuse de démarrer avec une configuration dangereuse. Détail : [`docs/security-test-matrix.md`](docs/security-test-matrix.md).

## Documentation

| Document | Contenu |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | Architecture, modèle de données, états, choix de conception, limites |
| [`docs/guide-etudiant.md`](docs/guide-etudiant.md), [`guide-enseignant.md`](docs/guide-enseignant.md), [`guide-administrateur.md`](docs/guide-administrateur.md) | Guides d'utilisation |
| [`docs/acceptance-test.md`](docs/acceptance-test.md) | Procès-verbal de recette |
| [`docs/deployment.md`](docs/deployment.md) | Mise en production |
| [`docs/security-checklist.md`](docs/security-checklist.md), [`security-test-matrix.md`](docs/security-test-matrix.md) | Sécurité |
| [`docs/accessibility-checklist.md`](docs/accessibility-checklist.md) | Accessibilité |
| [`docs/demo-soutenance.md`](docs/demo-soutenance.md) | Scénario de démonstration |

## Organisation du dépôt

```
backend/    API (src/ : config, models, services, routes, middleware, scripts) et tests/
frontend/   application React (src/ : pages, components, api, styles)
ops/        Caddyfile, initialisation MongoDB, sauvegarde et restauration
docs/       documentation et modèles CSV (docs/templates)
```