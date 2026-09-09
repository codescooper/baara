# BARAFOR

**Dernière MAJ : 2026-09-09 — audit pré-VPS**

## 🎯 Phase
Stabilisation du pilote et préparation d'une migration contrôlée vers VPS.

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
- [x] Comptes BARAFOR accessibles en production, sessions sécurisées et limitation des tentatives de connexion.
- [x] Offre BARAFOR Boutique à 10 000 FCFA/mois avec écran de statut d’abonnement.
- [x] Adaptateur GeniusPay côté serveur, checkout hébergé et webhook signé/idempotent.
- [x] Lint, typage, 9 tests, build et parcours HTTP local validés le 2026-09-09.
- [x] Audit pré-VPS détaillé dans `AUDIT_PRE_VPS.md`.
- [x] Correctifs critiques d'authentification, d'administration, de webhook et d'en-têtes HTTP.
- [x] Parcours guidé et lisibilité renforcés pour les utilisateurs peu technophiles.
- [x] Next.js et React mis à jour ; audit des dépendances de production sans vulnérabilité connue.
- [x] `main` alignée sur le socle stabilisé et développement futur organisé en branches courtes.
- [x] Invitations bêta individuelles, liées à l'e-mail et valables 14 jours.
- [x] Espace de retours avec statut, réponse de l'équipe et historique côté testeur.
- [x] QR permanent par produit, sélection multiple et impressions A4 ou rouleau 40 × 30 mm.
- [x] Pages publiques produit et compteur de scans QR.
- [x] Tableau de santé partageable, révocable et strictement en lecture seule.
- [x] Messages WhatsApp/SMS/e-mail des testeurs documentés dans `BETA_TEST_MESSAGES.md`.

## 🚧 En cours / À faire
- [ ] Renseigner les trois secrets GeniusPay sandbox dans l’hébergement et tester un paiement complet.
- [ ] Ajouter la récupération de mot de passe par e-mail avant l’ouverture commerciale large.
- [ ] Ajouter des tests d'intégration automatisés des routes d’authentification.
- [ ] Décider puis réaliser le portage Cloudflare Workers/D1 vers Node.js/PostgreSQL pour le VPS.
- [ ] Tester la restauration des sauvegardes et la synchronisation sur deux appareils.
- [ ] Mener un test terrain guidé avec 5 à 10 commerçants.
- [ ] Choisir et configurer le domaine permanent utilisé par les QR avant toute impression réelle.
- [ ] Tester physiquement les gabarits A4 et rouleau sur les imprimantes des commerçants.

## ⏭️ Prochaine action
Configurer le domaine permanent BARAFOR, publier la bêta fermée avec invitations, puis inviter les 5 premiers commerçants en suivant `BETA_OPERATIONS.md`.

## ⚠️ Risques
- Les tests des routes d’authentification restent principalement manuels.
- GeniusPay reste volontairement désactivé tant que les clés sandbox ne sont pas configurées côté serveur.
- La récupération de mot de passe et la vérification d’e-mail nécessitent encore un fournisseur d’e-mail transactionnel.
- Le nouveau workflow CI ne sera exécuté qu’après envoi du dépôt vers son hébergement Git.
- Le code actuel dépend directement de Cloudflare Workers et D1 : il ne peut pas être copié tel quel sur un VPS classique.
- Deux appareils ouverts sur la même boutique peuvent encore écraser leur instantané respectif lors de la synchronisation.
- La chaîne de développement Vinext/Cloudflare conserve des alertes npm ; le serveur de développement ne doit jamais être exposé publiquement.

## 🧱 Stack & structure
Next.js 16, React 19, TypeScript 5.9 et Vinext sur Cloudflare Workers. Données structurées dans D1 via Drizzle ORM, routes API pour l'authentification, la synchronisation, les événements et le feedback. Interface React responsive avec PWA et fonctionnement hors ligne.
