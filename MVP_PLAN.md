# BARAFOR — plan détaillé du MVP

## Objectif

Valider qu’un petit commerçant peut enregistrer ses produits, effectuer une vente, suivre son stock et ses dépenses, puis comprendre sa journée sans formation longue et même avec une connexion instable.

## Utilisateur pilote

Une propriétaire de boutique de quartier utilisant principalement un téléphone Android, encaissant en espèces et mobile money, et gérant 20 à 200 références.

## Périmètre fonctionnel

1. **Accueil et résumé quotidien** — chiffre d’affaires, bénéfice estimé, ventes, dépenses, alertes de stock et raccourcis.
2. **Catalogue** — produits illustrés, prix d’achat/vente, unité, quantité, seuil d’alerte et QR individuel.
3. **Caisse** — ajout rapide par photo, recherche ou scan simulé, modification des quantités, calcul du total et choix espèces/mobile money.
4. **Stock** — niveaux colorés, ajustement simple et journal métier implicite à chaque vente.
5. **Dépenses** — saisie du montant, de la catégorie et du libellé.
6. **Reçu** — preuve numérotée, détail, paiement et impression via le navigateur.
7. **Résilience** — persistance locale, indicateur réseau et fonctionnement hors connexion après chargement.

## Hors périmètre de la première version

Paiements réellement connectés, fiscalité par pays, SMS, commandes fournisseurs, livraison, rendez-vous, fidélité et prédictions. L’authentification et la synchronisation privée font partie du pilote fermé. Le crédit reste expérimental jusqu’à validation du noyau Caisse–Stock–Dépenses–Reçus.

## Parcours critiques

- Première ouverture → consulter la boutique de démonstration → comprendre les raccourcis.
- Caisse → ajouter deux produits → choisir le paiement → confirmer → afficher le reçu → stock décrémenté.
- Stock → identifier une alerte → réapprovisionner rapidement.
- Dépenses → enregistrer un transport → voir les indicateurs du jour mis à jour.

## Critères d’acceptation

- Une vente courante se termine en moins de 30 secondes et trois actions principales.
- Les zones tactiles principales font au moins 44 px et l’état ne dépend jamais uniquement de la couleur.
- Une vente réduit le stock et produit immédiatement un reçu.
- Les données survivent à un rechargement sur le même appareil.
- L’application reste lisible à 360 px de large et sur ordinateur.
- Les actions financières exigent une confirmation explicite.

## Mesures du pilote

Temps avant première vente, taux de vente terminée sans aide, erreurs de quantité, fréquence des alertes de stock, dépenses enregistrées, usage hors ligne et compréhension du résumé quotidien.

## Découpage conseillé

- **Semaines 1–2 :** tests terrain, prototype, vocabulaire et tests d’icônes.
- **Semaines 3–6 :** catalogue, caisse, stock, dépenses et reçus.
- **Semaines 7–8 :** hors ligne, accessibilité, sécurité locale et instrumentation.
- **Semaines 9–12 :** pilote de 20 à 50 commerces, corrections hebdomadaires et décision de passage à l’échelle.

## Suite après validation

Backend synchronisé, comptes et rôles, paiements partenaires vérifiés, QR signés, crédits clients, commandes/livraison puis fonctions prédictives.
