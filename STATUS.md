# BAARA

**Dernière MAJ : 2026-09-09**

## 🎯 Phase
Préparation de la version publique avec abonnement mensuel et paiement GeniusPay.

## ✅ Fait
- [x] Parcours métier MVP présent : boutique, caisse, stock, dépenses, crédits, reçus, journal, clôture et sauvegarde.
- [x] Authentification locale multi-utilisateur avec création de compte, mot de passe PBKDF2, session HttpOnly et déconnexion.
- [x] Données D1 isolées par utilisateur avec migrations Drizzle, synchronisation et file d'attente hors ligne.
- [x] Interface de connexion responsive et correction du cache CSS local.
- [x] Recette navigateur validée jusqu’à la clôture : boutique, produit, vente, dépense, crédit et preuve de clôture.
- [x] Déconnexion, reconnexion et restauration des données validées dans le navigateur.
- [x] Documentation d’architecture actualisée et contrôle qualité continu ajouté.
- [x] Lint, typage, 8 tests et build de production validés le 2026-09-09.
- [x] Landing page publique responsive et séparation de l’espace privé sous `/boutique`.
- [x] Comptes BAARA accessibles en production, sessions sécurisées et limitation des tentatives de connexion.
- [x] Offre BAARA Boutique à 10 000 FCFA/mois avec écran de statut d’abonnement.
- [x] Adaptateur GeniusPay côté serveur, checkout hébergé et webhook signé/idempotent.
- [x] Lint, typage, 9 tests, build et parcours HTTP local validés le 2026-09-09.

## 🚧 En cours / À faire
- [ ] Renseigner les trois secrets GeniusPay sandbox dans l’hébergement et tester un paiement complet.
- [ ] Ajouter la récupération de mot de passe par e-mail avant l’ouverture commerciale large.
- [ ] Ajouter des tests d’intégration automatisés des routes d’authentification.

## ⏭️ Prochaine action
Configurer les clés GeniusPay sandbox, enregistrer le webhook `/api/webhooks/geniuspay`, puis effectuer une activation réelle de 10 000 FCFA en sandbox.

## ⚠️ Risques
- Les tests des routes d’authentification restent principalement manuels.
- GeniusPay reste volontairement désactivé tant que les clés sandbox ne sont pas configurées côté serveur.
- La récupération de mot de passe et la vérification d’e-mail nécessitent encore un fournisseur d’e-mail transactionnel.
- Le nouveau workflow CI ne sera exécuté qu’après envoi du dépôt vers son hébergement Git.

## 🧱 Stack & structure
Next.js 16, React 19, TypeScript 5.9 et Vinext sur Cloudflare Workers. Données structurées dans D1 via Drizzle ORM, routes API pour l'authentification, la synchronisation, les événements et le feedback. Interface React responsive avec PWA et fonctionnement hors ligne.
