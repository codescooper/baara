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
https://qr-shop-afrique.codescooper.chatgpt.site/api/webhooks/geniuspay
```

Événements à activer : `payment.success`, `payment.failed`, `payment.cancelled` et `payment.expired`.

## Recette avant activation obligatoire

- succès : la boutique passe active et gagne un mois ;
- échec, annulation et expiration : aucun accès payant n'est accordé ;
- double envoi du même webhook : un seul mois est accordé ;
- signature, timestamp ou environnement invalide : requête refusée ;
- retour depuis le checkout : affichage clair sur mobile ;
- les autres fonctions bêta restent accessibles pendant cette recette.

`BAARA_BILLING_ENFORCED=true` ne doit être activé qu'après cette recette complète.
