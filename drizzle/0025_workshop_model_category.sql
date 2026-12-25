-- Atelier : chaque modèle ajouté par une boutique est rangé en « mobile » (téléphone,
-- tablette, montre) ou « ordinateur ». Les modèles déjà ajoutés deviennent « mobile » :
-- jusqu'ici l'atelier ne servait qu'aux téléphones.
ALTER TABLE workshop_models ADD COLUMN category TEXT NOT NULL DEFAULT 'mobile' CHECK (category IN ('mobile','ordinateur'));
