# mymind — conception

Date : 2026-11-28 · Statut : en revue · Les points marqués *Décision* ont été tranchés par Claude après relecture et restent à valider.

## 1. Intention

Un gestionnaire de mind maps **personnel**, pour organiser ses idées et ses projets. Inspiration : MindMeister, mais **l'esthétique passe avant tout**. Deux choses de MindMeister à garder absolument : l'**édition au clavier** et l'**historique**.

Les cartes vivent **dans le dépôt Git** (un JSON par carte) : versionnées avec le reste, partageables en envoyant le fichier.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (v1)**
- Une carte belle à regarder dès la première ouverture, dans les deux thèmes.
- Créer et réorganiser une carte entière sans lâcher le clavier.
- Annuler / rétablir sans limite pratique pendant la session.
- Enregistrer des versions (commits Git), parcourir la frise, prévisualiser et restaurer une version.
- Plusieurs cartes, gérées depuis une liste.
- Import / export JSON.

**Non-objectifs (v1)** : comptes, collaboration temps réel, hébergement, mobile, notes sur les nœuds, icônes, liens transversaux, recherche, mode focus, export PNG, `git push` depuis l'app.

**Anti-objectifs** (échec même si « ça marche »)
- Une carte qui saute ou se réorganise de façon brutale quand on ajoute un nœud.
- Une interface chargée de boutons qui vole la vedette à la carte.
- Perdre une modification (fermeture d'onglet, crash) : la sauvegarde doit être automatique et sûre.
- Un rendu « outil générique » : boîtes grises, traits droits, polices système.

## 3. Contraintes

- Usage local : un serveur sur la machine de l'utilisateur, ouvert dans un navigateur de bureau récent (Chrome, Firefox, Safari).
- Stack choisie par l'utilisateur : **AdonisJS + Vue 3 via Inertia**, TypeScript partout.
- Les cartes sont des fichiers JSON lisibles et « diffables » dans Git.
- Interface et textes en français.
- Polices servies en local (pas de dépendance réseau à l'exécution).

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Adonis + Vue (Inertia), serveur local** — *retenue* | Git piloté côté serveur, fiable ; tous navigateurs ; stack préférée | Un serveur à lancer |
| B. Vue seule + File System Access + isomorphic-git | Rien à lancer | Chrome/Edge seulement, permission redemandée à chaque session, Git dans le navigateur fragile |
| C. Vue seule + API GitHub | Accessible partout | Jeton, réseau obligatoire, sauvegardes lentes, un commit par sauvegarde |

Choix de l'utilisateur : **A**, pour un historique Git solide et sa stack.

Placement des nœuds envisagé : automatique / libre / automatique avec retouches. Choix de l'utilisateur : **placement automatique** (le glisser ne sert qu'à changer de parent ou d'ordre).

Direction visuelle : quatre styles comparés (Aurore, Organique, Structuré, Encre), puis un mélange. Choix de l'utilisateur : **boîtes + branches effilées + halo néon**, thèmes **Nuit** et **Jour**, avec bascule.

## 5. Ce qui est décidé

### 5.1 Architecture

- **Serveur Adonis** : sert l'app Inertia, expose une petite API JSON pour les cartes et les versions, lit/écrit les fichiers, appelle `git` (via `simple-git` ou `child_process`, au choix du builder).
- **Client Vue** : toute la logique d'édition (arbre, sélection, annulation, disposition, rendu). Le serveur ne connaît que des documents entiers.
- Dossier des cartes : `MAPS_DIR` (variable d'environnement), par défaut `./maps` à la racine du dépôt. Les opérations Git s'exécutent dans le dépôt qui contient `MAPS_DIR`.

### 5.2 Format de fichier

Un fichier par carte : `maps/<slug>.json`. Le **nom de fichier est figé à la création** (renommer change le titre, pas le fichier, pour garder l'historique Git continu).

```json
{
  "format": 1,
  "title": "Projet mymind",
  "createdAt": "2026-11-28T10:00:00Z",
  "updatedAt": "2026-11-28T10:05:00Z",
  "root": {
    "id": "n_8f3k2",
    "text": "Projet mymind",
    "children": [
      { "id": "n_a1", "text": "Design", "side": "right", "collapsed": false,
        "children": [ { "id": "n_a2", "text": "Thèmes", "children": [] } ] }
    ]
  }
}
```

- `id` : court, unique dans la carte, stable.
- `side` : uniquement sur les enfants directs de la racine (`"left"` / `"right"`). Attribué **à la création** au côté le moins chargé (*décision : celui dont la hauteur disposée est la plus faible ; à égalité, la droite*), puis conservé : c'est ce qui empêche les branches de changer de côté quand la carte grandit. Ni la suppression ni l'ajout d'autres branches ne le recalculent. Un nœud qui devient enfant direct de la racine par glisser-déposer prend le côté où il est déposé ; un nœud déplacé ailleurs perd son `side` et hérite de la branche (et de la couleur) de son nouveau parent.
- `collapsed` : optionnel, `false` par défaut.
- Pas de position ni de couleur stockée : tout est calculé.
- JSON indenté sur 2 espaces, clés dans un ordre stable, pour des diffs Git lisibles.
- À l'import, un fichier invalide est refusé avec un message clair.

### 5.3 Disposition automatique

- Carte horizontale : racine au centre, branches de premier niveau à droite ou à gauche selon `side`, descendants vers l'extérieur.
- Arbre « rangé » : chaque sous-arbre occupe une bande verticale égale à la somme de ses enfants ; le parent est centré verticalement sur ses enfants.
- Espacements de départ (mêmes que la maquette validée) : 64 px entre racine et branche, 40 px entre niveaux suivants, 34 px de pas vertical entre feuilles, 24 px de respiration entre sous-arbres frères.
- Taille des boîtes mesurée sur le texte réel ; texte sur plusieurs lignes au-delà de ~260 px de large (Maj+Entrée insère un retour à la ligne).
- Un nœud replié masque ses descendants et affiche un petit compteur de descendants.
- Chaque changement anime les nœuds et les branches vers leur nouvelle position (~200 ms, ease-out). Aucune animation si `prefers-reduced-motion`.

### 5.4 Rendu et identité visuelle

Référence : maquette validée par l'utilisateur, dans `docs/superpowers/specs/assets/maquette-nuit-jour.html` (code de rendu SVG réutilisable) et `maquette-nuit-jour.png`. Seuls les thèmes **Nuit** et **Jour** sont retenus ; « Brume » est écarté.

- Rendu **SVG** avec des composants Vue maison (pas de bibliothèque de graphes).
- **Branches effilées** : formes pleines en courbe de Bézier, ~11 px au départ de la racine → ~3,6 px à l'arrivée ; ~4,2 px → ~1,4 px au niveau suivant.
- **Tout en boîte** : racine en pastille à dégradé (bleu-violet → violet), boîtes de branches arrondies (rayon 10), boîtes de feuilles plus discrètes (rayon 8).
- **Couleur par branche de premier niveau**, héritée par tous ses descendants. Palette cyclique de 6 couleurs par thème (4 validées en maquette, 2 à ajouter dans le même esprit).
- **Halo néon** : flou gaussien de la forme fusionné sous elle, appliqué aux branches, à la racine et aux boîtes de premier niveau.
- **Thème Nuit** : fond dégradé radial `#1c2352` → `#090c1a` ; couleurs `#7c8cff`, `#3ee0c5`, `#ff7fa8`, `#ffc35c` ; boîtes translucides teintées (remplissage 16 %, bord à 90 %) ; texte clair ; halo fort.
- **Thème Jour** : fond `#ffffff` ; couleurs `#5b6cff`, `#12b8a0`, `#f0507e`, `#f2a516` ; boîtes de branche pleines, texte blanc ; feuilles blanches bordées de couleur ; halo doux.
- Thème : suit le système par défaut ; un bouton bascule Nuit/Jour ; choix mémorisé localement. Toutes les couleurs passent par des variables (tokens), l'interface autour de la carte aussi.
- Typographie : **Space Grotesk** (racine, branches, titres d'interface), **Inter** (feuilles, texte courant).
- Sélection : anneau lumineux de la couleur de la branche. Édition : champ de saisie en place, à la taille de la boîte.

### 5.5 Écran

```
┌──────────┬───────────────────────────────────────────────┐
│ Cartes   │  Projet mymind          ◐  ⟲ Versions  ⋯      │
│ ───────  │                                               │
│ • Projet │                                               │
│   Idées  │            (canevas plein écran)              │
│   Voyage │                                               │
│          │                                               │
│ + Nouvelle│                              [ − 100 % + ⌖ ] │
└──────────┴───────────────────────────────────────────────┘
```

- **Barre latérale** des cartes (repliable) : liste triée par dernière modification, création, renommage, duplication, suppression (avec confirmation intégrée à la page).
- **Barre du haut** discrète : titre éditable, bascule de thème, bouton Versions, menu ⋯ (importer, exporter JSON).
- **Canevas** : zoom molette/pincement, déplacement par glisser du fond ou Espace+glisser, contrôle de zoom et « centrer » en bas à droite.

### 5.6 Clavier

| Touche | Action |
|---|---|
| Tab | Créer un enfant et l'éditer |
| Entrée | Créer un frère après et l'éditer (sur la racine : créer un enfant) |
| F2 ou frappe d'un caractère | Éditer le texte (la frappe remplace le texte) |
| Entrée / Échap en édition | Valider / annuler l'édition |
| Maj+Entrée en édition | Retour à la ligne |
| ← → ↑ ↓ | Naviguer : vers le parent / l'enfant selon le côté, frère précédent / suivant |
| Suppr / Retour arrière | Supprimer le nœud et ses descendants (sélection passe au frère ou au parent) |
| Espace | Replier / déplier |
| Alt+↑ / Alt+↓ | Monter / descendre parmi les frères |
| Ctrl/Cmd+Z, Ctrl/Cmd+Y (ou Maj+Z) | Annuler / rétablir |
| Ctrl/Cmd+S | Enregistrer une version |
| Ctrl/Cmd+0 | Centrer la carte |

Glisser-déposer à la souris : sur un nœud pour en faire un enfant, entre deux frères pour réordonner, avec un indicateur de dépôt. Interdit de déposer un nœud dans sa propre descendance.

### 5.7 Annuler / rétablir

- *Décision* : chaque étape est un **instantané immuable du document entier** (plus sélection), pas une opération inverse. Simple et sûr ; les cartes sont petites.
- Une pile par carte, en mémoire, conservée quand on passe d'une carte à l'autre, perdue au rechargement de la page (jusqu'à 200 étapes).
- Chaque action utilisateur = une étape (une saisie validée, une création, un déplacement…), pas chaque frappe.
- Annuler restaure aussi la sélection.

### 5.8 Sauvegarde automatique

- Chaque modification déclenche un enregistrement du document entier, regroupé (~800 ms après la dernière modification).
- Écriture atomique côté serveur (fichier temporaire puis renommage).
- Indicateur discret « Enregistré » / « Enregistrement… » / erreur visible si l'écriture échoue.
- Enregistrement immédiat à la fermeture de l'onglet si une modification est en attente.
- *Décision* — **modification externe** (autre onglet, `git pull`, édition à la main) : le client envoie avec chaque `PUT` l'empreinte du fichier tel qu'il l'a chargé. Si le fichier sur disque a changé entre-temps, le serveur refuse (409) et l'app affiche un bandeau « Cette carte a changé ailleurs — Recharger / Garder ma version ». Rien n'est écrasé sans choix explicite.

### 5.9 Versions (Git)

- *Principe* : la sauvegarde automatique écrit le fichier (répertoire de travail « sale ») ; **seul « Enregistrer une version » fait un commit**. Créer, dupliquer, renommer ou supprimer une carte ne fait aucun commit (l'utilisateur garde la main sur Git). La confirmation de suppression précise si la carte n'a jamais été versionnée (donc irrécupérable).
- **Enregistrer une version** : demande un message (prérempli, ex. « Mise à jour de Projet mymind »), vide la sauvegarde en attente, puis `git add` + `git commit` **du seul fichier de la carte** (`git commit -- <fichier>`, sans toucher aux autres fichiers indexés). Identité Git : celle configurée dans le dépôt. « Rien n'a changé » = le fichier est identique à sa version dans `HEAD` : on le dit au lieu de faire un commit vide.
- **Frise des versions** (panneau latéral) : `git log` du fichier, avec date relative et message.
- **Prévisualiser** : clic sur une version → la carte de cette version s'affiche en lecture seule, avec un bandeau « Version du … — Restaurer / Fermer ».
- **Restaurer** : remplace le contenu courant par celui de la version (étape annulable, sauvegardée automatiquement). Pas de `git revert` ni de réécriture d'historique.
- Si le dossier n'est pas dans un dépôt Git, les fonctions de version sont désactivées avec une explication ; le reste marche.
- Pas de `push` dans la v1.

### 5.10 API serveur (indicative)

- `GET /api/maps` — liste (slug, titre, date de modification).
- `GET /api/maps/:slug` · `PUT /api/maps/:slug` · `POST /api/maps` · `DELETE /api/maps/:slug` · `POST /api/maps/:slug/duplicate`.
- `GET /api/maps/:slug/versions` · `GET /api/maps/:slug/versions/:sha` · `POST /api/maps/:slug/versions` (commit avec message).
- Les slugs sont validés (pas de `..`, pas de séparateurs) pour rester dans `MAPS_DIR`.
- *Décision* : le serveur écoute **uniquement sur `127.0.0.1`** ; corps de requête limité à 5 Mo.
- La frise des versions et la prévisualisation lisent `git log -- <fichier>` et `git show <sha>:<chemin>`.

### 5.11 Qualité

- Logique pure côté client (opérations sur l'arbre, disposition, pile d'annulation) testée unitairement (Vitest).
- Côté serveur, tests fonctionnels de l'API et des opérations Git sur un dépôt temporaire (Japa).
- Quelques parcours de bout en bout (Playwright) : créer une carte au clavier, annuler, enregistrer une version, restaurer.

## 6. Laissé au builder

- Versions exactes d'Adonis, Vue, Inertia (dernières stables), outillage Vite.
- Bibliothèque Git (`simple-git` ou appels directs), gestion d'état (Pinia ou composables).
- Mesure du texte (canvas ou DOM), structure des composants, détails d'implémentation de l'animation.
- Les deux couleurs supplémentaires des palettes, les fines valeurs de halo, de rayon et d'ombre, tant que le rendu reste fidèle à la maquette.
- Génération des slugs et des identifiants.
