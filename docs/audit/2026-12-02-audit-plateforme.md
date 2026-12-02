# Audit de la plateforme BARAFOR — 2 décembre 2026

Objectif évalué : un commerçant gère sa boutique (caisse, stock, dépenses, crédits, reçus, QR) sur un téléphone Android modeste, avec une connexion instable, à un ou plusieurs appareils, sans perdre de données.

Méthode : relecture du code en trois axes (logique métier et argent ; hors ligne et synchronisation ; sécurité et droits), vérification de chaque défaut dans le code, puis contrôle en production en lecture seule (variables d'environnement par nom, photos produits en base). Les corrections sont dans la PR `claude/audit-plateforme`.

## Corrigé dans cette PR

| # | Gravité | Défaut | Correction |
|---|---|---|---|
| S1 | Bloquant | Deux téléphones de la même boutique : chaque envoi après la vente de l'autre ouvrait l'écran « choisir une version » ; choisir l'une effaçait les ventes et le stock de l'autre. | Fusion automatique à trois sources (`app/lib/merge.ts`) : dernière copie commune, cet appareil, serveur. Ventes, dépenses et crédits ajoutés des deux côtés gardés ; stock et versements fusionnés en écarts ; une annulation gagne ; seul le même champ modifié différemment des deux côtés reste un conflit. Rafraîchissement toutes les 30 s, au retour dans l'application et au retour du réseau. |
| S2 | Bloquant | Démarrage sans réseau (ou serveur indisponible) : écran « Créez votre boutique », rien n'était enregistré ni envoyé. | Dernière session et dernière version serveur gardées sur l'appareil ; la boutique s'ouvre depuis la copie locale et la synchronisation reprend seule. Effacées à la déconnexion et sur session expirée. |
| S3 | Bloquant | Le service worker servait la page d'accueil à la place de `/boutique` hors ligne et mettait en cache « d'abord » des réponses dynamiques. | `public/sw.js` v4 : `/boutique` et ses fichiers `_next/static` gardés pour l'ouverture hors ligne ; cache « d'abord » limité aux fichiers immuables ; aucune réponse `/api` en cache. |
| S4 | Important | Échec réseau, 5xx : aucune nouvelle tentative avant la saisie suivante. Session expirée : aucun message. | Nouvelles tentatives à 5 s, 15 s, 30 s puis 60 s ; message « session expirée » sur 401. |
| M1 | Important | Stock négatif possible (panier gardé après correction de stock), puis quantité et total négatifs en caisse. | Panier borné au stock courant à la validation, stock jamais sous zéro, carte produit désactivée à zéro. |
| M2 | Important | Une horloge de téléphone en avance bloquait toute la synchronisation (422 sur l'instantané). | Le serveur date lui-même une dépense venant du futur et garde la date qu'il a enregistrée pour une dépense existante. |
| M3 | Important | Annulation d'une vente en une touche, sans confirmation. | Confirmation avec numéro et montant. |
| M4 | Important | Clôture : « solde estimé » mélangeant espèces et Mobile money. | Détail espèces / Mobile money / crédit et « espèces attendues en caisse » ; enregistré dans la preuve de clôture. |
| M5 | Important | Crédit client sans lien avec la caisse : pas de baisse de stock, pas de chiffre d'affaires. | Mode de paiement « Crédit » en caisse (profils autorisés aux crédits) : vente normale + crédit client lié. |
| M6 | Mineur | Prix négocié tapé mais non appliqué : vente enregistrée au prix catalogue. | Validation bloquée tant qu'un prix modifié n'est ni appliqué ni annulé. |
| M7 | Mineur | Bénéfice de clôture faux pour gérant et caissier (coûts masqués). | Bénéfice joint à la clôture seulement pour le propriétaire. |
| A1 | Moyenne | Un caissier pouvait réécrire ou annuler un reçu public existant via `/api/receipts`. | Réécriture réservée aux profils autorisés à annuler ; sinon insertion seule. |
| A2 | Moyenne | Un vendeur sans droit de stock pouvait fixer n'importe quel stock. | Sans droit de stock, le serveur retire lui-même les quantités des nouvelles ventes. |
| A3 | Basse | `imageUrl` non validé (URL externe, chemin vers une autre route). | Seules les photos `/api/product-images/<uuid>` sont acceptées (prod : 3 photos, toutes conformes). |
| A4 | Basse | Webhook GeniusPay : déduplication sur un en-tête non signé ; une transaction payée pouvait repasser en attente. | Déduplication sur l'identifiant signé ; une transaction `completed` ne régresse plus. |

## Configuration de production

| # | Gravité | Constat | Action |
|---|---|---|---|
| C1 | Haute | `BAARA_TRUST_PROXY_IP` n'est pas à `true` sur KVM4 : la limite de tentatives ne bloque jamais le bon mot de passe (force brute possible). L'application n'est joignable que par Traefik (aucun port publié, pas de CDN), le dernier saut `X-Forwarded-For` est donc fiable. | Passer `BAARA_TRUST_PROXY_IP=true` dans `production.env` au prochain déploiement. |

## Reste à traiter (non corrigé ici)

- ~~**Instantané plafonné à 750 Ko**~~ — traité dans la PR `claude/ventes-hors-instantane` : toutes les ventes vont dans la table `shop_sales` (migration `0020_shop_sales`, reprise des ventes existantes) ; la copie de la boutique et le téléphone ne gardent que 31 jours (au plus 1 000 ventes, les deux derniers jours toujours entiers) ; l'historique plus ancien se lit page par page dans « Dernières ventes ». Les dépenses et crédits restent dans la copie : ils grossissent beaucoup moins vite, à surveiller.
- **Journal des événements** : pas de clé d'idempotence (doublons possibles au rejeu hors ligne), date d'envoi au lieu de la date de l'opération, erreurs 4xx rejouées indéfiniment. Nécessite une migration (`client_ref` unique).
- **Quota de stockage du téléphone** : un échec d'écriture locale reste silencieux.
- **Sécurité** : file globale de vérification des mots de passe (déni de service de connexion), lien d'accès d'un membre généré à tout moment par le propriétaire, `state` OAuth Google non lié à un cookie (Google désactivé en prod), cookie de session sans préfixe `__Host-`, pas de CSP ni HSTS, création de boutique sans invitation par des membres suspendus.
- **Métier** : ventes en kg/litre limitées aux entiers, fuseau horaire unique (UTC) pour les pays FCFA à UTC+1, remboursements de crédit absents de la clôture (pas d'historique daté des versements), prix et date des ventes d'un vendeur non recalculés côté serveur.
