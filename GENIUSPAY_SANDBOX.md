# Parcours GeniusPay sandbox — BARAFOR

## État

Le serveur BARAFOR sait déjà :

- créer un paiement mensuel de 10 000 XOF depuis le serveur ;
- rediriger l'utilisateur vers le checkout hébergé GeniusPay ;
- vérifier la signature HMAC et l'horodatage des webhooks ;
- refuser un webhook provenant du mauvais environnement ;
- traiter les livraisons de manière idempotente ;
- activer l'abonnement seulement après `payment.success`.

Le paiement reste désactivé tant que les trois secrets sandbox ne sont pas installés.

## Informations à récupérer après l'onboarding

1. `GENIUSPAY_API_KEY` — clé publique sandbox.
2. `GENIUSPAY_API_SECRET` — clé secrète sandbox.
3. `GENIUSPAY_WEBHOOK_SECRET` — secret retourné une seule fois à la création du webhook.

Ne jamais envoyer ces valeurs dans WhatsApp, un dépôt Git ou le navigateur.

## Paramètres BARAFOR sandbox

```text
GENIUSPAY_BASE_URL=https://geniuspay.ci/api/v1/merchant
GENIUSPAY_ENVIRONMENT=sandbox
BAARA_BILLING_ENFORCED=false
```

Webhook à déclarer dans GeniusPay :

```text
https://barafort.awema.cloud/api/webhooks/geniuspay
```

Cette URL correspond au déploiement KVM4 actuellement vérifié. Lors de la
bascule définitive de l'origine canonique vers `baara.awema.cloud`, déclarer
également `https://baara.awema.cloud/api/webhooks/geniuspay`, exécuter toute la
recette sandbox sur cette nouvelle URL, puis retirer l'ancienne URL seulement
après confirmation de GeniusPay.

Événements à activer : `payment.success`, `payment.failed`, `payment.cancelled` et `payment.expired`.

## Recette avant activation obligatoire

- succès : la boutique passe active et gagne un mois ;
- échec, annulation et expiration : aucun accès payant n'est accordé ;
- double envoi du même webhook : un seul mois est accordé ;
- signature, timestamp ou environnement invalide : requête refusée ;
- retour depuis le checkout : affichage clair sur mobile ;
- les autres fonctions bêta restent accessibles pendant cette recette.

`BAARA_BILLING_ENFORCED=true` ne doit être activé qu'après cette recette complète.

## État de l'onboarding GeniusPay au 20 octobre 2026

- dossier enregistré sous la référence `GP-2026-04038` ;
- business plan préparé dans `output/pdf/BARAFOR-business-plan-GeniusPay.pdf` ;
- GeniusPay demande au minimum la pièce d'identité recto/verso et le business
  plan ; le premier e-mail mentionne aussi un justificatif de domicile de moins
  de trois mois, à faire confirmer par le support ;
- le lien sécurisé reçu le 19 octobre 2026 redirige vers la nouvelle inscription
  au lieu du tableau de bord ; un brouillon de demande de correction est prêt
  dans Gmail ;
- aucune clé sandbox n'a encore été communiquée. Le paiement doit rester
  désactivé jusque-là.
