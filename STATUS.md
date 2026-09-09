# BAARA

**Dernière MAJ : 2026-09-09**

## 🎯 Phase
Recette et durcissement de la version locale multi-utilisateur avant pilote.

## ✅ Fait
- [x] Parcours métier MVP présent : boutique, caisse, stock, dépenses, crédits, reçus, journal, clôture et sauvegarde.
- [x] Authentification locale multi-utilisateur avec création de compte, mot de passe PBKDF2, session HttpOnly et déconnexion.
- [x] Données D1 isolées par utilisateur avec migrations Drizzle, synchronisation et file d'attente hors ligne.
- [x] Interface de connexion responsive et correction du cache CSS local.
- [x] Recette navigateur validée jusqu’à la clôture : boutique, produit, vente, dépense, crédit et preuve de clôture.
- [x] Documentation d’architecture actualisée et contrôle qualité continu ajouté.
- [x] Lint, typage, 8 tests et build de production validés le 2026-09-09.

## 🚧 En cours / À faire
- [ ] Terminer la recette navigateur par la déconnexion, la reconnexion et la vérification des données persistées.
- [ ] Décider le modèle d'authentification de la future version publique : comptes BAARA ou connexion ChatGPT de l'hébergement actuel.
- [ ] Ajouter des tests d’intégration automatisés des routes d’authentification.

## ⏭️ Prochaine action
Valider la déconnexion puis la reconnexion du compte de recette et confirmer que toutes ses données réapparaissent.

## ⚠️ Risques
- Les tests des routes d’authentification restent principalement manuels.
- L'authentification par comptes BAARA est limitée au mode local ; la version hébergée utilise encore la connexion ChatGPT.
- Le nouveau workflow CI ne sera exécuté qu’après envoi du dépôt vers son hébergement Git.

## 🧱 Stack & structure
Next.js 16, React 19, TypeScript 5.9 et Vinext sur Cloudflare Workers. Données structurées dans D1 via Drizzle ORM, routes API pour l'authentification, la synchronisation, les événements et le feedback. Interface React responsive avec PWA et fonctionnement hors ligne.
