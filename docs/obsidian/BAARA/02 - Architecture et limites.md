# BAARA — architecture et limites

[[BAARA - Plateforme de gestion commerciale|Fiche BAARA]]

La version actuelle utilise React, Vinext, Cloudflare Workers via Sites, une base D1 et l'identité ChatGPT. `user_snapshots` contient l'état de chaque boutique, `transaction_events` le journal et `pilot_feedback` les messages. Un cache `localStorage` existe par adresse e-mail.

## Risques prioritaires

1. Vente et événement de journal écrits séparément : une preuve peut manquer.
2. Remplacement du snapshot complet : risque d'écrasement entre appareils.
3. Reprise hors ligne et file d'événements non garanties.
4. Annulation du stock basée sur le nom du produit.
5. Restauration JSON contrôlée seulement de façon minimale.
6. Indicateurs « aujourd'hui » sans véritable filtrage quotidien, marge de 28 % et chiffres comparatifs illustratifs.
7. Test automatisé principal encore issu du starter.

Source détaillée : https://github.com/codescooper/baara/blob/main/docs/technique/architecture-et-donnees.md
