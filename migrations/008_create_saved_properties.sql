-- Listings a seeker saved (tab "Tersimpan"). One row per user + property.

CREATE TABLE IF NOT EXISTS saved_properties (
  user_id      INT NOT NULL,
  property_id  INT NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, property_id),
  KEY idx_saved_property (property_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_property FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Explore lists available, not deleted listings, newest first
ALTER TABLE properties
  ADD KEY idx_properties_explore (status, deleted_at, created_at);
