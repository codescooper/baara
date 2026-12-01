# GeniusPay et modèle économique

## 1. Modèle retenu

- **BARAFOR Boutique** : 10 000 FCFA par boutique et par mois pour le noyau de gestion.
- **BARRA+FORT** : devis au cas par cas pour modules métier, intégrations, droits avancés et accompagnement.
- **Écosystème partenaires** : piste future de partage de valeur, non contractualisée.

Les chiffres de montée en charge présents dans les présentations sont des ordres de grandeur arithmétiques, pas des prévisions. Ils excluent résiliation, remises, taxes, impayés, acquisition, support et coûts d'infrastructure.

## 2. État du dossier GeniusPay

**[E-mails lus le 20 octobre 2026, résultat historique]** :

- référence : `GP-2026-04038` ;
- demande d'accès API enregistrée ;
- pièces demandées : pièce d'identité recto/verso et business plan ;
- un premier message mentionne aussi un justificatif de domicile de moins de trois mois ;
- le dernier lien sécurisé redirigeait vers une nouvelle inscription au lieu du tableau de bord ;
- aucune clé API sandbox n'avait été fournie.

Un business plan de six pages a été généré sous `output/pdf/BARAFOR-business-plan-GeniusPay.pdf`. Un brouillon Gmail demandant un nouveau lien et la confirmation des pièces a été préparé, mais **n'a pas été envoyé pendant la session documentée**.

**[Inconnu le 13 novembre 2026]** aucun nouvel e-mail GeniusPay n'a été relu pendant cette capitalisation. Rechercher les messages postérieurs au 20 octobre avant toute action.

## 3. Contrat technique déjà codé

**[Code lu le 13 novembre 2026]** :

- montant créé côté serveur : 10 000 XOF ;
- checkout hébergé par GeniusPay ;
- transaction interne avant redirection ;
- URL de retour basée sur l'origine publique configurée ;
- signature HMAC SHA-256 sur `timestamp.body` ;
- fenêtre maximale de cinq minutes ;
- contrôle de l'environnement sandbox/production ;
- identifiant de livraison et traitement idempotent ;
- activation uniquement sur `payment.success` ;
- prolongation d'un mois sans doubler un événement déjà traité.

Le code n'est pas une preuve de compatibilité avec l'API réelle. Les noms de champs, en-têtes, URLs et événements doivent être confirmés avec la documentation officielle fournie au compte marchand.

## 4. Variables attendues

```text
BAARA_PAYMENTS_ENABLED=false
BAARA_BILLING_ENFORCED=false
GENIUSPAY_API_KEY=
GENIUSPAY_API_SECRET=
GENIUSPAY_WEBHOOK_SECRET=
GENIUSPAY_BASE_URL=https://geniuspay.ci/api/v1/merchant
GENIUSPAY_ENVIRONMENT=sandbox
```

Ne jamais placer les secrets dans Git, WhatsApp, un PDF ou le navigateur. Les installer uniquement dans l'environnement serveur privé.

## 5. Webhook actuel et futur

Adresse utilisable au 13 novembre 2026 :

```text
https://barafort.awema.cloud/api/webhooks/geniuspay
```

Adresse future après DNS/TLS validés :

```text
https://baara.awema.cloud/api/webhooks/geniuspay
```

Garder les deux seulement pendant une période de transition confirmée avec GeniusPay. Ne pas retirer l'ancienne adresse tant que les notifications réelles n'ont pas été reçues sur la nouvelle.

## 6. Recette obligatoire avant activation

1. succès : abonnement actif et prolongé d'un mois ;
2. échec, annulation et expiration : aucun accès payant ;
3. double webhook : une seule prolongation ;
4. signature, timestamp ou environnement invalide : refus ;
5. webhook tardif : comportement documenté ;
6. renouvellement d'un abonnement encore actif ;
7. retour navigateur mobile clair ;
8. rapprochement entre boutique, transaction interne et référence fournisseur.

Laisser `BAARA_BILLING_ENFORCED=false` tant que cette matrice n'est pas signée.

## 7. Données personnelles et communication

La pièce d'identité et le justificatif de domicile sont des données sensibles. Leur dépôt vers GeniusPay doit être approuvé au moment de l'envoi et réalisé uniquement dans l'espace officiel. Conserver dans la documentation le statut de la transmission, jamais les documents eux-mêmes ni un lien d'accès personnel.

