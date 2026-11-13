# BARAFOR

**Dernière MAJ : 2026-10-19 — prix négocié à la caisse et validation terrain**

## 🎯 Phase
Finalisation du MVP, bêta terrain fermée et bascule contrôlée vers `baara.awema.cloud`. Le plan de référence est `MVP_FINALIZATION_ROADMAP.md`.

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
- [x] Recette fonctionnelle complète exécutée : 66 tests automatisés réussis, présentation client autorisée et bêta fermée autorisée sous conditions.
- [x] Runtime KVM4, conteneur, healthcheck et déploiement automatique préparés ; `https://barafort.awema.cloud/api/health` répond correctement.
- [x] Compte `codescooper@gmail.com` remis à zéro pour rejouer le parcours de bout en bout sans modifier les autres boutiques.
- [x] Phase 1 de finalisation terminée : cinq écarts UX corrigés, domaine canonique déclaré, 68 tests réussis, lint, typage et build valides.
- [x] Audit des dépendances de production ramené à zéro vulnérabilité connue avec Next.js 16.4.0 et contraintes sûres sur `sharp` et `source-map-js`.
- [x] Onboarding progressif ajouté : checklist de préparation, tutoriel à la première ouverture de chaque fonction, lecture vocale et bibliothèque de guides relançables depuis l’aide.
- [x] Corrections manuelles de stock sécurisées pour le profil Caisse : motif obligatoire, plafond de 10 unités côté interface et serveur, auteur et valeurs avant/après conservés dans le journal. Les ventes normales restent autorisées au-delà de ce plafond.
- [x] Contrôles qualité après sécurisation : 71 tests réussis, lint, typage et build de production valides.
- [x] Prix négocié modifiable directement dans le panier sans changer le prix catalogue ; total, reçu QR et bénéfice utilisent le prix réellement vendu.
- [x] Parcours validé sur navigateur, en régression visuelle mobile et sur ancien smartphone avec connexion 3G simulée.

## 🚧 En cours / À faire
- [ ] Faire pointer `baara.awema.cloud` vers le KVM4, valider TLS et en faire l'origine canonique des QR.
- [ ] Prouver sauvegarde, restauration et retour arrière sur une instance vierge.
- [ ] Configurer l'e-mail transactionnel et tester les parcours réels d'activation et de récupération.
- [ ] Configurer puis signer les recettes Google et GeniusPay sandbox.
- [ ] Répéter l'import D1 vers le runtime SQLite du KVM4 et comparer toutes les données.
- [ ] Tester physiquement les formats A4, rouleau 40 × 30 mm et reçu 58 mm.
- [ ] Mener une bêta fermée avec 3 à 5 boutiques pendant sept jours.

## ⏭️ Prochaine action
Exécuter la phase 2 de `MVP_FINALIZATION_ROADMAP.md` : DNS de `baara.awema.cloud`, TLS, sauvegarde/restauration et contrôle du retour arrière.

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
