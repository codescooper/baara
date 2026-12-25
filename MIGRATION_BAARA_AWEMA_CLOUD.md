# Mise en production de BARAFOR sur le KVM4

## Cible retenue

`baara.awema.cloud` servira l'application directement depuis le KVM4 de La Ruche (`187.124.167.106`). Il ne s'agit pas d'une redirection vers Sites.

Une seule branche est déployable : `main`. Le serveur consulte cette branche toutes les cinq minutes. Chaque nouveau commit suit le même parcours :

1. récupération du commit sans accepter de réécriture d'historique ;
2. construction d'une image Docker immuable, avec types, tests et build ;
3. démarrage d'un candidat isolé sur une base temporaire ;
4. sauvegarde chiffrée des données réelles ;
5. remplacement du seul conteneur BARAFOR ;
6. contrôle de santé Docker puis HTTPS ;
7. retour à l'image précédente si un contrôle échoue.

Les mises à jour ne se font donc jamais en modifiant des fichiers dans le conteneur ou en copiant manuellement une branche sur le VPS.

## Données et compatibilité

- La base SQLite et les photos privées restent dans `/opt/awema-barafort/data`, hors de l'image Docker.
- Les migrations SQL sont versionnées dans `drizzle/`, contrôlées par empreinte et appliquées une seule fois.
- La sauvegarde quotidienne existante à 04:20 UTC est conservée ; une sauvegarde supplémentaire est obligatoire avant chaque bascule.
- Une migration ratée n'entraîne jamais de restauration automatique de la base. Cette décision reste manuelle pour éviter d'effacer des écritures récentes.
- La version Sites reste accessible pendant la préparation. Ses données D1 ne sont pas automatiquement identiques à la base SQLite du KVM4 : leur import doit faire l'objet d'une répétition séparée avant la bascule des testeurs.

## DNS

Créer ou remplacer l'enregistrement suivant chez le gestionnaire de `awema.cloud` :

| Type | Nom | Valeur | Proxy |
| --- | --- | --- | --- |
| A | `baara` | `187.124.167.106` | DNS uniquement pendant la validation |

Supprimer les anciens enregistrements Sites de `baara` s'ils existent. Ne pas modifier `barafort.awema.cloud` : ce domaine reste le filet de sécurité et maintient l'accès aux anciens QR.

## Connexion Google

Dans Google Cloud, créer un client OAuth 2.0 de type **Application Web** avec :

- origine JavaScript : `https://baara.awema.cloud` ;
- URI de redirection : `https://baara.awema.cloud/api/auth/google/callback` ;
- scopes : `openid`, `email`, `profile`.

Ajouter `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et `GOOGLE_REDIRECT_ORIGIN=https://baara.awema.cloud` uniquement dans `/opt/awema-barafort/production.env`. Passer ensuite `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` dans l'unité de déploiement et relancer une version. Aucun secret ne doit entrer dans Git.

## Commandes opérateur

```bash
# voir la planification
systemctl list-timers awema-barafort-deploy.timer

# déclencher sans attendre le prochain passage
systemctl start awema-barafort-deploy.service

# suivre le déploiement
journalctl -u awema-barafort-deploy.service -f

# voir la version réellement active
cat /opt/awema-barafort/deployed.sha
docker inspect --format '{{.Config.Image}}' awema-barafort

# suspendre/reprendre les mises à jour automatiques
systemctl disable --now awema-barafort-deploy.timer
systemctl enable --now awema-barafort-deploy.timer
```

Un commit refusé est mémorisé dans `/opt/awema-barafort/failed.sha` et n'est pas retenté toutes les cinq minutes. Le commit correctif suivant déclenche un nouveau parcours complet.

## Bascule finale vers `baara.awema.cloud`

1. Déployer et tester la version courante via `barafort.awema.cloud`.
2. Répéter l'import des données bêta Sites dans une copie, comparer comptes, boutiques, produits, ventes, membres, QR, reçus et photos.
3. Créer l'enregistrement A de `baara`. Une fois qu'il résout vers le KVM4, et pas avant, rajouter `|| Host(`baara.awema.cloud`)` aux deux règles Traefik (`barafort` et `barafort-http`) de `deploy/kvm4/compose.yaml` et déployer : depuis le 25/12/2026, ces règles ne visent plus que `barafort.awema.cloud`, car sans DNS Traefik échouait en boucle à obtenir le certificat. Vérifier ensuite le certificat HTTPS de `baara`.
4. Tester connexion, inscription avec invitation, Google, caisse, scan QR, reçu, équipe, impression et partage en lecture seule.
5. Passer `BARAFOR_PUBLIC_ORIGIN=https://baara.awema.cloud` dans l'unité systemd et `BAARA_PUBLIC_ORIGIN` dans l'environnement privé, puis redéployer.
6. Annoncer une courte fenêtre de gel, exporter une dernière fois D1, importer le delta, vérifier les totaux et ouvrir le nouveau domaine.
7. Garder Sites et `barafort.awema.cloud` en lecture de secours tant que les anciens QR doivent rester valides.

## Retour arrière

Le script remet automatiquement l'image précédente si le conteneur ou l'URL de santé échoue. En cas de problème métier après une bascule saine, l'opérateur désactive le timer, place l'ancien tag dans `/opt/awema-barafort/deploy.env`, puis relance uniquement le service `web`. La restauration des données n'est faite qu'après comparaison de la sauvegarde et des écritures reçues depuis la bascule.
