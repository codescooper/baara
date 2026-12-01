# Historique et décisions

## 1. Demande initiale et évolution du produit

Le projet a commencé comme une application de gestion simple pour petits commerces africains, utilisable sur mobile et avec une connexion irrégulière. Les échanges ont ensuite élargi le périmètre autour de besoins terrain concrets :

- comptes publics, connexion, déconnexion et récupération de mot de passe ;
- une boutique isolée par propriétaire et des sous-comptes avec profils ;
- caisse, stock, dépenses, crédits, reçus, clôture et journal d'actions ;
- QR permanents pour produits et reçus, impression A4, étiquettes et reçus thermiques ;
- page publique en lecture seule pour la santé d'une boutique ;
- retours intégrés des bêta-testeurs ;
- onboarding guidé et aide adaptée aux utilisateurs peu technophiles ;
- abonnement BARAFOR Boutique à 10 000 FCFA par mois, avec intégration GeniusPay préparée ;
- offre BARRA+FORT sur devis pour modules et besoins spécifiques.

**[Historique rapporté]** la marque a été harmonisée vers **BARAFOR**, tandis que `BAARA` subsiste dans le dépôt, les variables et le domaine cible `baara.awema.cloud`. Ne pas effectuer un renommage mécanique des symboles techniques sans inventaire : certains identifiants historiques assurent la compatibilité.

## 2. Décisions produit verrouillées

1. **Mobile et simplicité d'abord.** Les actions courantes doivent rester compréhensibles sans formation longue.
2. **Le propriétaire voit les données sensibles.** Prix d'achat, bénéfices et privilèges sensibles ne sont pas exposés aux profils de caisse.
3. **Les droits sont traçables.** Les profils peuvent recevoir des droits permanents ou temporaires ; les augmentations de privilèges doivent laisser une preuve.
4. **Le prix négocié appartient à la vente.** Un caissier peut modifier le prix dans le panier sans changer le prix catalogue ni passer par le stock.
5. **Le QR est persistant.** L'identifiant d'un produit ou d'un reçu ne doit pas changer lors d'une édition ordinaire.
6. **GeniusPay reste désactivé avant recette.** Seul un webhook authentique et idempotent peut activer un abonnement.
7. **SQLite est accepté pour le MVP mono-instance.** PostgreSQL n'est pas un prérequis immédiat ; la sauvegarde, la restauration et les limites de concurrence doivent être prouvées.
8. **`main` est la seule branche déployable.** Les évolutions passent par des branches courtes puis par la CI avant fusion.
9. **Le domaine réellement disponible prime sur le domaine souhaité.** Au 13 novembre, `barafort.awema.cloud` fonctionne ; `baara.awema.cloud` ne résout pas.
10. **Une idée non bloquante ne rouvre pas le MVP.** Les modules métier complets, dont Réparation/SAV, restent après-MVP tant qu'ils ne sont pas nécessaires à la recette du noyau.

## 3. Architecture des environnements

**[Historique rapporté]** une version Sites/Cloudflare a servi pendant la préparation. Le KVM4 est devenu le runtime VPS de référence, avec données SQLite persistantes et photos hors image Docker.

**[Vérifié le 13 novembre 2026]** le dépôt GitHub est `codescooper/baara`, `origin/main` pointe sur `4f5388d` et le KVM4 a automatiquement déployé ce même commit. Le checkout local est resté sur `60f6279` et contient des travaux non suivis, notamment les PDF, les médias de présentation et leurs scripts de génération.

## 4. Incidents et apprentissages de migration

### Empreintes de migrations Windows/Linux

**[Historique rapporté, confirmé par le code actuel]** les fichiers SQL avaient des fins de ligne CRLF sur Windows et LF sur Linux. Les empreintes stockées en production pouvaient donc être considérées à tort comme différentes. `server/sqlite.ts` calcule désormais une empreinte canonique LF et accepte l'ancienne empreinte CRLF, sans réécrire automatiquement les valeurs historiques.

### Premier déploiement corrigé et retour arrière

**[Historique rapporté]** une première tentative a normalisé les empreintes en base puis a échoué sur un contrôle HTTPS trop précoce. Le retour à l'ancienne image ne pouvait plus lire ces empreintes normalisées, provoquant une indisponibilité temporaire.

L'utilisateur a explicitement autorisé une restauration ciblée des empreintes de migration. Seules les valeurs `sha256` de `awema_schema_migrations` ont été restaurées depuis une sauvegarde chiffrée vérifiée ; aucune donnée métier n'a été remplacée. Le script de déploiement a ensuite été corrigé pour réessayer le contrôle HTTPS pendant environ une minute.

### Règle retenue

Ne jamais restaurer automatiquement toute la base après une migration ratée. Comparer d'abord les écritures reçues depuis la sauvegarde. Une restauration de données peut détruire des opérations commerciales récentes ; elle reste une décision manuelle.

## 5. Production documentaire et commerciale

**[Historique rapporté]** ont été créés : rapport et cahier de recette, présentation investisseurs, dépliant, publicité motion design et business plan GeniusPay. Ces livrables se trouvent dans `output/` mais ne sont pas suivis par Git dans le checkout actuel.

**[Inconnu]** leur version définitive n'a pas été validée collectivement ni archivée dans une release. Avant diffusion externe, vérifier leur cohérence avec le nom BARAFOR, le domaine réellement actif, la vulnérabilité Next.js et l'état non validé de GeniusPay.

