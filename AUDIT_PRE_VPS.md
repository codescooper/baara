# Audit de préparation de BARAFOR avant mise en ligne sur VPS

**Date de l'audit : 9 septembre 2026**  
**Verdict actuel : NO-GO pour une mise en ligne commerciale sur un VPS classique**

Le produit est suffisamment avancé pour poursuivre un pilote contrôlé, mais pas encore pour basculer sur un VPS sans travail d'architecture et d'exploitation. Le principal blocage est technique : BARAFOR utilise aujourd'hui Vinext, Cloudflare Workers et la base D1. Un serveur Linux avec Node.js et PostgreSQL ne peut pas exécuter cette version telle quelle.

## Résumé décisionnel

| Domaine | État | Décision |
| --- | --- | --- |
| Parcours métier | Bon pour pilote | Conserver et tester sur le terrain |
| Ergonomie et lisibilité | Renforcées | Valider avec 5 à 10 vrais commerçants |
| Authentification | Base sécurisée, incomplète | Ajouter vérification e-mail et mot de passe oublié |
| Paiement GeniusPay | Fondation prête | Bloqué sans clés sandbox et paiement complet testé |
| Abonnement à 10 000 FCFA | Écran et règles présents | Ne pas activer le blocage commercial avant test GeniusPay |
| Sécurité applicative | Correctifs critiques intégrés | Compléter CSP, journalisation et tests d'abus |
| Dépendances de production | 0 vulnérabilité connue | Surveiller la chaîne de build Vinext/Cloudflare |
| Données et synchronisation | Adaptées à un pilote simple | Risque de conflit entre deux appareils à traiter |
| Exploitation VPS | Non préparée | Conteneurs, TLS, sauvegardes, supervision et restauration requis |

## Ce qui a été renforcé pendant l'audit

- L'authentification BARAFOR est maintenant prioritaire. Les en-têtes d'identité de la plateforme d'hébergement ne peuvent plus ouvrir une boutique, sauf activation explicite de `BAARA_ALLOW_PLATFORM_AUTH=true`.
- Les droits administrateur ne dépendent plus d'une adresse e-mail codée en dur. Ils sont accordés uniquement aux identifiants définis dans `BAARA_ADMIN_USER_IDS`.
- La création de compte est limitée contre les tentatives automatisées et les sessions expirées sont nettoyées à la connexion.
- Le webhook GeniusPay traite désormais atomiquement l'événement, la transaction et l'abonnement, et prolonge correctement une période encore active.
- Des en-têtes HTTP de sécurité ont été ajoutés : anti-iframe, anti-détection MIME, politique de référent, restrictions de permissions, isolation de fenêtre et HSTS en HTTPS.
- Next.js, React et les dépendances exposées en production ont été mis à jour. `npm audit --omit=dev` retourne zéro vulnérabilité connue.
- Les écrans clés utilisent des libellés plus lisibles, des zones tactiles plus grandes et des instructions explicites.
- L'accueil initial est découpé en deux étapes courtes, avec progression visible et lecture vocale facultative.
- La caisse explique les trois actions à suivre. Les états vides du stock, du tableau de bord, des crédits et des dépenses orientent vers l'action suivante.
- Les fenêtres de saisie ont un vrai titre, une fermeture explicite, des aides courtes et ne se ferment plus par un clic accidentel à l'extérieur.

## Risques bloquants avant le VPS

### 1. Incompatibilité de l'architecture actuelle

Les routes serveur accèdent directement à `env.DB`, fourni par Cloudflare D1, et le point d'entrée utilise `cloudflare:workers`. Il faut choisir entre deux chemins :

1. garder Cloudflare Workers + D1 pour le pilote et utiliser le VPS plus tard ;
2. porter l'application vers un serveur Node.js standard et PostgreSQL avant le lancement VPS.

**Recommandation :** maintenir le pilote sur Cloudflare pendant la migration VPS. Pour le VPS, adopter Next.js/Node.js, PostgreSQL, un proxy TLS (Caddy ou Nginx), des migrations versionnées et des sauvegardes hors serveur.

### 2. Données concurrentes et risque d'écrasement

La boutique est sauvegardée sous forme d'un instantané JSON complet par propriétaire. Si la même boutique est ouverte sur deux téléphones, le dernier appareil qui synchronise peut écraser les changements de l'autre. Avant d'autoriser plusieurs appareils ou employés, il faut ajouter une version d'instantané avec contrôle de conflit, ou normaliser ventes, produits, dépenses et crédits dans des tables transactionnelles.

### 3. Authentification commerciale incomplète

Les mots de passe sont hachés et les sessions utilisent des cookies HttpOnly, mais il manque encore :

- la vérification de l'adresse e-mail ;
- le parcours « mot de passe oublié » ;
- un fournisseur d'e-mail transactionnel ;
- des tests d'intégration automatisés sur inscription, connexion, déconnexion, expiration et isolement de compte ;
- une politique de conservation et de suppression des comptes.

