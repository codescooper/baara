# Console de l’entreprise Barrafort

L’entrée /administration utilise les comptes administrateurs déjà configurés côté serveur, sans exiger de boutique. Le menu Boutique > Pilotage reste un raccourci pour les administrateurs. Aucun autre compte ne reçoit un rôle automatiquement.

La console permet de suivre l’activité agrégée, retrouver les boutiques et les comptes, suspendre ou réactiver un compte client, créer un code de récupération client, créer et révoquer une invitation, et traiter les retours. Les codes en clair sont affichés à la création seulement. La suspension révoque les sessions ; la réactivation ne les rétablit pas. Les administrateurs ne peuvent ni être suspendus ni être récupérés depuis cette console.

Le support ne donne pas de session d’usurpation. La première correction permise concerne le nom affiché. L’administrateur propose un nouveau nom et un motif, le propriétaire accepte dans Assistance boutique, puis le même administrateur applique la correction dans les 30 minutes. L’accord est révocable, utilisable une seule fois et ne permet pas de modifier un autre champ. En cas de changement du nom pendant la procédure, la correction est refusée. Les QR gardent leurs identifiants. Ni les ventes, ni le stock, ni les dossiers de réparation ne sont modifiables par le support.

La migration SQLite est additive. Aucun nouveau compte ou accès n’est installé sur le serveur via le déploiement. Avant bascule, exécuter les vérifications locales et GitHub ; après bascule, vérifier le contrôle d’accès sans tenter une opération client réelle.
