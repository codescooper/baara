# BARAFOR — feuille de route de finalisation du MVP

**Base de référence : 7 octobre 2026**
**Décision actuelle : présentation client autorisée, bêta fermée autorisée sous conditions, production commerciale non encore autorisée.**

## 1. Définition du MVP terminé

Le MVP BARAFOR est terminé lorsqu'un propriétaire peut, sur un téléphone Android courant et avec une connexion instable :

1. créer et récupérer son compte ;
2. créer sa boutique et inviter un collaborateur ;
3. ajouter un produit avec photo ou emoji, prix, coût, stock et QR permanent ;
4. vendre par recherche ou scan QR, produire un reçu permanent et mettre le stock à jour ;
5. enregistrer dépenses et crédits, puis comprendre chiffre d'affaires, coût et bénéfice ;
6. gérer les droits, les suspensions et l'historique de l'équipe ;
7. partager un tableau de santé en lecture seule ;
8. sauvegarder, restaurer et retrouver ses données sans mélange entre boutiques ;
9. payer l'activation mensuelle de 10 000 FCFA dans GeniusPay, avec une preuve serveur ;
10. utiliser le domaine permanent `https://baara.awema.cloud`, avec sauvegarde et retour arrière opérationnels.

Le MVP n'est pas déclaré terminé sur la seule base d'un build réussi. Il faut aussi une restauration prouvée, une impression réelle, une recette de paiement sandbox et sept jours de bêta sans anomalie bloquante.

## 2. Périmètre fermé

### Inclus avant le GO MVP

- landing page et parcours guidé ;
- inscription sur invitation, connexion, déconnexion et récupération de mot de passe ;
- connexion Google configurée et testée ;
- boutique, catalogue, photos/emoji, caisse, stock, dépenses, crédits et clôture ;
- QR produit permanent, impression A4 et rouleau 40 × 30 mm ;
- reçu public permanent et impression 58 mm ;
- propriétaire, responsable, caisse, vendeur, stock, réception et technicien ;
- droits permanents et temporaires, suspension et journal d'audit ;
- finances sensibles réservées au propriétaire ;
- retours bêta et tableau partagé en lecture seule ;
- synchronisation avec détection de conflit et fonctionnement dégradé hors ligne ;
- abonnement BARAFOR Boutique à 10 000 FCFA via GeniusPay ;
- déploiement automatisé KVM4, TLS, santé, journaux, sauvegarde et retour arrière.

### Reporté après le MVP

- module Réparation/SAV complet ;
- catalogue de modules activables et BARRA+FORT sur devis ;
- fidélité, livraison, commandes fournisseurs et multi-boutiques ;
- traduction/voix avancée et recommandations prédictives ;
- prélèvement récurrent automatique si GeniusPay ne le garantit pas dans le parcours retenu ;
- passage immédiat à PostgreSQL : SQLite persistant convient au MVP mono-instance, sous réserve de sauvegardes et de tests de charge. PostgreSQL sera réévalué après les mesures terrain.

## 3. État de départ vérifié

| Domaine | État au 7 octobre 2026 | Décision |
| --- | --- | --- |
| Tests automatisés | 66/66 réussis | Socle accepté |
| Parcours métier | Vente, stock, dépenses, crédits, QR, reçu, équipe et finances validés | Accepté pour bêta |
| Sites bêta | Accessible en HTTPS | Maintenir pendant la migration |
| KVM4 de secours | `barafort.awema.cloud` répond et `/api/health` retourne `ok` | Infrastructure de base disponible |
| Domaine cible | `baara.awema.cloud` ne résout pas encore | Bloquant production |
| Google | Code présent, activation réelle non testée | Recette dédiée requise |
| GeniusPay | Adaptateur et protections présents, paiement sandbox réel non testé | Bloquant abonnement |
| E-mail | Aucun envoi transactionnel réel prouvé | Bloquant autonomie utilisateur |
| Impression | Aperçus générés, matériel réel non testé | Bloquant terrain QR |
| Dépendances | Deux alertes `npm audit --omit=dev` de sévérité haute (`sharp`, `source-map-js`) | Corriger ou documenter avant GO |

## 4. Plan d'exécution

### Phase 0 — Geler la référence de recette — 7 octobre — terminée

**Livrables**

- rapport de recette complet ;
- suite de 66 tests au vert ;
- compte `codescooper@gmail.com` remis à zéro pour le test de bout en bout ;
- données des autres bêta-testeurs conservées ;
- périmètre MVP fermé par le présent document.

