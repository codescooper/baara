# Modèles d’établissement BARAFOR

Le premier modèle spécialisé est **Atelier de réparation et vente électronique**. Il se choisit lors de la création d’une nouvelle boutique. Les autres activités continuent à utiliser la gestion standard. Le choix reste dans le champ d’activité du format existant ; aucune boutique existante n’est reclassée ni réinitialisée.

Le propriétaire d’un atelier actif accède aux dépôts, devis, statuts, bons de dépôt et codes de suivi. La page publique de suivi répond uniquement par statut et date, avec un code opaque. Sans changer de modèle, les autres boutiques ne voient pas ni n’utilisent ce module.

Les rayons démarrent vides, sans données BEJ de démonstration. Les devis et règlements atelier sont des données de suivi, pas des factures fiscales et ne remontent pas à la caisse. Pas de fidélité de démonstration, de paiement réel ajouté, ni de mouvements automatiques de pièces. Le fichier de sauvegarde exporté par la caisse ne contient pas les dossiers atelier ; la sauvegarde de la base serveur les couvre.

## Publication KVM4
La migration 0013 ajoute une table et un index sans modifier les tables précédentes. Mettre en ligne uniquement via le chemin de publication existant (sauvegarde préalable, version candidate séparée, contrôle santé). Vérifier URL de production et révision serveur avant publication ; ne pas republier le Site historique avec l’archive KVM4. Aucun changement d’audience, de DNS ou d’invitation bêta.

Contrôles : test local navigateur de sélection persistée, dépôt et suivi public restreint, accès refusé au Commerce et cloisonnement de deux ateliers. Contrôler aussi l’ancienne vente/QR et le retour arrière avant d’activer pour des clients réels. Une restauration globale de base n’est pas un retour arrière automatique.
