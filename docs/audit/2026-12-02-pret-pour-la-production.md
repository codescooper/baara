# BARAFOR : ce qui manque pour être prêt pour la production (2 décembre 2026)

Version auditée : `main` à `e5966cc`, en production sur KVM4.

Méthode :
- relecture du code sur deux axes : sécurité et droits ; données, argent et synchronisation ;
- contrôle de KVM4 en lecture seule ;
- chaque défaut ci-dessous a été vérifié dans le code. Les suppositions non confirmées ont été écartées.

Cet audit complète celui du matin (`2026-12-02-audit-plateforme.md`), dont les corrections sont déjà déployées.

## Verdict

L'application est **utilisable en bêta encadrée** (invitations obligatoires, paiements coupés). Elle **n'est pas prête pour une ouverture large**, pour deux raisons :

- **Une panne du serveur ferait tout perdre.** Les sauvegardes et la clé qui permet de les déchiffrer sont sur le même disque que la production.
- **Des ventes peuvent rester bloquées sur un téléphone sans que personne le voie.** C'est le cas avec plusieurs caissiers, une connexion instable ou un choix de version.

Le cloisonnement entre boutiques est sain : aucune boutique ne peut lire ni écrire les données d'une autre.

## P0 : à corriger avant d'ouvrir à de vrais commerçants

| # | Domaine | Défaut | Conséquence concrète | Correction |
|---|---|---|---|---|
| P0-1 | Exploitation | Les sauvegardes et la clé `age` sont sur KVM4, sur le même disque que la production. KVM1 est hors service depuis le 28/11. | Disque perdu, serveur compromis ou erreur d'hébergeur : toutes les boutiques sont perdues. | Une copie chiffrée hors serveur chaque jour (stockage objet ou autre VPS). Clé privée gardée hors de KVM4. Test de restauration depuis l'extérieur. |
| P0-2 | Exploitation | Chaque déploiement crée une sauvegarde, et seules les 7 dernières sont gardées. Il y en a déjà eu 3 aujourd'hui. | Une journée avec plusieurs déploiements efface l'historique des jours précédents. Impossible de revenir à la veille d'une corruption découverte tard. | Rotation séparée : 7 quotidiennes, 4 hebdomadaires, 3 mensuelles. Les sauvegardes de déploiement ne comptent pas dans la rotation. |
| P0-3 | Exploitation | BARAFOR n'est pas dans la surveillance `awema-monitor`. Ce moniteur est d'ailleurs en échec permanent (KVM1, autres services). | Une panne de BARAFOR n'est vue par personne. Une alerte qui est toujours rouge n'alerte plus. | Ajouter `https://barafort.awema.cloud/api/health` au moniteur, sortir KVM1 des contrôles tant qu'il est hors service, et envoyer une notification à chaque passage au rouge. Ajouter une sonde externe au serveur. |
| P0-4 | Synchro | Les erreurs 422, 412 et 413 sont retentées indéfiniment, sans message (`useBaaraState.ts`, branche `catch`). | Exemple : un caissier fait hors ligne deux corrections de stock de +8 et +5. Le serveur refuse l'écart de 13 (plafond de 10). **Toutes ses ventes suivantes restent sur le téléphone.** | Une erreur 4xx est définitive : afficher le message et arrêter les nouvelles tentatives. Sur 412, recharger la page. Côté serveur, accepter les ventes et refuser seulement la correction fautive. |
| P0-5 | Synchro | La fusion peut donner un stock négatif (`merge.ts`, `numericDelta`), alors que le contrôle serveur part d'un stock planché à 0. | Deux caissiers hors ligne vendent chacun 16 unités d'un produit qui en a 20. Le stock fusionné vaut −12, le serveur refuse avec 422, et on retombe sur P0-4. | Même règle des deux côtés. Signaler la survente au lieu de bloquer. |
| P0-6 | Synchro | L'écran de conflit fait choisir toute une version. « Charger la version du cloud » n'a pas de confirmation (`SyncConflictBanner.tsx`). | Un seul prix modifié sur deux appareils, puis un appui sur ce bouton : les ventes hors ligne de la journée disparaissent. Leurs reçus QR et le journal existent pourtant déjà. | Partir de l'état fusionné et ne demander un choix que pour les champs en conflit. Confirmation obligatoire avant tout abandon de données. |
| P0-7 | Sécurité | Un vendeur ou un caissier peut réécrire un reçu public existant par la synchro, en reprenant son `qrToken` dans une « nouvelle » vente (`sync/route.ts`, `catalogStatements`). | Un reçu annulé ou remboursé redevient « Paiement enregistré, reçu vérifié par BARAFOR ». C'est une fraude possible. | Écrire les reçus seulement pour les ventes vraiment nouvelles, refuser un `qrToken` déjà utilisé, et ne jamais remettre `cancelled` à 0. |
| P0-8 | Légal | L'application n'a ni conditions d'utilisation, ni politique de confidentialité, ni mentions légales. | BARAFOR enregistre des noms et des téléphones de clients (crédits), ce qui est soumis aux lois sur les données personnelles (CDP Sénégal, ARTCI Côte d'Ivoire, etc.). C'est bloquant pour une offre commerciale. | Rédiger les trois pages et les lier depuis l'inscription. Le texte demande une relecture juridique. |