Sans ces éléments, l'assistance devra réinitialiser manuellement les comptes bloqués.

### 4. GeniusPay non validé de bout en bout

Le checkout et le webhook sont préparés, mais aucun paiement sandbox complet n'est encore prouvé. Il faut vérifier : succès, échec, annulation, double webhook, webhook en retard, renouvellement d'un compte actif et expiration. Le montant de 10 000 FCFA et l'identifiant du propriétaire doivent toujours être validés côté serveur.

Il faut aussi décider si l'offre est un paiement mensuel manuel ou un prélèvement récurrent. Le code actuel correspond à une activation mensuelle renouvelée à chaque paiement confirmé.

### 5. Exploitation et reprise après incident absentes

Avant le VPS, il faut disposer de :

- un `Dockerfile` reproductible et un environnement de préproduction ;
- une base PostgreSQL séparée avec utilisateur à privilèges minimaux ;
- TLS automatique, pare-feu, ports internes fermés et secrets hors du dépôt ;
- une route de santé, des logs structurés et des alertes sur erreurs, paiements et saturation ;
- des sauvegardes quotidiennes chiffrées hors du VPS ;
- un test réel de restauration ;
- une procédure de mise à jour, retour arrière et rotation des secrets.

### 6. Chaîne de développement

Les paquets exécutés en production ne présentent plus d'alerte connue. L'audit complet signale encore des alertes dans Vinext, Wrangler, Miniflare et Drizzle Kit. Elles concernent principalement le serveur et les outils de développement, mais elles restent à surveiller. Le serveur de développement ne doit jamais être exposé à Internet. Une mise à niveau majeure de Vinext ne doit être faite qu'après essai sur une branche dédiée.

## Audit UX pour des utilisateurs peu à l'aise avec le numérique

L'interface doit suivre une logique « une décision par écran » : mots simples, texte accompagné d'icônes, total toujours visible à la caisse, confirmation des actions importantes et réponse immédiate après chaque geste.

Les améliorations intégrées couvrent la taille des boutons, la lisibilité, les consignes, la progression et les états vides. La prochaine validation doit cependant se faire avec de vrais utilisateurs, sans leur expliquer l'application à l'avance.

Scénario de test terrain recommandé :

1. créer un compte seul ;
2. nommer sa boutique ;
3. ajouter un premier produit ;
4. enregistrer une vente payée en espèces ;
5. enregistrer un crédit client ;
6. retrouver puis solder ce crédit ;
7. fermer la journée ;
8. se déconnecter puis retrouver ses données.

Mesures à noter : temps par tâche, erreurs, demandes d'aide, mots incompris et endroits où la personne hésite plus de cinq secondes. Le lancement est acceptable si au moins 80 % des participants terminent les tâches 1 à 4 sans intervention.

## Plan de mise en ligne sans surprise

### Étape A — Stabiliser le pilote actuel

- valider les parcours sur mobile Android d'entrée de gamme et réseau lent ;
- configurer GeniusPay sandbox et exécuter toute la matrice de paiement ;
- ajouter vérification e-mail et récupération de mot de passe ;
- réaliser le test terrain avec 5 à 10 commerçants ;
- garder `BAARA_ENFORCE_BILLING=false` tant que les paiements ne sont pas prouvés.

### Étape B — Porter vers le VPS

- remplacer les dépendances Workers/D1 par l'adaptateur Node/PostgreSQL ;
- migrer le schéma et les données sur un environnement de préproduction ;
- ajouter conteneurs, proxy TLS, santé, logs, sauvegardes et supervision ;
- tester charge, coupure réseau, redémarrage, restauration et retour arrière.

### Étape C — Ouvrir progressivement

- activer d'abord 10 boutiques pilotes ;
- surveiller erreurs, synchronisation et paiements pendant une semaine ;
- corriger les blocages observés ;
- activer ensuite l'obligation d'abonnement, puis élargir par paliers.

## Conditions GO / NO-GO

Le GO VPS sera donné uniquement si :

- la cible Node/PostgreSQL est décidée et testée en préproduction ;
- un paiement GeniusPay complet et ses cas d'échec passent ;
- inscription, vérification, récupération et déconnexion passent ;
- aucune donnée d'une boutique n'est visible par une autre ;
- une sauvegarde a été restaurée sur un serveur vierge ;
- le service redémarre automatiquement après panne ;
- les alertes et logs sont consultables ;
- les tests terrain confirment que les tâches principales sont comprises ;
- les secrets de production sont différents de ceux de test ;
- le plan de retour arrière a été exécuté au moins une fois.

Tant qu'un de ces points critiques manque, BARAFOR doit rester en pilote contrôlé et ne pas être présenté comme un service commercial pleinement disponible.
