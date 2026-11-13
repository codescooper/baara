# BAARA — vue d'ensemble du produit

## Intention

BAARA aide un commerce ou un prestataire africain à suivre ses ventes, produits, dépenses et crédits depuis un téléphone. Sa signature est « Votre activité, bien gérée. » La marque mère peut être déclinée en modules courts : Caisse, Stock, Crédit, Pay, Shop, Pro, Voix et Traduction. Les modules futurs ne sont pas tous des services disponibles.

## Parcours présents dans l'application

| Parcours | État observé dans le code |
| --- | --- |
| Création de boutique | Formulaire nom, pays, devise, langue et activité ; chaque nouveau compte commence sans produits fictifs. |
| Caisse | Recherche de produits, panier, paiement déclaré « espèces » ou « mobile money », reçu, décrément du stock. Aucun prestataire de paiement n'est connecté. |
| Stock | Ajout de produit, seuil d'alerte, réapprovisionnement rapide de cinq unités et export JSON du catalogue. Le QR produit annoncé n'est pas généré par ce parcours. |
| Dépenses | Montant, motif et catégorie, puis inscription au journal. |
| Crédit | Création d'une créance et saisie de versements ; parcours encore qualifié de prototype dans l'écosystème. |
| Journal | Recherche parmi les 100 événements les plus récents du compte, référence serveur, date et montant ; création pour vente, dépense, crédit, versement, annulation, clôture et restauration. |
| Outils | Export et restauration JSON, annulation d'une vente avec rétablissement du stock, clôture de journée déclarative. |
| Aide | FAQ, notice de confidentialité pilote et formulaire de retour. |
| Pilotage | Vue réservée à l'adresse du propriétaire, comptant boutiques et activité récente, avec tri des retours. |
| Langues | Prototype de traduction à phrases de démonstration ; synthèse vocale du navigateur. Ce n'est pas un service de traduction évalué. |

## Vision et déclinaisons

La feuille de route distingue trois étapes : gérer l'activité quotidienne ; vendre et fidéliser ; développer un réseau et le connecter à des partenaires. Baara Langues vise à terme la traduction entre langues africaines et avec les langues internationales, ainsi que la reconnaissance et la synthèse vocales locales. Le projet prévoit de financer des outils ouverts à partir d'une part de revenus futurs. Aucun pourcentage de financement ni calendrier de couverture linguistique n'est fixé.

## Ce qui reste à prouver

- Utilité et facilité sur des téléphones de commerçants réels.
- Fiabilité de la synchronisation, notamment après coupure réseau et usage sur plusieurs appareils.
- Exactitude des indicateurs financiers : l'interface conserve des pourcentages et compteurs illustratifs et le bénéfice repose sur une marge forfaitaire de 28 %.
- Séparation des comptes et parcours de support avec plusieurs utilisateurs pilotes.
- Disponibilité d'un accès externe indépendant de l'espace ChatGPT actuel.

La démonstration doit signaler ces limites et ne pas présenter Pay, QR vérifié, traduction IA ou fonctionnement hors ligne robuste comme des capacités livrées.
