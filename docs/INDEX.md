# Documentation et livrables BAARA

État de référence : **13 novembre 2026**. Ces notes décrivent le code au commit `ef60abb` et les livraisons rapportées dans la conversation. Elles ne constituent pas une validation terrain.

| Dossier | Livrable | Usage |
| --- | --- | --- |
| `docs/produit/` | [Vue d'ensemble](produit/BAARA-vue-ensemble.md) | Vision, modules, réalisé et prévu |
| `docs/technique/` | [Architecture et données](technique/architecture-et-donnees.md) | Reprise du développement et points de fiabilité |
| `docs/exploitation/` | [Pilote et déploiement](exploitation/pilote-et-deploiement.md) | Recette, accès, exploitation et projet VPS |
| `docs/presentation/` | [Brief porteur](presentation/brief-porteur.md) | Démonstration et messages à présenter |

Sources existantes à conserver : [plan MVP](../MVP_PLAN.md), [architecture de marque](../BRAND_ARCHITECTURE.md), [feuille de route](../ECOSYSTEM_ROADMAP.md). Le plan MVP initial contient des données et échéances de cadrage ; le code et le présent index priment pour l'état actuel.

## Repères vérifiables

- Application : `app/page.tsx`, styles `app/globals.css`.
- API : `app/api/sync/route.ts`, `app/api/events/route.ts`, `app/api/feedback/route.ts`.
- Schéma et migrations : `db/schema.ts`, `drizzle/0000_*.sql` à `0002_*.sql`.
- Configuration de l'hébergement actuel : `.openai/hosting.json`.
- Identité serveur : `app/chatgpt-auth.ts`.
- Dépôt GitHub privé : https://github.com/codescooper/baara.
- Démonstration privée : https://qr-shop-afrique.codescooper.chatgpt.site/.
