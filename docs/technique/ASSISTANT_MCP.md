# Assistant du commerçant (MCP)

Un commerçant relie son assistant IA (Claude, ChatGPT…) à **une** boutique. L'assistant lit
et, si la personne l'a permis, écrit dans cette boutique, avec les droits de cette personne.

## Ce que voit le commerçant

1. Page **Assistants connectés** (`/assistant`, lien dans Aide) : l'adresse à coller dans
   l'assistant (`https://<site>/api/mcp`) et la liste des assistants reliés, avec un bouton
   « Déconnecter ».
2. L'assistant ouvre l'écran d'accord (`/assistant/autoriser`) : connexion BARAFOR si
   besoin, choix de la boutique, puis « Lecture seule » ou « Lecture et écriture ».
3. Le propriétaire voit aussi les assistants reliés par les membres de son équipe sur ses
   boutiques, et peut les couper.

## Où est le code

| Sujet | Fichier |
| --- | --- |
| Serveur MCP (JSON-RPC, sans session, réponses JSON) | `app/api/mcp/route.ts` |
| Les 18 outils | `app/lib/assistant/tools.ts` |
| Serveur d'autorisation OAuth 2.1 | `app/lib/assistant/oauth.ts` |
| Identité de l'assistant pendant un appel | `app/lib/assistant/acting-identity.ts` |
| Découverte | `app/.well-known/oauth-protected-resource/`, `app/.well-known/oauth-authorization-server/` |
| Enregistrement, accord, jetons | `app/api/oauth/register`, `app/api/oauth/authorize`, `app/api/oauth/token` |
| Écran d'accord, page des connexions | `app/assistant/autoriser/`, `app/assistant/` |
| Tables | `drizzle/0026_assistant_oauth.sql` |
| Tests | `tests/assistant-mcp.test.ts` |

## Principe : le même chemin que les téléphones

Les outils n'écrivent jamais directement dans la base. La route MCP résout le jeton en
« un compte + une boutique », ouvre un contexte (`runAsAssistant`) puis appelle **les
gestionnaires de route existants** (`/api/sync`, `/api/events`, `/api/sales`) dans le même
processus. `getChatGPTUser` et `getShopAccess` lisent ce contexte en premier. Conséquences :

- les droits par profil, la limite de correction de stock du profil Caisse, les reçus,
  l'historique des ventes et le journal sont ceux de ces routes, sans copie ;
- une écriture est « lire la copie de la boutique, la modifier comme le ferait
  l'application, la renvoyer avec sa version ». Si un téléphone a enregistré entre-temps, le
  serveur répond 409 et l'outil repart de la copie fraîche (4 essais) ;
- le téléphone qui envoie ensuite une copie plus ancienne reçoit lui aussi 409 et fusionne,
  comme entre deux téléphones.

Seul du code serveur peut ouvrir ce contexte : rien dans une requête ne peut le fixer. Un
assistant ne travaille que dans la boutique choisie à l'accord ; si le compte n'y a plus
accès (membre suspendu, boutique archivée), il n'obtient rien.

## Outils

Lecture : `boutique_info`, `resume_du_jour`, `bilan_periode`, `lister_produits`, `ventes_recentes`,
`lister_credits`, `lister_depenses`.

Écriture (connexion « Lecture et écriture » seulement) : `enregistrer_vente` (y compris à
crédit), `enregistrer_depense`, `ajuster_stock` (motif obligatoire), `creer_produit`,
`modifier_produit`, `enregistrer_versement`.

`bilan_periode` répond en un appel aux questions sur une semaine, un mois ou plus (jusqu'à
366 jours) : ventes, panier moyen, modes de paiement, meilleurs produits, dépenses par
catégorie, versements, activité par jour. Il lit l'historique des ventes du serveur, donc
aussi les ventes de plus de 31 jours. Sur un mois simulé de 333 ventes, la même question
demandait 12 pages de `ventes_recentes` (environ 69 000 jetons).

Le résultat estimé suit l'application : bénéfice brut moins les dépenses, hors catégorie
« Achats » (le coût des marchandises est déjà compté dans le coût des articles vendus).

Atelier de réparation (boutiques « Vente et réparation électronique », droit « Réparation /
SAV ») : `atelier_reparations` et `atelier_dossier` en lecture ; `atelier_deposer_appareil`,
`atelier_changer_statut` et `atelier_utiliser_piece` en écriture. Ils appellent la route
`/api/bej-reparations` : mêmes étapes permises, mêmes motifs obligatoires, même sortie de
stock, même encaissement à la restitution. Les contrôles de réception et de restitution
(checklists) restent à valider dans l'application : sans eux, l'assistant ne peut ni lancer
la réparation ni restituer. L'historique du dossier indique « via l'assistant … ».

Volontairement absents : annuler une vente, clôturer la journée, supprimer un produit,
équipe, abonnement, sauvegarde et restauration ; pour l'atelier, le catalogue des modèles et
des pièces et les checklists de contrôle.

Chaque opération porte le nom de l'assistant dans le journal (« via l'assistant … »). Les
prix d'achat et le résultat estimé ne sont donnés qu'au propriétaire.

## Sécurité

- OAuth 2.1 : code d'autorisation + PKCE S256 obligatoire, clients publics (pas de secret),
  enregistrement dynamique (RFC 7591), adresses de retour comparées à l'identique
  (HTTPS, ou `localhost` pour les assistants de bureau).
- Jeton d'accès : 1 heure. Jeton de rafraîchissement : 60 jours, remplacé à chaque usage ;
  un ancien jeton rejoué coupe la connexion. Codes et jetons stockés sous forme d'empreinte.
- L'accord exige une session BARAFOR et une requête venant du site lui-même (en-tête
  `Origin`). L'écran affiche le site qui demande l'accès.
- `/api/mcp` refuse les navigateurs d'un autre site (`Origin`) et limite chaque connexion à
  120 appels par minute (compteur en mémoire, par processus).
- En production, `BAARA_PUBLIC_ORIGIN` doit être défini : c'est l'adresse publiée aux
  assistants et l'audience des jetons.

## Limites connues

- Pas de clé d'idempotence fournie par l'assistant : si la réponse d'une écriture se perd
  et que l'assistant la rejoue, l'opération est enregistrée deux fois. Les consignes
  données à l'assistant lui demandent de vérifier avant de réessayer.
- Pas de « Client ID Metadata Documents » (préféré par la norme MCP 2025-11-25) : seul
  l'enregistrement dynamique est proposé.
- Non essayé avec les connecteurs réels de Claude et de ChatGPT : ils exigent une adresse
  HTTPS publique.

## Essayer en local

```bash
npm run dev
# puis, dans Claude Code :
claude mcp add --transport http barafor http://localhost:3000/api/mcp
```
