CREATE TABLE workshop_models (
  owner_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  PRIMARY KEY (owner_id, model_id)
);
CREATE TABLE workshop_parts (
  owner_id TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  location TEXT NOT NULL,
  models_json TEXT NOT NULL CHECK (json_valid(models_json) AND json_type(models_json) = 'array'),
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (owner_id, product_id)
);
