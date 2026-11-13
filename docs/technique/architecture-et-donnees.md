# BARAFOR — architecture et données

## Runtime

Le dépôt utilise Next.js 16, React 19, TypeScript, Drizzle et un adaptateur de stockage compatible SQLite/D1. Le runtime VPS visé est Next.js standalone dans Docker, derrière Traefik sur KVM4 ; les données SQLite persistent hors conteneur. La configuration Sites historique référence D1 (`DB`) et R2 (`BUCKET`) dans `.openai/hosting.json`. PostgreSQL n'est pas le choix MVP actuel.

## Emplacements à connaître

| Sujet | Code ou document |
| --- | --- |
| Interface et parcours | `app/page.tsx`, `app/boutique/`, `app/components/` |
| Comptes et autorisations | `app/api/auth/`, `app/lib/local-auth.ts`, `app/lib/permissions.ts` |
| Synchronisation et événements | `app/api/sync/`, `app/api/events/`, `app/lib/sync.ts` |
| Schéma, migrations, runtime | `db/schema.ts`, `drizzle/`, `server/` |
| Paiement | `app/lib/geniuspay.ts`, `app/api/billing/`, `app/api/webhooks/geniuspay/` |
| Déploiement | `deploy/kvm4/`, `MIGRATION_BAARA_AWEMA_CLOUD.md` |
| Tests | `tests/`, `e2e/`, `docs/testing/` |

Les sessions HttpOnly, mots de passe dérivés côté serveur, isolation par boutique et contrôle des rôles sont présents dans le code. Les flux hors ligne utilisent une file d'événements et un contrôle de version ; ne pas promettre l'absence de pertes ou de doublons sans essais multi-appareils et terrain. Les endpoints santé, sauvegarde et restauration doivent faire partie d'une recette d'exploitation.

## Vérifications avant production

`npm ci`, `npm run check`, `npm run test:e2e`, puis `npm run db:migrate` dans l'environnement cible selon le guide. Node `>=24.16.0` est exigé par `package.json`. Ne jamais copier secrets ou données de commerçants dans Git. Vérifier sauvegardes/restaurations, migration D1 vers SQLite, isolation inter-boutiques, OAuth Google et webhook GeniusPay dans leurs environnements réels.

Source de vérité pour le lancement : [STATUS.md](../../STATUS.md) et [migration](../../MIGRATION_BAARA_AWEMA_CLOUD.md), pas les anciennes consignes locales conservées à titre historique.
