# Produit, UX et bêta

## 1. Parcours cœur du MVP

Le parcours cible est : inscription ou connexion, préparation de la boutique, ajout de produits, vente, reçu, mise à jour du stock, dépenses/crédits, lecture du résultat quotidien, gestion de l'équipe et sauvegarde.

**[Code et tests lus le 13 novembre 2026]** le dépôt couvre notamment :

- inscription, connexion, déconnexion, récupération et première activation d'un sous-compte ;
- boutique privée et séparation des données ;
- produits avec photo ou emoji, coût, prix, unité, stock et QR persistant ;
- caisse avec recherche, panier, paiement déclaré et prix négocié propre à la vente ;
- reçus publics durables, partage et impression ;
- dépenses, crédits, versements, clôture et journal ;
- tableau de bord avec chiffre d'affaires, coût d'achat et bénéfice pour le propriétaire ;
- équipe, suspension, profils, droits permanents et temporaires ;
- formulaire de retours bêta et tableau de santé partageable en lecture seule ;
- onboarding progressif, guides relançables et lecture vocale disponible selon le navigateur.

## 2. Profils et limites d'accès

Le propriétaire conserve la gestion complète, l'abonnement, les coûts d'achat, les bénéfices, l'équipe et les privilèges sensibles. Les autres profils sont construits à partir de droits délégables : responsable, caisse, vendeur, stock, réception et technicien.

Une caissière ne doit notamment pas :

- voir les coûts d'achat et bénéfices réservés au propriétaire ;
- gérer l'abonnement ou les privilèges sensibles ;
- créer librement des comptes ou contourner une suspension ;
- corriger fortement le stock sans motif ni limite ;
- modifier le prix catalogue pour négocier une vente.

Elle peut vendre à un autre prix dans le panier. Le reçu, le chiffre d'affaires et le bénéfice de la vente utilisent ce prix réel ; le catalogue reste inchangé.

## 3. QR et impression

- QR produit : identifiant permanent conservé lors des éditions ordinaires.
- Scan depuis la caisse : ajoute le produit au panier courant.
- Reçu : possède son propre QR public pour consultation ultérieure.
- Formats prévus : A4 à découper, rouleau d'étiquettes 40 x 30 mm et reçu thermique 58 mm.

**[Historique rapporté]** les aperçus et parcours logiciels ont été développés. **[Inconnu]** l'impression sur le matériel réellement disponible n'est pas prouvée. Cette validation terrain reste obligatoire.

## 4. Bêta-testeurs et apprentissages

Les retours de Yannick ont directement conduit à l'ajout du prix négocié à la caisse. D'autres besoins ont fait émerger les sous-comptes, le journal complet et le futur module Réparation/SAV.

Le module Réparation/SAV envisagé doit s'accorder au noyau existant : réception, diagnostic/audit, devis, pièces, facturation, rendez-vous, statut, livraison ou retrait. **[Décision]** le module complet reste après-MVP ; les profils et permissions nécessaires peuvent être préparés sans ouvrir un second système de données.

## 5. Test humain terrain

Le testeur doit recevoir un objectif, pas une suite de clics : « Créez votre boutique, ajoutez un produit, faites une vente Mobile money, retrouvez le reçu, déconnectez-vous puis reconnectez-vous. »

Mesurer :

- première hésitation et paroles exactes ;
- temps jusqu'à la première vente ;
- aide nécessaire ou non ;
- débordements, boutons invisibles et zones tactiles ;
- comportement après une coupure réseau ;
- compréhension du prix d'achat, du prix de vente et du bénéfice ;
- récupération du reçu et scan du QR ;
- création/suspension d'un sous-compte.

Seuil historique proposé : au moins 80 % des testeurs terminent inscription, produit et première vente sans intervention, aucune perte ou contamination de données et aucun défaut P0 pendant sept jours.

## 6. Ce qui est prouvé et ce qui ne l'est pas

- **[Test exécuté le 13 novembre]** 71 tests unitaires/intégration, lint, typecheck et build passent.
- **[Historique rapporté]** les parcours Playwright critiques, visuels et mobile 3G ont passé sur le commit `60f6279` et la CI du 19 octobre.
- **[Non exécuté le 13 novembre]** `npm run test:e2e` n'a pas été rejoué pendant cette capitalisation.
- **[Inconnu]** adoption réelle sur sept jours, impression physique, synchronisation multi-appareils prolongée et charge de production.

