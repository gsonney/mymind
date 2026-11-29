# mymind

Gestionnaire de mind maps personnel, local et soigné. Une carte = un fichier JSON ; les versions s'appuient sur Git.

## Installation

Prérequis : Node.js ≥ 22.

```bash
npm ci
cp .env.example .env
npm run dev            # http://localhost:3333
```

Autres commandes : `npm test` (Japa), `npm run test:client` (Vitest), `npm run test:e2e` (Playwright), `npm run typecheck`, `npm run lint`.

Pour les tests de bout en bout, définir `PW_CHROMIUM` si le navigateur Playwright n'est pas celui attendu
(`/opt/pw-browsers/chromium` est utilisé à défaut s'il existe).

## Dossier des cartes (`MAPS_DIR`)

Les cartes sont stockées dans `maps/` (un fichier `.json` par carte). La variable d'environnement `MAPS_DIR`
permet d'utiliser un autre dossier, par exemple un dépôt Git dédié :

```bash
MAPS_DIR=~/mes-cartes npm run dev
```

## Raccourcis clavier

| Touche | Action |
|---|---|
| Tab | Créer un enfant et l'éditer |
| Entrée | Créer un frère après et l'éditer (sur la racine : un enfant) |
| F2 ou frappe d'un caractère | Éditer le texte (la frappe remplace le texte) |
| Entrée / Échap en édition | Valider / annuler |
| Maj+Entrée en édition | Retour à la ligne |
| ← → ↑ ↓ | Naviguer entre les nœuds |
| Suppr / Retour arrière | Supprimer le nœud et ses descendants |
| Espace | Replier / déplier |
| Alt+↑ / Alt+↓ | Monter / descendre parmi les frères |
| Ctrl/Cmd+Z, Ctrl/Cmd+Y (ou Maj+Z) | Annuler / rétablir |
| Ctrl/Cmd+S | Enregistrer une version |
| Ctrl/Cmd+0 | Centrer la carte |

Glisser-déposer à la souris : sur un nœud pour en faire un enfant, entre deux frères pour réordonner.

## Versions (Git)

La sauvegarde automatique écrit le fichier de la carte ; seul « Enregistrer une version » (Ctrl/Cmd+S) fait un commit,
limité au fichier de la carte. Le dépôt utilisé est celui qui contient `MAPS_DIR` (il faut qu'il existe, avec
`user.name` et `user.email` configurés) ; les hooks Git du dépôt s'exécutent normalement. Le panneau « Versions »
liste l'historique, permet de prévisualiser une version en lecture seule puis de la restaurer (annulable avec Ctrl/Cmd+Z).
Si le dossier n'est pas dans un dépôt Git, les versions sont désactivées.

## Partage

Le menu « ⋯ » de la barre du haut permet d'exporter la carte courante en JSON et d'importer un fichier JSON
(il devient une nouvelle carte). Il suffit donc d'échanger le fichier pour partager une carte.