## P1 : à corriger dans le mois qui suit l'ouverture

| # | Défaut | Conséquence | Correction |
|---|---|---|---|
| P1-1 | Une sauvegarde arrive au serveur mais la réponse se perd : la fusion suivante repart de l'ancienne base. | Un réassort de +50 suivi d'une vente donne 109 au lieu de 59. Un crédit compte un versement deux fois. | Identifiant d'envoi stocké côté serveur : si l'envoi a déjà été appliqué, il sert de base. |
| P1-2 | Deux versements identiques faits sur deux appareils sont comptés comme un seul (`repaymentDelta`). | Deux versements de 5 000 FCFA donnent 5 000 payés au lieu de 10 000. | Garder la liste des versements (id, montant, date) au lieu d'un total. |
| P1-3 | Annuler une vente à crédit laisse le crédit lié ouvert (`BaaraApp.tsx`, `cancelSale`). | Le client doit toujours 15 000 FCFA après l'annulation. | Lier le crédit à la vente (`saleId`) et l'annuler avec elle. |
| P1-4 | Une annulation n'est pas définitive dans la copie ni dans les reçus. | Un renvoi avec `cancelled:false` remet la vente dans le chiffre d'affaires. | Côté serveur : annulé = déjà annulé OU annulé maintenant. |
| P1-5 | Identifiant de vente `BA-<milliseconde>`. | Deux caisses à la même milliseconde : une vente perdue, ou une erreur 500 en boucle à cause de l'index unique. | Ajouter un suffixe aléatoire. |
| P1-6 | Chaque synchro réécrit jusqu'à 1 000 reçus et 500 produits. | Avec un seul processus Node et SQLite synchrone, toutes les boutiques ralentissent dès qu'il y a de l'activité. | N'écrire que ce qui a changé. |
| P1-7 | Redirection ouverte après connexion : `return_to=/\evil.com` (`connexion/page.tsx`). | Hameçonnage crédible juste après une vraie connexion. | Utiliser `safeRelativeReturnPath`, qui existe déjà. |
| P1-8 | Blocage ciblé d'un compte : 4 adresses IP suffisent à le bloquer, même avec le bon mot de passe (`local-auth.ts`). | Un propriétaire peut être empêché de se connecter indéfiniment. | Ne jamais refuser un bon mot de passe à cause du seul compteur du compte. Regrouper les adresses IPv6 par /64. |
| P1-9 | Tout profil vendeur peut publier un reçu « vérifié » sans vente correspondante (`/api/receipts`), ou un événement « vente » libre dans le journal (`/api/events`). | Faux reçus (garantie, note de frais). Journal du propriétaire pollué. | Exiger que la vente existe dans `shop_sales` et que le total corresponde. |
| P1-10 | Chaque vente crée un audit « Stock ajusté ». | Les vraies corrections manuelles, celles qui révèlent un vol, sont noyées. | Retirer de l'audit la part de stock expliquée par les ventes. |
| P1-11 | Le cache du service worker ne change jamais de nom et accumule les fichiers de chaque version. L'application ne demande pas un stockage persistant. | Sur un Android saturé, le navigateur peut effacer tout le site, ventes non envoyées comprises. | Purger les anciens fichiers, versionner le cache et appeler `navigator.storage.persist()`. |
| P1-12 | Reliquats de l'audit du matin : journal d'événements sans clé d'idempotence ; échec silencieux du stockage local ; décimales kg/litre ; fuseau UTC+1 ; versements absents de la clôture ; CSP/HSTS ; cookie `__Host-`. | Voir `2026-12-02-audit-plateforme.md`. | Idem. |

