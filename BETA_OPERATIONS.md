# Exploitation de la bêta BARAFOR sans conflit avec la migration VPS

## Source unique

`main` est l'unique référence du produit. La bêta Cloudflare et la future version VPS doivent être construites depuis `main`. Les différences d'hébergement passent par des adaptateurs et des variables d'environnement, jamais par deux copies de l'application.

Les nouveautés sont développées sur des branches courtes, validées, puis fusionnées rapidement. Toute correction venant des testeurs entre d'abord dans `main`. Une branche d'intégration VPS éventuelle récupère `main` chaque jour et disparaît dès que l'adaptateur PostgreSQL est fusionné.

## Environnements

| Environnement | Données | Paiement | Accès |
| --- | --- | --- | --- |
| Local | D1 locale | Désactivé | Développeurs |
| Bêta | D1 dédiée | Désactivé ou sandbox | Invitation individuelle |
| Préproduction VPS | PostgreSQL de test | Sandbox | Équipe et testeurs désignés |
| Production VPS | PostgreSQL production | Production | Comptes avec abonnement actif |

Ne jamais réutiliser les secrets ou la base de données d'un environnement dans un autre.

## Configuration minimale de la bêta

```env
BAARA_ALLOW_PLATFORM_AUTH=false
BAARA_BETA_INVITES_REQUIRED=true
NEXT_PUBLIC_BAARA_BETA_MODE=true
BAARA_BILLING_ENFORCED=false
BAARA_ADMIN_USER_IDS=<identifiant du compte propriétaire>
BAARA_BOOTSTRAP_ADMIN_EMAIL=<email du propriétaire, uniquement avant le premier compte>
BAARA_BOOTSTRAP_ADMIN_USER_ID=<même identifiant que BAARA_ADMIN_USER_IDS>
BAARA_BOOTSTRAP_INVITE_CODE=<code initial secret>
BAARA_PUBLIC_ORIGIN=https://<domaine-permanent-baara>
NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN=https://<domaine-permanent-baara>
```

Sur une base vide, le propriétaire s'inscrit avec l'e-mail et le code d'amorçage configurés. Son identifiant est fixé à l'avance dans `BAARA_ADMIN_USER_IDS`. Le code d'amorçage cesse automatiquement de fonctionner dès que le premier compte existe. Ce compte ouvre ensuite **Pilotage**, crée une invitation liée à l'e-mail du testeur et lui envoie le code avec le modèle de `BETA_TEST_MESSAGES.md`.

## Domaine permanent des QR

Le contenu persistant du QR est l'identifiant `qrId`, créé une seule fois et conservé dans la sauvegarde de la boutique. L'étiquette encode une URL sous `BAARA_PUBLIC_ORIGIN`.

Ce domaine doit appartenir à BARAFOR et rester disponible après la migration. Lors du passage au VPS, modifier sa destination DNS ou conserver une redirection HTTP. Ne pas imprimer les QR avec une adresse temporaire de prévisualisation.

L'application bloque volontairement l'impression publique quand aucun domaine permanent n'est configuré.

## Passage de D1 à PostgreSQL

1. D1 reste la source officielle pendant la bêta.
2. Les essais PostgreSQL utilisent des copies de données, jamais une double écriture.
3. Les UUID des utilisateurs, produits, QR, invitations et liens partagés sont conservés à l'identique.
4. Chaque répétition de migration compare les comptes, boutiques, produits, ventes, crédits et QR.
5. Le basculement final comporte une courte fermeture des écritures, un export final, des contrôles, puis le changement DNS.
6. D1 reste en lecture seule pendant la période de retour arrière.

## Rythme de suivi des testeurs

- Réponse initiale le jour même.
- Revue quotidienne des problèmes bloquants.
- Synthèse hebdomadaire des demandes récurrentes.
- Une décision produit documentée pour toute demande observée chez au moins trois boutiques.
- Aucun effacement ou remplacement de données sans contacter la boutique concernée.

## Conditions d'ouverture

- invitation invalide refusée et invitation valide acceptée ;
- chaque testeur ne voit que sa boutique et ses propres retours ;
- les QR restent identiques après modification du prix et du nom ;
- impression A4 et 40 × 30 mm testée sur les imprimantes réellement utilisées ;
- tableau partagé désactivable et impossible à modifier ;
- sauvegarde D1 restaurée avec succès ;
- paiement obligatoire maintenu désactivé pendant la bêta.
