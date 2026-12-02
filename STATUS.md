# BARAFOR

**Dernière MAJ : 2026-12-02 — reprise sous Claude Code, CI réparée, sauvegardes locales et prod à jour**

## Actualisation vérifiée le 2 décembre 2026

- Prod KVM4 sur `898759b` (conteneur `healthy`), `https://barafort.awema.cloud/api/health` et `/connexion` répondent `200`.
- Next.js 16.4.5 depuis le 27/11 : `npm audit --omit=dev` ne signale plus de vulnérabilité ; la CI exécute désormais cet audit (PR #9).
- CI `Qualité` de `main` réparée (PR #9 : course entre création de boutique et recherche admin dans le parcours Playwright).
- KVM1 injoignable depuis le 28/11 : les sauvegardes BARAFOR restent chiffrées et vérifiées **en local sur KVM4 uniquement** (`BARAFOR_BACKUP_OFFSITE` vide) ; le script de sauvegarde est versionné dans `deploy/kvm4/backup.py` (PR #10).
- Le timer `awema-barafort-deploy.timer` est **désactivé** : déploiement manuel par `sudo systemctl start awema-barafort-deploy.service`. `update.sh` ne reconstruit plus l'image en boucle après un échec de sauvegarde (PR #10).
- `baara.awema.cloud` ne résout toujours pas.

## Actualisation du 13 novembre 2026 (historique)

- `origin/main`, le dépôt KVM4 et le conteneur actif pointent sur `4f5388dfd859d995c72c9e031831c9ed41ced8fa` ; le conteneur est `healthy` et le timer automatique est `active`.
- `https://barafort.awema.cloud/api/health` et `/connexion` répondent `200`.
- `baara.awema.cloud` ne résout pas encore ; le domaine cible reste donc bloquant.
- Le checkout local est sur `60f6279` avec des modifications et livrables non suivis. Il ne faut pas le réinitialiser ni y faire un pull destructif.
- `npm run check` réussit : lint, typecheck, 71 tests et build Next.js.
- Le workflow GitHub Actions `Qualité` du commit `4f5388d` est vert.
- `npm audit --omit=dev` signale une vulnérabilité critique affectant Next.js 16.4.0. Elle bloque toute ouverture commerciale jusqu'à mise à niveau, recette et redéploiement.
- Les parcours Playwright n'ont pas été rejoués pendant la capitalisation du 13 novembre ; leur dernier résultat vert reste historique.
- La transmission pédagogique complète est dans `docs/transmission/2026-11-13/`.
- Le contrôle complémentaire de cette invocation est consigné dans
  `docs/transmission/2026-11-13/07-controle-de-cette-session.md` ; les copies
  Obsidian ont été vérifiées par empreinte SHA-256.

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
- [x] Dossier GeniusPay `GP-2026-04038` analysé et business plan d'onboarding généré au format PDF sous 5 Mo.

## 🚧 En cours / À faire
- [ ] Faire pointer `baara.awema.cloud` vers le KVM4, valider TLS et en faire l'origine canonique des QR.
- [ ] Prouver sauvegarde, restauration et retour arrière sur une instance vierge.
- [ ] Configurer l'e-mail transactionnel et tester les parcours réels d'activation et de récupération.
- [ ] Configurer puis signer les recettes Google et GeniusPay sandbox.
- [ ] Transmettre à GeniusPay les pièces KYC validées par le porteur du projet et obtenir un lien d'accès fonctionnel ainsi que les trois secrets sandbox.
- [ ] Répéter l'import D1 vers le runtime SQLite du KVM4 et comparer toutes les données.
- [ ] Tester physiquement les formats A4, rouleau 40 × 30 mm et reçu 58 mm.
- [ ] Mener une bêta fermée avec 3 à 5 boutiques pendant sept jours.

## ⏭️ Prochaine action
Audit fonctionnel de la plateforme (caisse, stock, dépenses, crédits, reçus, QR, hors ligne) et correction des défauts bloquants avant la bêta fermée ; en parallèle, DNS de `baara.awema.cloud`, relance GeniusPay et rétablissement d'une copie hors site des sauvegardes.

## ⚠️ Risques
- Les tests des routes d’authentification restent principalement manuels.
- GeniusPay reste volontairement désactivé tant que les clés sandbox ne sont pas configurées côté serveur.
- La récupération de mot de passe et la vérification d’e-mail nécessitent encore un fournisseur d’e-mail transactionnel.
- Pas de copie hors site des sauvegardes tant que KVM1 est indisponible : une perte du KVM4 entraînerait la perte des données.
- `update.sh` déploie `origin/main` sans vérifier l'état de la CI ; le timer étant désactivé, chaque déploiement est déclenché à la main.
- Le runtime KVM4 utilise désormais Next.js standalone et SQLite ; les références Sites/D1 restent historiques et exigent une procédure d'import séparée.
- Deux appareils ouverts sur la même boutique peuvent encore écraser leur instantané respectif lors de la synchronisation.
- La chaîne de développement Vinext/Cloudflare conserve des alertes npm ; le serveur de développement ne doit jamais être exposé publiquement.

## 🧱 Stack & structure
Next.js 16, React 19, TypeScript 5.9, Drizzle et SQLite sur le KVM4 derrière Docker/Traefik. Une compatibilité D1 et l'ancien hébergement Sites subsistent pour la migration. Routes API pour l'authentification, la synchronisation, les événements, l'équipe, les paiements et le feedback ; interface PWA responsive avec fonctionnement dégradé hors ligne.
