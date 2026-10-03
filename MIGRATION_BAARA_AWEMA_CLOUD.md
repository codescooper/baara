# Migration de BARAFOR vers `baara.awema.cloud`

## État actuel

- La version de production reste disponible sur `https://qr-shop-afrique.codescooper.chatgpt.site`.
- Le domaine `baara.awema.cloud` est rattaché au même projet Sites et attend la validation DNS/SSL.
- Les URL QR existantes continuent de fonctionner sur l'ancien domaine pendant et après le basculement.
- La connexion Google est livrée mais masquée tant que les identifiants Google Cloud ne sont pas configurés.

## DNS à créer chez le gestionnaire de `awema.cloud`

| Type | Nom | Valeur |
| --- | --- | --- |
| CNAME | `baara` | `custom-domains.chatgpt.site.` |
| TXT | `_openai-site-verification.baara` | `openai-site-verification=FRWZr7PseRwY42N-35AP2UlqSs-2fg0JaIuypvOfV6I` |
| TXT | `_cf-custom-hostname.baara` | `e326ae98-84b4-45d2-bb3c-1d037d58b4f2` |

Si la zone DNS est gérée par Cloudflare, laisser d'abord le CNAME en mode **DNS uniquement** jusqu'à l'activation du certificat.

## Google Cloud

Créer un client OAuth 2.0 de type **Application Web** avec :

- origine JavaScript autorisée : `https://baara.awema.cloud` ;
- URI de redirection : `https://baara.awema.cloud/api/auth/google/callback` ;
- scopes : `openid`, `email`, `profile`.

Enregistrer ensuite `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` dans les secrets de l'hébergement, puis activer `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`. Le secret ne doit jamais être ajouté au dépôt.

## Ordre de basculement

1. Créer les trois enregistrements DNS.
2. Attendre que le domaine et le certificat soient actifs.
3. Tester la landing, la connexion classique, un QR produit et un reçu sur le nouveau domaine.
4. Configurer le client Google et effectuer un test avec un compte existant, puis une inscription avec invitation bêta.
5. Remplacer `BAARA_PUBLIC_ORIGIN` et `NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN` par `https://baara.awema.cloud`.
6. Publier une nouvelle version ; seuls les nouveaux QR utiliseront alors le nouveau domaine.
7. Conserver l'ancien domaine actif pendant au moins toute la durée de vie des QR déjà imprimés.

## Retour arrière

En cas d'incident, remettre les deux variables d'origine publique sur `https://qr-shop-afrique.codescooper.chatgpt.site` et redéployer la dernière version stable. Ne pas supprimer le domaine personnalisé ni les tables OAuth : ils n'affectent pas la connexion par mot de passe lorsqu'ils sont désactivés.
