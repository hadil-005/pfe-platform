# Scénario de démonstration (environ 12 minutes)

## Préparation (la veille, puis 10 minutes avant)
    cd backend
    npm run seed
    npm run seed:demo
    npm run dev          (un terminal)        cd frontend ; npm run dev   (un autre terminal)
Ouvrir http://localhost:5173 dans trois fenêtres : normale (administrateur), privée (enseignant), une autre navigateur ou profil (étudiant).
Comptes (mot de passe `Pfe@Dev2026!Test`) : `admin@univ.test`, `k.benali@univ.test`, `imane.taleb@etu.univ.test`.
Plan B si l'application ne démarre pas : le test d'acceptation (`npx vitest run tests/acceptance.test.js`) montre le processus complet en 1 minute.

## Déroulé
| Min | Rôle | Action | Message à faire passer |
|---|---|---|---|
| 0 | | Schéma du processus (docs/architecture.md) | Un processus, trois acteurs, une plateforme |
| 1 | Administrateur | Tableau de bord | Vue globale et actions en attente |
| 2 | Enseignant | Mes sujets : créer et soumettre un sujet | 2 à 3 sujets, fiche complète |
| 3 | Administrateur | Sujets : vérifier et valider | Seuls les sujets validés sont publiés |
| 4 | Étudiant (Rayan) | Catalogue : recherche, fiche, candidature avec motivation | Règles : 5 candidatures, un seul projet |
| 5 | Enseignant | Candidatures : accepter | Places et affectation unique |
| 6 | Administrateur | Affectations : filtre, export Excel | État récapitulatif |
| 7 | Administrateur | Dossiers : Imane et Rayan complets, Meriem et Anis incomplets | Le document manquant est précisé |
| 8 | Administrateur | Programmer Imane (date du jour) ; refaire pour Rayan au même créneau | Les conflits sont détectés et expliqués |
| 9 | Étudiant (Imane) | Ma soutenance ; essai de remplacer le mémoire | Notifications ; dossier verrouillé |
| 10 | Enseignant (président) | Déposer le rapport | Statuts : programmée, réalisée, rapport déposé |
| 11 | Administrateur | Archiver ; page Archives ; Journal d'audit | Traçabilité complète |
| 12 | | Sécurité : `npm run test:security` (ou la matrice de sécurité) ; en-têtes dans F12 | Sécurité intégrée dès la conception |

## Questions probables
- *Pourquoi pas d'inscription libre ?* Cahier des charges : comptes liés aux listes de l'établissement.
- *Comment évitez-vous les doubles affectations simultanées ?* Index uniques en base : la règle tient même sous requêtes simultanées (test de concurrence).
- *Et si le serveur tombe ?* Sauvegardes nocturnes avec empreintes, restauration testée (`ops/restore.sh`).
- *Évolutions ?* Phase 2 : affectation assistée, planification optimisée, plagiat intégré (voir `docs/architecture.md`).