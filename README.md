# BARAFOR — Plateforme africaine de gestion des commerces

> Votre activité, bien gérée.

BARAFOR est une application de gestion pour les commerçants africains : caisse, stock, dépenses, crédits et reçus — accessible depuis un téléphone, même hors connexion.

## Fonctionnalités MVP

- **Caisse** — ventes rapides (espèces, mobile money), panier, reçu partageable
- **Stock** — catalogue produits, alertes seuil, ajustement +5, édition, suppression
- **Dépenses** — saisie rapide par catégorie, historique, édition
- **Crédits** — carnet numérique, versements, progression
- **Journal** — preuves immuables, recherche, références uniques
- **Reçus** — numéro, détail, partage (Web Share API), impression
- **Hors ligne** — service worker, localStorage, file d'attente d'événements
- **Sync cloud** — Cloudflare D1, synchronisation debounced
- **PWA** — manifest, installable, standalone
- **Comptes publics** — inscription, connexion, sessions sécurisées et données séparées par boutique
- **Connexion Google** — OpenID Connect sécurisé avec PKCE, comptes existants conservés et invitations bêta respectées
- **Abonnement** — activation BARAFOR Boutique à 10 000 FCFA/mois, prête pour GeniusPay
- **Landing page** — présentation publique responsive, tarif et appels à l’action

## Architecture

```
app/
  page.tsx              # Landing page publique
  boutique/             # Application de gestion protégée
  abonnement/           # Activation et statut de l’abonnement
  connexion/            # Connexion et création de compte BARAFOR
  types.ts              # Types TypeScript
  globals.css           # Styles (CSS custom properties + Tailwind)
  layout.tsx            # Layout racine (Manrope, metadata)
  components/           # Composants React
    BaaraApp.tsx        # Orchestrateur principal (SPA)
    Sidebar.tsx         # Navigation latérale
    Topbar.tsx          # Barre supérieure
    MobileNav.tsx       # Navigation mobile
    Dashboard.tsx       # Vue accueil
    Cashier.tsx         # Caisse
    Stock.tsx           # Gestion stock + modals
    Expenses.tsx        # Dépenses + modals
    Credits.tsx         # Crédits + modals
    Journal.tsx         # Journal des preuves
    PilotTools.tsx      # Outils (clôture, backup)
    HelpCenter.tsx      # Aide + support
    PilotDashboard.tsx  # Tableau de bord pilote
    Ecosystem.tsx       # Écosystème modules
    Languages.tsx       # Prototype traduction
    ReceiptModal.tsx    # Modal reçu
    Onboarding.tsx      # Configuration initiale
    Toast.tsx           # Notifications
    ErrorBoundary.tsx   # Gestion d'erreurs
  hooks/
    useBaaraState.ts    # État global + sync
    useCart.ts          # Panier + checkout
    useToast.ts         # Notifications
  lib/
    utils.ts            # Fonctions utilitaires
    sync.ts             # Sync cloud + queue hors ligne
api/
  auth/                 # Inscription, connexion et déconnexion publiques
  billing/              # Création du checkout GeniusPay
  webhooks/geniuspay/   # Confirmation signée et idempotente des paiements
  sync/route.ts         # GET/PUT snapshots
  events/route.ts       # GET/POST événements
  feedback/route.ts     # Feedback pilotes
db/
  schema.ts             # Comptes, données métier, abonnements et paiements
  index.ts              # getDb() helper
worker/
  index.ts              # Cloudflare Worker entry
```

## Démarrage

```bash
npm install
npm run dev
```

## Commandes

- `npm run dev` — développement local
- `npm run build` — build vinext
- `npm test` — tests
- `npm run lint` — ESLint
- `npm run typecheck` — vérification TypeScript stricte
- `npm run check` — lint, types, tests et build avant livraison
- `npm run db:generate` — générer les migrations Drizzle

## Technologies

- Next.js 16 + React 19
- Cloudflare Workers + D1
- Drizzle ORM
- Tailwind CSS 4
- vinext (Cloudflare)
- TypeScript 5.9

## Déploiement

Le déploiement cible est **Cloudflare Workers** avec D1. La configuration est dans `.openai/hosting.json`.

- BARAFOR utilise ses propres comptes protégés par mot de passe en local et en production.
- Les secrets GeniusPay restent exclusivement dans l’environnement serveur ; voir `.env.example`.
- Les identifiants Google restent exclusivement dans l’environnement serveur ; voir `MIGRATION_BAARA_AWEMA_CLOUD.md`.
- Les données métier sont isolées avec l’identifiant serveur du compte actif.

## Licence

Propriétaire — codescooper
