# BAARA — architecture, données et risques techniques

## Architecture actuelle

L'interface est un composant client React dans `app/page.tsx`, servi par Vinext sur Cloudflare Workers via Sites. `app/globals.css` porte les styles. Le projet utilise Node.js >=22.13, React 19, Next 16, Vinext et Drizzle pour générer les migrations SQLite.

Le site privé fournit l'identité via les en-têtes « Sign in with ChatGPT ». Les routes API appellent `getChatGPTUser()` et rejettent les appels non authentifiés. La base D1 déclarée `DB` dans `.openai/hosting.json` contient trois tables :

- `user_snapshots` : un JSON d'état par `owner_id` ; boutique, produits, dépenses, ventes et crédits.
- `transaction_events` : journal attribué au compte, avec type, référence, montant, métadonnées et horodatage.
- `pilot_feedback` : messages des pilotes et statut de traitement.

Le navigateur conserve aussi `baara-data:<e-mail>` dans `localStorage`. Après chargement, il récupère le snapshot distant puis renvoie l'état complet au serveur après une modification. Le service worker `public/sw.js` existe, mais le modèle de conflits et les garanties hors connexion n'ont pas été démontrés.

## API et contrôle d'accès

| Route | Méthodes | Autorisation |
| --- | --- | --- |
| `/api/sync` | GET, PUT | Compte authentifié ; lecture/écriture du snapshot du propriétaire. |
| `/api/events` | GET, POST | Compte authentifié ; lecture de ses événements, insertion d'une preuve. |
| `/api/feedback` | POST | Compte authentifié. |
| `/api/feedback` | GET, PATCH | Adresse `codescooper@gmail.com` vérifiée côté serveur. |

L'interface du cockpit masque aussi son entrée aux autres utilisateurs, mais la protection décisive est celle de la route API.

## Limites à corriger avant un pilote commercial

1. **Écriture non atomique** : une vente modifie le snapshot et crée ensuite un événement séparé. L'un peut réussir et l'autre échouer. Une « preuve à synchroniser » est affichée, mais aucune file de reprise des événements n'est implémentée.
2. **Concurrence** : le snapshot complet est remplacé à chaque PUT ; deux appareils peuvent écraser leurs changements respectifs. Il manque version, révision et résolution de conflits.
3. **Hors ligne** : le cache local est relu après une réponse de `/api/sync` sans snapshot ; si l'API est inaccessible à la première ouverture, l'utilisateur peut rester sans ses données malgré le cache.
4. **Journal** : le serveur crée une référence et horodate les événements, mais les contenus sont déclarés par le client ; il ne s'agit pas d'un registre inviolable ni d'une preuve de paiement externe. La liste est limitée aux 100 dernières lignes.
5. **Annulation** : le stock est rétabli en retrouvant le produit par son nom, ce qui peut être ambigu si un nom change ou se répète.
6. **Restauration** : contrôle de format minimal, sans validation complète du schéma ni résolution de conflits avec les données courantes.
7. **Indicateurs** : le chiffre d'affaires additionne les ventes du snapshot sans filtrage par jour, malgré l'intitulé « aujourd'hui » ; le bénéfice est approximatif.
8. **Tests** : `tests/rendered-html.test.mjs` vient du starter et attend encore l'ancien écran de chargement. Le script `npm test` n'est donc pas une recette pertinente du produit.
9. **Sécurité du pilote** : le rôle propriétaire est lié à une adresse e-mail codée dans l'API. Il faut un modèle de rôles avant d'ouvrir une plateforme indépendante.

## Migration VPS envisagée, non réalisée

Le portage évoqué prévoit une base PostgreSQL, des comptes BAARA indépendants, une application conteneurisée, HTTPS et sauvegardes automatisées. Le dépôt actuel contient toujours les dépendances Sites, D1 et l'authentification ChatGPT ; aucun déploiement VPS n'est attesté. La migration nécessite aussi une stratégie de reprise des données D1 et une validation de sécurité avant ouverture externe.
