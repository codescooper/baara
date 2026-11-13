# BAARA

**Votre activité, bien gérée.** Application de gestion pour petits commerces et services, pensée pour un usage sur téléphone.

## État au 13 novembre 2026

Le prototype fonctionnel est publié sur [Sites](https://qr-shop-afrique.codescooper.chatgpt.site/) avec accès privé. Son code est dans le dépôt GitHub privé `codescooper/baara`. Le déploiement sur VPS évoqué dans les échanges n'a pas été réalisé. L'invitation d'un commerçant externe sur Sites a échoué car cette fonction n'était pas activée.

Le produit est adapté à une démonstration avec le compte propriétaire. Il nécessite une recette métier, des corrections de fiabilité et une authentification indépendante pour un pilote externe.

## Documentation

- [Index des livrables](docs/INDEX.md)
- [Produit et périmètre](docs/produit/BAARA-vue-ensemble.md)
- [Architecture, données et limites](docs/technique/architecture-et-donnees.md)
- [Pilote et déploiement](docs/exploitation/pilote-et-deploiement.md)
- [Brief de présentation au porteur](docs/presentation/brief-porteur.md)
- [Architecture de marque](BRAND_ARCHITECTURE.md)
- [Feuille de route de l'écosystème](ECOSYSTEM_ROADMAP.md)
- [Plan initial du MVP](MVP_PLAN.md) — historique ; certaines hypothèses ont changé depuis.

## Développement local

Node.js `>=22.13.0` : `npm ci`, puis `npm run dev`. La compilation utilise `npm run build` et le contrôle statique `npm run lint`. Les migrations SQLite sont définies dans `db/schema.ts` et générées avec `npm run db:generate`.

L'authentification et la base D1 de la version hébergée dépendent de Sites. Une exécution locale ne reproduit pas automatiquement l'identité et la base de production.
