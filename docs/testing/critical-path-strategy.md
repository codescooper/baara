# BARAFOR — stratégie de tests des parcours critiques

## Porte de sortie MVP

Une version n’est présentable ou déployable que si les quatre couches suivantes sont vertes : tests existants, parcours Playwright, comparaison visuelle et test humain terrain.

| Parcours | Preuve automatisée | Condition réelle | Validation humaine |
|---|---|---|---|
| Inscription et création de boutique | Formulaire, session et boutique créés | Android ancien + 3G | Compréhension du code bêta et des 2 étapes |
| Connexion/déconnexion | Reconnexion et erreur de mot de passe | Même appareil et connexion lente | Confiance dans l’état connecté/déconnecté |
| Stock → panier → paiement de vente | Produit, panier, Mobile money, stock et reçu QR | Écran 360 × 640 | Facilité d’encaissement sans aide |
| Abonnement GeniusPay | Checkout local contractuel, webhook HMAC et activation | Sandbox officiel avant production | Compréhension du montant et du statut |
| Mise en page | Captures inscription, accueil, caisse et reçu | Mobile étroit | Lisibilité, chevauchements et zones tactiles |

## Commandes

```text
npm run test:e2e:critical
npm run test:e2e:visual
npm run test:e2e:conditions
npm run test:e2e
```

Pour accepter volontairement une nouvelle apparence après examen des différences :

```text
npm run test:e2e:update
```

Cette commande ne doit jamais servir à masquer une régression.

## Limite actuelle

Le parcours automatisé GeniusPay utilise un faux fournisseur local qui reproduit création de checkout, redirection, webhook signé et activation. Avant mise en production, exécuter le même scénario sur le sandbox GeniusPay officiel avec les clés privées du serveur, puis conserver le rapport sans enregistrer les secrets.
