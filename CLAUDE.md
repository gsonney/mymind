# mymind — règles de travail

Gestionnaire de mind maps personnel, priorité absolue à l'esthétique.

## Git et commits
- Auteur et committer : `Gael Sonney <15902557+gsonney@users.noreply.github.com>`. Vérifier `git config user.name` / `user.email` en début de session et corriger si besoin.
- **Aucune ligne `Co-Authored-By` ni `Claude-Session`**, nulle part : commits, PR, code, docs.
- Messages de commit en français, à l'impératif, courts et précis.
- Descriptions de PR sans mention de l'outil ni lien de session.
- Fusion par « Squash and merge » sur GitHub (signature « Verified » côté GitHub).
- Ne jamais créer de PR sans demande explicite.

## Méthode
- Utiliser les skills Superpowers : brainstorming → spec → plan → exécution → vérification.
- Specs dans `docs/superpowers/specs/`, plans dans `docs/superpowers/plans/`.
- Multi-agents pour les tâches indépendantes (subagent-driven-development).

## Économie de tokens
- Lire seulement les parties utiles d'un fichier ; préférer `grep`/`sed -n` ciblés.
- Ne pas relire un fichier qu'on vient d'éditer.
- Prompts de sous-agents autonomes et courts : objectif, fichiers concernés, critère de fin. Pas de contexte superflu.
- Sous-agents sur un modèle léger pour les tâches mécaniques ; modèle fort pour design et revue.
- Réponses concises, sans récapitulatif redondant.

## Langue
- Échanges, docs et UI en français.