**Critère de sortie :** toute nouvelle idée non bloquante est inscrite dans l'après-MVP et ne retarde pas la bêta.

### Phase 1 — Fermer les écarts produit P0/P1 — terminée le 8 octobre

**Résultat vérifié :** les cinq écarts UX sont corrigés, le domaine canonique est déclaré dans l'application et les exemples d'environnement, les dépendances de production ne présentent plus de vulnérabilité connue, et la suite compte désormais 68 tests réussis. L'ancienne adresse `barafort.awema.cloud` reste volontairement dans la configuration de préproduction jusqu'à la bascule DNS de la phase 2.

**Travaux**

1. ajouter l'unité `panier` et une unité personnalisée ;
2. signaler clairement que le téléphone du crédit est obligatoire et montrer un exemple ;
3. masquer le raccourci `Ajouter un produit` lorsque le profil n'a pas le droit catalogue ;
4. remplacer la 404 anglaise d'un tableau révoqué par une page BARAFOR en français ;
5. définir `metadataBase` avec l'origine publique ;
6. mettre à jour ou contraindre les dépendances corrigeant `sharp` et `source-map-js` ;
7. harmoniser tous les textes et variables autour du domaine canonique `baara.awema.cloud` ;
8. ajouter un test automatique pour chaque correction.

**Critères de sortie — atteints**

- lint, TypeScript, build et tests réussissent ;
- `npm audit --omit=dev` ne contient aucune vulnérabilité haute non acceptée par écrit ;
- zéro anomalie P0 ou P1 ouverte dans le rapport de recette.

### Phase 2 — Rendre le KVM4 exploitable — 8 au 11 octobre

**Travaux**

1. créer l'enregistrement DNS `A baara -> 187.124.167.106` ;
2. obtenir et vérifier le certificat TLS ;
3. définir `baara.awema.cloud` comme origine publique de l'application et des QR ;
4. conserver `barafort.awema.cloud` et Sites comme filet de sécurité pendant la bascule ;
5. confirmer le déploiement automatique de `main`, le healthcheck HTTPS et le retour arrière ;
6. vérifier les volumes persistants SQLite et photos ;
7. exécuter une sauvegarde chiffrée puis une restauration sur une instance vierge ;
8. documenter l'opérateur, les journaux, la rotation des secrets et l'incident type.

**Critères de sortie**

- `https://baara.awema.cloud/api/health` répond `200` depuis Internet ;
- un commit de test est déployé automatiquement puis contrôlé ;
- une version défectueuse est refusée ou remise en arrière ;
- une sauvegarde est restaurée et ses totaux sont comparés à la source.

### Phase 3 — Terminer identité, e-mail et paiements — 10 au 13 octobre

**E-mail et comptes**

- choisir un fournisseur transactionnel ;
- envoyer réellement l'activation d'un sous-compte et la récupération de mot de passe ;
- ajouter expiration, anti-abus, message de succès et journal de délivrance sans stocker le lien en clair ;
- vérifier inscription, doublon d'e-mail, mot de passe erroné, lien expiré et session révoquée.

**Google**

- créer le client OAuth pour `baara.awema.cloud` ;
- configurer les secrets uniquement sur le KVM4 ;
- tester création sur invitation, connexion existante, refus sans invitation et retour interne.

**GeniusPay sandbox**

- configurer les trois secrets sandbox ;
- tester succès, échec, annulation, double webhook, webhook tardif et renouvellement ;
- confirmer le montant serveur de 10 000 FCFA et l'identité de la boutique ;
- garder le blocage d'abonnement désactivé jusqu'à signature de la matrice.

**Critères de sortie**

- un utilisateur bloqué récupère seul son compte ;
- Google ne contourne jamais l'invitation bêta ;
- seul un webhook GeniusPay authentique active l'abonnement ;
- aucun secret n'apparaît dans Git, les journaux ou le navigateur.

### Phase 4 — Recette migration et matériel — 12 au 14 octobre

**Migration**

1. exporter une copie D1 ;
2. importer comptes, boutiques, produits, ventes, membres, QR, reçus et photos dans une copie KVM4 ;
3. comparer les nombres, identifiants, montants et URL publiques ;
4. répéter la procédure une seconde fois à partir d'une base vierge ;
5. préparer le gel final et l'import du delta.

**Matériel**

- imprimer une planche A4 et scanner au moins dix QR découpés ;
- imprimer une série 40 × 30 mm et vérifier densité, marge et détachement ;
- imprimer trois reçus 58 mm avec longueurs de panier différentes ;
- valider depuis deux téléphones Android, dont un d'entrée de gamme.

