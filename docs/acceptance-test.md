# Procès-verbal de recette (tests d'acceptation)

Plateforme de gestion des PFE : vérification des exigences du cahier des charges.
Environnement : ____________ (développement / répétition Docker / serveur)   Date : ____ / ____ / ______
Testeur : ____________________

Comptes (mot de passe de démonstration `Pfe@Dev2026!Test`) : administrateur `admin@univ.test`, enseignant `k.benali@univ.test`, étudiant `imane.taleb@etu.univ.test`.
Données : `npm run seed` puis `npm run seed:demo`.

| N° | Exigence (cahier des charges) | Vérification | Résultat attendu | OK / KO |
|---|---|---|---|---|
| **3.1** | **Comptes et données** | | | |
| 1.1 | Trois profils, chacun avec son espace | Se connecter successivement avec les 3 comptes | Menus et pages différents pour chaque rôle | |
| 1.2 | Comptes liés aux listes existantes | Administrateur : Comptes > Créer les comptes manquants | Aucun doublon ; seuls les étudiants et enseignants de la liste ont un compte | |
| 1.3 | Un rôle n'accède pas à l'espace d'un autre | Étudiant : saisir `/admin` dans l'adresse | Retour à l'espace de l'étudiant | |
| **3.2** | **Sujets** | | | |
| 2.1 | Un enseignant propose 2 à 3 sujets avec une fiche complète | Enseignant : Mes sujets > nouveau sujet (titre, description, problématique, objectifs, technologies, nombre d'étudiants) | Sujet créé en « brouillon » ; un 4e sujet est refusé | |
| 2.2 | Statuts : brouillon, soumis, en vérification, à modifier, validé, refusé, clôturé | Soumettre un sujet ; l'administrateur le traite | Le statut change à chaque étape | |
| 2.3 | L'administrateur valide, refuse (motif obligatoire) ou demande des modifications | Administrateur : Sujets > ouvrir un sujet soumis | Les trois actions existent ; le refus sans motif est impossible | |
| 2.4 | Seuls les sujets validés sont visibles des étudiants | Étudiant : Catalogue | Aucun brouillon, refusé ou en cours de vérification | |
| **3.3** | **Consultation et candidatures** | | | |
| 3.1 | Recherche par titre, domaine, technologie, enseignant | Étudiant : taper un mot de chaque type dans la recherche | Résultats cohérents, sans tenir compte des accents | |
| 3.2 | Fiche détaillée d'un sujet | Cliquer sur un sujet | Description, objectifs, technologies, encadrant, places restantes | |
| 3.3 | Candidature avec motivation, suivi de l'état | Postuler à un sujet avec un message ; ouvrir Mes candidatures | Candidature « en attente » avec le message | |
| 3.4 | Règles : candidatures incompatibles refusées | Postuler deux fois au même sujet ; postuler au-delà de 5 candidatures | Message d'erreur clair en français | |
| 3.5 | Retrait d'une candidature | Retirer une candidature en attente | Statut « retirée » | |
| **3.4** | **Candidatures et affectations** | | | |
| 4.1 | L'enseignant consulte les candidatures par sujet et par statut | Enseignant : Candidatures, filtrer | Liste des étudiants intéressés | |
| 4.2 | Acceptation et refus | Accepter une candidature, en refuser une autre | Statuts mis à jour ; l'étudiant est notifié | |
| 4.3 | Places disponibles, un seul projet par étudiant | Accepter au-delà de la capacité ; accepter un étudiant déjà affecté | Refus avec message | |
| 4.4 | L'étudiant voit son projet et son encadrant | Étudiant : Mon projet | Sujet, encadrant, date d'affectation | |
| **3.5** | **Suivi par l'administration** | | | |
| 5.1 | Vue globale, recherche d'un étudiant | Administrateur : Affectations | Liste, recherche par nom ou numéro | |
| 5.2 | Étudiants affectés / non affectés, sujets sans candidature | Onglets et filtres de la page | Les trois situations sont distinguées | |
| 5.3 | Vérification des incohérences | Bouton de contrôle de cohérence | Rapport (aucun problème, ou liste précise) | |
| 5.4 | État récapitulatif filtrable, export PDF et Excel | Filtrer par groupe, exporter les deux formats | Fichiers ouvrables, colonnes du cahier des charges | |
| **3.6** | **Documents** | | | |
| 6.1 | L'enseignant dépose l'autorisation de soutenance | Enseignant : Documents | Document enregistré, étudiant notifié | |
| 6.2 | L'étudiant dépose le mémoire et le rapport de plagiat, après l'autorisation | Étudiant : Mes documents (essayer avant l'autorisation) | Refus avant, dépôt possible après | |
| 6.3 | Seuls les PDF valides sont acceptés | Déposer un fichier texte renommé .pdf | Refus : « format non accepté » | |
| 6.4 | Date de dépôt, auteur, historique des remplacements | Remplacer le mémoire | Deux versions listées, téléchargeables | |
| 6.5 | Tableau de suivi : dossiers complets / incomplets, document manquant précisé | Administrateur : Dossiers | Chaque dossier indique ce qui manque ; relance possible | |
| **3.7** | **Soutenances** | | | |
| 7.1 | Lieux, créneaux, enseignants éligibles au jury | Administrateur : Salles et jurys | Ajout, modification, désactivation ; deux créneaux ne se chevauchent pas | |
| 7.2 | Programmation impossible sans les 3 documents | Programmer un étudiant au dossier incomplet | Étudiant non proposé dans la liste | |
| 7.3 | Jury de 3 enseignants, président autorisé | Programmer ; essayer le même enseignant deux fois | Refus ; seuls les présidents autorisés sont proposés | |
| 7.4 | Conflit de salle, de jury, d'encadrant | Programmer deux étudiants au même créneau | Message de conflit détaillé, choix grisés | |
| 7.5 | Informations enregistrées et consultables | Étudiant : Ma soutenance ; enseignant : Soutenances | Date, heure, lieu, jury visibles ; observations internes cachées à l'étudiant | |
| 7.6 | Notifications | Cloche de l'étudiant, de l'encadrant, d'un membre du jury | « Soutenance programmée » avec date, heure, lieu | |
| **3.8** | **Rapport de soutenance** | | | |
| 8.1 | Dépôt par le président du jury ou l'administrateur | Président : Soutenances > Déposer le rapport | Dépôt accepté ; un simple membre n'a pas le bouton | |
| 8.2 | Auteur et date du dépôt | Journal d'audit | Ligne « Rapport de soutenance déposé » avec l'auteur | |
| 8.3 | Statuts : programmée, réalisée, rapport déposé | Planning des soutenances | Les trois états apparaissent | |
| 8.4 | Consultation par les utilisateurs autorisés | Télécharger le rapport (administrateur, encadrant, jury) ; essayer en étudiant | Autorisés : téléchargement ; étudiant : refusé | |
| 8.5 | Archivage du dossier final | Administrateur : Archiver | Dossier dans Archives avec ses 4 documents, non modifiable | |
| **3.9** | **Tableau de bord** | | | |
| 9.1 | Tous les indicateurs | Administrateur : Tableau de bord | Étudiants, enseignants, sujets (proposés/validés/refusés/publiés), candidatures, affectés/non affectés, projets en cours, dossiers complets/incomplets, soutenances, rapports | |
| 9.2 | Actions en attente | Même page | Liste avec liens, mise à jour après chaque action | |
| 9.3 | Listes, filtres, recherche, export | Pages Affectations, Dossiers, Soutenances, Archives | Filtres fonctionnels ; export des affectations | |
| **Qualité** | **Sécurité, accessibilité, déploiement** | | | |
| Q.1 | Mots de passe, verrouillage, session | 5 mauvais mots de passe de suite | Compte verrouillé temporairement | |
| Q.2 | En-têtes de sécurité, cookie protégé | Outils du navigateur (F12) | CSP, cookie HttpOnly (Secure sous HTTPS) | |
| Q.3 | Utilisation au clavier, sur téléphone | Parcours sans souris ; affichage 375 px | Tout reste utilisable | |
| Q.4 | Tests automatiques | `npm test` dans `backend` | Tous les tests passent | |
| Q.5 | Sauvegarde et restauration | `ops/backup.sh` puis `ops/restore.sh` | Données retrouvées | |

Conclusion : ☐ Conforme   ☐ Conforme avec réserves (lister)   ☐ Non conforme

Réserves : ________________________________________________

Signature : ______________________