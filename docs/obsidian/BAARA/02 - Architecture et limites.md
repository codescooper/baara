# BARAFOR — architecture et limites

[[BAARA - Plateforme de gestion commerciale|Dossier technique]] · [[20 Projets/P002 - BARAFOR - Barrafort|Pilotage P002]]

Next.js 16/React 19 ; données SQLite compatible D1 derrière un adaptateur ; runtime Next standalone sous Docker/Traefik sur KVM4. Sites avec D1/R2 reste l'hébergement historique. Authentification autonome, sessions serveur, rôles, file hors ligne et détection de conflits sont dans le code. PostgreSQL est reporté hors MVP.

À valider en conditions réelles : multi-appareils et réseau instable, migration D1→SQLite, isolation des boutiques, restauration et rollback, OAuth Google, paiement GeniusPay. Les tests automatisés ne remplacent pas les essais commerçants.

Source : [architecture](https://github.com/codescooper/baara/blob/main/docs/technique/architecture-et-donnees.md).
