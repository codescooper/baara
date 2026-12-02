# Preuves, risques et inconnues

## 1. Preuves vérifiées aujourd'hui

### Dépôt et déploiement

- Local : branche `main`, commit `60f6279b2ffd2d8a8abd0d3310667054bd5a7375`.
- GitHub `main` : `4f5388dfd859d995c72c9e031831c9ed41ced8fa`.
- KVM4 : même commit `4f5388d`, image correspondante, conteneur `healthy`, timer `active`.
- GitHub Actions : workflow `Qualité` du commit `4f5388d` terminé avec conclusion `success`.
- Les deux commits distants postérieurs à `60f6279` ajoutent uniquement de la documentation et modifient `README.md`.

### Contrôles locaux

Commande exécutée :

```text
npm run check
```

Résultat : lint, TypeScript, 71 tests et build Next.js réussissent. Le build expose 24 pages/routes statiques ou dynamiques, dont les routes d'authentification, synchronisation, équipe, QR, reçus, partage et GeniusPay.

### Santé publique

```text
https://barafort.awema.cloud/api/health  -> 200 {"status":"ok"}
https://barafort.awema.cloud/connexion  -> 200
https://baara.awema.cloud/...            -> hôte inconnu
```

## 2. Alerte de sécurité actuelle

Commande exécutée :

```text
npm audit --omit=dev
```

Résultat : une vulnérabilité **critique** affecte Next.js 16.4.0, avec avis RCE/DoS remontés par npm. Le message propose `npm audit fix`, mais aucune correction n'a été appliquée pendant cette tâche de documentation.

**Décision :** ne pas ouvrir commercialement ni considérer la version comme sécurisée tant qu'une version corrigée n'a pas été installée, contrôlée et déployée. Ne pas lancer `npm audit fix` directement dans le checkout sale ; utiliser un worktree propre.

## 3. Résultats historiques rapportés

- Parcours Playwright critique, visuel mobile et 3G validés sur `60f6279` en octobre.
- Déploiement automatisé et rollback corrigés après l'incident d'empreintes de migration.
- Sauvegarde chiffrée utilisée pour une restauration ciblée des empreintes, sans restauration de données métier.
- Présentation client et bêta fermée autorisées sous conditions ; production commerciale non autorisée.

Ces résultats sont fiables comme historique mais ne remplacent pas une nouvelle recette après mise à niveau de Next.js.

## 4. Tests non exécutés aujourd'hui

- `npm run test:e2e` ;
- recette GeniusPay sandbox officielle ;
- OAuth Google réel ;
- envoi transactionnel réel des activations et récupérations ;
- impression A4, étiquettes et reçu 58 mm sur matériel physique ;
- restauration complète sur instance vierge ;
- import D1 vers SQLite avec comparaison des totaux ;
- sept jours de bêta avec 3 à 5 boutiques ;
- audit de sécurité indépendant et test de charge.

## 5. Risques classés

### P0 - à traiter avant toute ouverture

1. vulnérabilité critique Next.js ;
2. domaine cible `baara.awema.cloud` absent ;
3. GeniusPay non validé et secrets absents ;
4. e-mails transactionnels non prouvés ;
5. restauration/import terrain non prouvés.

### P1 - à traiter avant le pilote élargi

1. impressions physiques non testées ;
2. synchronisation multi-appareils prolongée non démontrée ;
3. checkout local sale et en retard sur `origin/main` ;
4. livrables de présentation non versionnés ;
5. statut GeniusPay et brouillon d'e-mail potentiellement obsolètes depuis le 20 octobre.

### P2 - après MVP

1. module Réparation/SAV complet ;
2. catalogue de modules activables ;
3. multi-boutiques et analytique avancée ;
4. traduction et voix avancées ;
5. éventuelle migration PostgreSQL après mesures réelles.

## 6. Inconnues à lever

- version exacte de Next.js qui corrige toutes les alertes npm actuelles ;
- statut actuel du dossier GeniusPay et liste finale des pièces ;
- fournisseur e-mail retenu ;
- propriétaire du DNS `awema.cloud` et fenêtre de bascule ;
- inventaire exact des données Sites/D1 encore à importer ;
- imprimantes réellement disponibles chez les testeurs ;
- état d'envoi ou non du brouillon Gmail GeniusPay ;
- validation finale des PDF et vidéos investisseurs.

