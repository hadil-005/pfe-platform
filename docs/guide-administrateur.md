# Guide de l'administrateur

## Mise en route (une seule fois)
1. Le premier administrateur est créé en ligne de commande (`npm run create-admin`).
2. **Importer les listes** de l'établissement (étudiants, enseignants) : fichiers CSV (modèles dans `docs/templates`), commande `npm run import:records`. Toujours un essai à blanc d'abord ; rien n'est écrit s'il y a une erreur.
3. **Comptes > Créer les comptes manquants**, puis **Envoyer les liens d'activation**. Suivez les activations dans l'onglet « En attente ».
4. **Salles et jurys** : saisissez les salles, les créneaux horaires (sans chevauchement) et cochez les enseignants autorisés à siéger, et à présider, un jury.

## Valider les sujets
**Sujets** : chaque sujet soumis arrive ici. Ouvrez-le, passez-le **en vérification**, puis **validez**, **demandez des modifications** (commentaire obligatoire) ou **refusez** (motif obligatoire). Seuls les sujets validés sont publiés. Un sujet validé peut être **clôturé**.

## Suivre les affectations
**Affectations** : étudiants affectés, en attente, non affectés ; sujets sans candidature ; contrôle de cohérence ; **export Excel ou PDF** filtrable par formation, spécialité, groupe ou enseignant.

## Contrôler les dossiers
**Dossiers** : pour chaque étudiant affecté, les 3 documents et celui qui manque. Le bouton de **relance** notifie la bonne personne (une fois par 24 h). Vous pouvez retirer un document déposé par erreur (motif obligatoire, conservé dans l'audit).

## Programmer une soutenance
**Soutenances > Programmer** :
1. Choisissez l'étudiant (seuls ceux dont les 3 documents sont déposés sont proposés).
2. Date, créneau, salle ; les salles et enseignants déjà pris sont grisés.
3. Trois membres de jury et un président autorisé.
Les conflits (salle, jury, encadrant) sont détaillés. Vous pouvez **modifier** ou **annuler** une soutenance programmée ; tout le monde est notifié.

## Après la soutenance
1. **Marquer réalisée** (si la date est arrivée), ou le dépôt du rapport le fait.
2. **Déposer le rapport** (vous ou le président du jury), PDF.
3. **Archiver** : le dossier devient définitivement en lecture seule et apparaît dans **Archives** avec ses 4 documents.

## Piloter
**Tableau de bord** : tous les indicateurs et la liste des **actions en attente** avec des liens directs.
**Comptes** : recherche, activation, désactivation (coupe les sessions), envoi de liens.
**Journal d'audit** : qui a fait quoi, quand, avec quel résultat (lecture seule). Filtres par action, résultat, date et auteur.

## Sauvegardes
Automatiques chaque nuit (voir `docs/deployment.md`). Copiez-les ailleurs, et essayez régulièrement la restauration.