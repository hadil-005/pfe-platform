# Architecture de la plateforme

## 1. Vue d'ensemble

```mermaid
flowchart LR
  U[Navigateur] -->|HTTPS| C[Caddy: site, en-têtes, certificats]
  C -->|/api| A[API Node / Express]
  A --> M[(MongoDB: compte à droits minimaux)]
  A --> V[ClamAV: analyse antivirus]
  A --> F[(Documents PDF: volume privé)]
  A --> S[Serveur SMTP: activation, réinitialisation]
```

Quatre composants, comme dans le cahier des charges : interface web (React), serveur applicatif (Express : toutes les règles métier), base de données (MongoDB), gestion documentaire et notifications. **Toutes les règles sont appliquées côté serveur** ; l'interface n'est qu'une aide.

## 2. Modèle de données (14 collections)

| Collection | Contenu |
|---|---|
| `students`, `teachers` | Listes de l'établissement (importées, jamais saisies par les utilisateurs) |
| `users`, `sessions` | Comptes (liés à une fiche), sessions serveur |
| `subjects` | Sujets et leur historique de statuts |
| `applications` | Candidatures (quota de 5 garanti par un index unique) |
| `assignments` | Affectations (un étudiant, un projet) |
| `documents` | Les 4 types de documents, avec toutes leurs versions et leur empreinte SHA-256 |
| `rooms`, `timeslots` | Lieux et créneaux de soutenance (sans chevauchement) |
| `defenses`, `teacherbookings` | Soutenances et réservations des enseignants (un enseignant, un créneau) |
| `notifications` | Notifications internes (effacées après 180 jours) |
| `auditlogs` | Journal d'audit : écriture et lecture seulement, même pour l'application |

## 3. États

```mermaid
stateDiagram-v2
  [*] --> brouillon
  brouillon --> soumis
  soumis --> en_verification
  en_verification --> valide
  en_verification --> refuse
  en_verification --> a_modifier
  a_modifier --> soumis
  valide --> cloture
```

```mermaid
stateDiagram-v2
  [*] --> programmee
  programmee --> annulee
  programmee --> realisee
  realisee --> rapport_depose
  programmee --> rapport_depose
  rapport_depose --> archivee
```

## 4. Choix de conception

- **Les règles sont garanties par la base de données**, pas seulement par le code : index uniques (un étudiant = une affectation, un enseignant = un créneau, une salle = un créneau, lien d'activation à usage unique). Deux requêtes simultanées ne peuvent pas les contourner (testé).
- **Pas de transactions** : chaque règle repose sur un index unique, une mise à jour conditionnelle atomique, ou une compensation. Le serveur refuse de démarrer si un index manque.
- **Accès aux ressources d'autrui : 404**, identique à « n'existe pas » : on ne révèle rien.
- **Comptes** : créés par l'administrateur à partir des listes de l'établissement ; pas d'inscription libre ; premier administrateur par ligne de commande.
- **Documents** : nom, emplacement et type décidés par le serveur ; stockage privé ; contrôle d'intégrité à chaque téléchargement ; les versions successives sont conservées.
- **Journal d'audit** : décisions, dépôts, refus d'accès, connexions échouées ; jamais de mot de passe ni de lien.

## 5. Limites connues et pistes d'évolution

| Limite | Piste |
|---|---|
| Un seul serveur (limiteur de requêtes en mémoire) | Redis pour plusieurs instances |
| La note et la décision restent dans le PDF du rapport | Champs structurés et statistiques |
| L'étudiant ne lit pas le rapport de soutenance | Autoriser la lecture (une ligne de configuration) |
| Notifications internes ; e-mail seulement pour l'activation et la réinitialisation | Notifications par e-mail |
| Phase 2 du schéma de départ : affectation assistée par IA, planification optimisée des jurys, détection de plagiat intégrée | Modules à ajouter au-dessus des services existants |
| Règles propres à l'établissement dans `backend/src/config` (semaine de travail, encadrant dans le jury, limites) | À valider avec l'administration |