**Critères de sortie**

- 100 % des identifiants QR et reçus testés restent accessibles ;
- aucun coût ou bénéfice n'est exposé dans une page publique ;
- les trois formats sont lisibles par les téléphones du terrain ;
- l'import est reproductible et sa durée est connue.

### Phase 5 — Bêta terrain fermée — 15 au 21 octobre

**Population**

- 3 à 5 boutiques ;
- au moins un propriétaire et un sous-compte par boutique ;
- secteurs variés, dont commerce courant et électronique/réparation ;
- support WhatsApp et formulaire de retour intégré.

**Scénario minimum par boutique**

1. inscription sans aide ;
2. création de boutique ;
3. ajout de cinq produits ;
4. impression et scan d'un QR ;
5. dix ventes et un reçu retrouvé ultérieurement ;
6. une dépense, un crédit et un versement ;
7. création puis suspension d'un sous-compte ;
8. clôture, déconnexion, reconnexion et usage sur un second appareil ;
9. un retour envoyé dans l'application.

**Mesures quotidiennes**

- temps jusqu'à la première vente ;
- taux de tâches terminées sans aide ;
- erreurs de quantité et conflits de synchronisation ;
- nombre de ventes, scans, reçus et retours ;
- demandes d'assistance par boutique ;
- disponibilité, erreurs serveur et durée des sauvegardes.

**Seuils de réussite**

- au moins 80 % des testeurs terminent inscription, produit et première vente sans intervention ;
- vente courante en moins de 30 secondes après apprentissage ;
- aucune perte ou contamination de données ;
- aucun défaut P0 pendant sept jours consécutifs ;
- tout défaut P1 a un contournement documenté et une correction planifiée sous 24 heures.

### Phase 6 — Stabilisation et décision GO/NO-GO — 22 au 24 octobre

**Travaux**

- corriger uniquement les P0/P1 issus du terrain ;
- rejouer la recette ciblée et les 66 tests, plus les nouveaux tests ;
- répéter sauvegarde/restauration et retour arrière ;
- importer le delta final après une fenêtre de gel annoncée ;
- mettre à jour le rapport de recette et signer la décision.

**GO MVP commercial uniquement si**

- DNS, TLS, santé et déploiement automatique sont au vert ;
- zéro P0/P1 non accepté ;
- sept jours sans perte ou mélange de données ;
- restauration, impression et migration sont prouvées ;
- e-mail, Google et GeniusPay ont chacun leur recette signée avant activation ;
- secrets sandbox et production sont séparés ;
- support et procédure de retour arrière sont disponibles.

Sinon, BARAFOR reste en bêta fermée sur le dernier environnement stable.

## 5. Organisation du code et des environnements

- `main` est la seule branche déployable sur le KVM4 ;
- chaque correction utilise une branche courte `codex/<sujet>` et revient dans `main` après tests ;
- aucun développement long ne se fait directement sur le serveur ;
- `barafort.awema.cloud` sert de préproduction/filet de sécurité pendant la bascule ;
- `baara.awema.cloud` devient l'origine canonique de production ;
- la version Sites reste disponible le temps de vérifier la migration, puis passe en lecture de secours ;
- aucune évolution post-MVP ne rejoint `main` avant la décision GO/NO-GO.

## 6. Responsabilités

| Responsable | Décisions et livrables |
| --- | --- |
| Produit BARAFOR | périmètre, priorité P0/P1, messages, validation finale |
| Technique | code, tests, migration, déploiement, sauvegardes, sécurité |
| Terrain | recrutement, observation sans guider, matériel et collecte des mesures |
| Support | WhatsApp, qualification des retours, délai de réponse et contournements |
| GeniusPay / fournisseurs | identifiants, sandbox, délivrabilité e-mail et preuves externes |

## 7. Registre des décisions

- Le domaine canonique retenu est `baara.awema.cloud` ; `barafort.awema.cloud` reste temporairement le filet de sécurité.
- SQLite persistant est retenu pour le MVP mono-instance ; PostgreSQL n'est pas un prérequis immédiat.
- Le module Réparation/SAV est un module après-MVP, même si ses profils et permissions sont déjà préparés.
- GeniusPay reste désactivé tant que la matrice sandbox n'est pas signée.
- Les nouvelles fonctions non bloquantes sont placées dans `ECOSYSTEM_ROADMAP.md` et ne modifient plus le périmètre MVP.