## P2 : confort et durcissement

- Plus de 500 produits : les QR des produits suivants sont désactivés à chaque synchro.
- `baara.awema.cloud` est servi, mais toutes les connexions y échouent (origine différente). Rediriger ce domaine en 301 vers `barafort.awema.cloud`.
- Un propriétaire peut créer des comptes membres sans limite, ce qui contourne les invitations bêta.
- Le compteur de scans QR peut être gonflé par des requêtes anonymes.
- Le journal fait une jointure sur `lower(email)`, ce qui ignore l'index.
- Restaurer la sauvegarde d'une autre boutique ajoute ses ventes à l'historique pour toujours.
- Le fichier `owner-bootstrap.txt` et la variable `BAARA_BOOTSTRAP_INVITE_CODE` sont toujours sur le serveur. Les supprimer s'ils ne servent plus.
- Le déploiement automatique est désactivé, et le déploiement manuel n'est pas documenté. Écrire un runbook : déploiement, retour arrière, restauration.
- Les journaux sont limités à 3 × 5 Mo par conteneur, sans centralisation : un incident de plus de quelques jours ne laisse aucune trace.

## Points vérifiés et sains

- **Cloisonnement :** les 31 routes de l'API filtrent sur la boutique de la session.
- **Rôles :** les droits réservés au propriétaire ne peuvent pas être délégués.
- **Sessions :** nouveau jeton à chaque connexion ; sessions purgées à la réinitialisation et à la suspension.
- **Webhook GeniusPay :** signature HMAC, fenêtre de 5 minutes, dédoublonnage.
- **Photos produits :** taille bornée, type vérifié sur le contenu, quota.
- **Secrets :** aucun dans le dépôt. Le code de réinitialisation d'urgence n'est pas défini en production.
- **Serveur :**
  - SSH par clé uniquement ; pare-feu et fail2ban actifs ; aucune mise à jour de sécurité en attente.
  - Conteneur en lecture seule, exécuté par l'utilisateur `node`, limité à 512 Mo et 1 CPU.
  - Aucune erreur applicative sur 24 h ; disque à 50 %.
- **Sauvegarde locale :** chiffrée, avec un test de restauration et d'intégrité à chaque passage.

## Ordre de travail proposé

1. **Exploitation (P0-1 à P0-3).** Une demi-journée. Il faut choisir une destination hors serveur, et c'est la seule décision à prendre.
2. **Synchro et fraude (P0-4 à P0-7).** Une PR, avec des tests e2e multi-caissiers et hors ligne.
3. **Soldes justes (P1-1 à P1-5).** Une PR, avec une migration pour l'identifiant d'envoi et la liste des versements.
4. **Pages légales (P0-8).** Texte à fournir ou à faire relire.
5. **Le reste des P1,** puis les P2.
