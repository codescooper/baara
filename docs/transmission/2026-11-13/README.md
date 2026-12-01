# BARAFOR - transmission du 13 novembre 2026

Cette transmission permet de reprendre BARAFOR sur une autre machine sans dépendre de l'historique du chat ni d'une IA. Le dépôt reste la source de vérité du code. Les notes ci-dessous distinguent explicitement les faits vérifiés aujourd'hui, les résultats historiques, les propositions et les inconnues.

## Lecture recommandée

1. [Historique et décisions](01-historique-et-decisions.md)
2. [Architecture et exploitation](02-architecture-et-exploitation.md)
3. [Produit, UX et bêta](03-produit-ux-et-beta.md)
4. [GeniusPay et modèle économique](04-geniuspay-et-monetisation.md)
5. [Preuves, risques et inconnues](05-preuves-risques-et-inconnues.md)
6. [Reprise sans IA](06-reprise-sans-ia.md)
7. [Contrôle de cette session](07-controle-de-cette-session.md)

## État en une minute

- **[Vérifié le 13 novembre 2026]** `https://barafort.awema.cloud/api/health` répond `200` avec `{"status":"ok"}`. Le conteneur KVM4 est sain, le timer de déploiement est actif et la version déployée est `4f5388dfd859d995c72c9e031831c9ed41ced8fa`.
- **[Vérifié le 13 novembre 2026]** `baara.awema.cloud` ne résout pas encore. `barafort.awema.cloud` reste donc l'adresse publique réellement utilisable.
- **[Vérifié le 13 novembre 2026]** GitHub `main` et le KVM4 sont sur `4f5388d`. Le checkout local est encore sur `60f6279` avec des modifications et livrables non suivis. Ne pas faire de `git pull` dans ce checkout avant sauvegarde ou tri.
- **[Test exécuté le 13 novembre 2026]** `npm run check` réussit sur le checkout local : lint, typecheck, 71 tests et build Next.js.
- **[Vérifié le 13 novembre 2026]** le workflow GitHub Actions `Qualité` du commit `4f5388d` est terminé avec succès.
- **[Vérifié le 13 novembre 2026]** `npm audit --omit=dev` signale une vulnérabilité critique dans Next.js 16.4.0. Cette alerte est un blocage avant ouverture commerciale, même si les tests fonctionnels sont verts.
- **[Historique rapporté et code lu]** le noyau MVP couvre authentification, boutique, caisse, prix négocié, stock, dépenses, crédits, reçus QR, équipe et droits, journal, tableaux de bord, synchronisation et fonctionnement dégradé hors ligne.
- **[Vérifié dans le dépôt]** GeniusPay reste désactivé par défaut. Le dossier d'onboarding est enregistré, mais aucune clé sandbox n'est disponible dans le projet.

## Décision opérationnelle

BARAFOR peut rester en **bêta fermée contrôlée** sur `barafort.awema.cloud`. Il ne faut pas annoncer une ouverture commerciale ni activer le blocage d'abonnement tant que la vulnérabilité Next.js, GeniusPay sandbox, le domaine cible, les impressions physiques et la bêta terrain de sept jours ne sont pas validés.

## Prochaine action unique

Créer un worktree propre depuis `origin/main`, mettre Next.js à niveau vers une version corrigée, puis exécuter `npm audit --omit=dev`, `npm run check` et `npm run test:e2e` avant fusion dans `main` et vérification automatique du KVM4.

