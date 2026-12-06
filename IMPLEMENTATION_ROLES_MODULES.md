# BARAFOR — plan d’implémentation des profils et modules

## Décision d’architecture

BARAFOR conserve un noyau unique (boutique, caisse, stock, QR, reçus, journal, équipe). Les modules spécialisés se branchent sur ce noyau par des permissions explicites. Un sous-compte appartient à une seule boutique et toutes ses écritures sont attribuées à son identité.

Les prix d’achat, marges, bénéfices, abonnement, sauvegarde complète et gestion de l’équipe restent non délégables. Cette règle est imposée côté serveur, pas seulement masquée dans l’interface.

## Lots

1. **Socle des accès — implémenté**
   - Profils Responsable, Caisse, Stock, Vendeur, Réception/SAV et Technicien.
   - Droits personnalisables par personne.
   - Séparation consultation du stock, ajustement des quantités, catalogue et QR.
   - Contrôles serveur sur synchronisation, journal, images et QR.

2. **BARRA+FORT — accès renforcés implémentés pour la bêta**
   - Offre sur devis, adaptée aux modules et interventions demandés par chaque boutique.
   - Ajout ou retrait temporaire d’un droit, avec début, expiration automatique et motif obligatoire.
   - Les droits sensibles (prix d’achat, bénéfices, équipe, abonnement et restauration) restent réservés au propriétaire.
   - Rapport chronologique des changements et utilisations, export CSV et impression PDF.
   - Chaque ligne d’audit est reliée à la précédente par une empreinte afin de rendre les altérations détectables.
   - Le journal débute au déploiement de cette version ; les actions antérieures ne peuvent pas être reconstituées.

3. **Module Réparation / SAV — atelier en place, ouvert à l’équipe**
   - Fait : l’atelier s’ouvre au propriétaire et à toute personne qui a le droit « Réparation / SAV » (Réception/SAV et Technicien par défaut).
   - Fait : une pièce utilisée sort du stock de la boutique et reste rattachée au dossier (journal d’accès « stock ajusté »).
   - Fait : la restitution contre règlement crée une vente en caisse (espèces ou mobile money), avec reçu QR et le coût des pièces pour le bénéfice. Elle demande l’accès à la caisse.
   - Fait : le bon de dépôt porte un QR qui ouvre directement la page de suivi.
   - Déjà en place : dépôt, diagnostic, devis, accord client, contrôles de réception et de restitution, page client en lecture seule.
   - Reste : photos et accessoires déposés, technicien assigné, rendez-vous, retrait/livraison et notifications.

4. **Catalogue de modules**
   - Activation par boutique, dépendances déclarées et migrations versionnées.
   - Modules candidats : Réparation/SAV, livraison, achats/fournisseurs, fidélité et comptabilité.

5. **Préparation VPS et paiement**
   - Tests de migration et restauration, observabilité, sauvegardes et limites.
   - Contrat GeniusPay sandbox, webhooks idempotents, activation à 10 000 FCFA/mois et journal de paiement.

## Contrôles avant chaque mise en ligne

- Tests unitaires, typecheck, lint et build.
- Test propriétaire + chaque profil sur mobile et ordinateur.
- Vérification qu’aucun coût ou bénéfice ne traverse les réponses destinées aux employés.
- Test de conflit de synchronisation sur deux appareils.
- Migration D1 appliquée avant l’activation des nouvelles interfaces.
